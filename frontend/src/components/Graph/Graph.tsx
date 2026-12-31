import { useContext, useEffect, useImperativeHandle, useRef } from "react"
import { Network } from "vis-network"
import { DataSet } from "vis-data"
import { EDGE_HOVER_COLOR, EDGE_WIDTH, OPTIONS, physics_barnesHut, physics_forceAtlas2Based, settleTime } from "./Graph.options"
import type { EdgeType, Expansion, GraphProps, NodeType } from "./Graph.dto"
import { SettingsContext } from "../../context/SettingsContext"

const MAX_LABEL_TITLES = 3

const pairId = (a: string, b: string) => [a, b].sort().join('-')

// minimum brightness (relative luminance) to stand out on the dark background
const MIN_LUMINANCE = 0.15

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => (v / 255) ** 2.2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// hash a string to a colour, lightened if it would be too dark to see
const stringToColour = (str: string) => {
  let hash = 0
  for (const char of str) {
    hash = char.charCodeAt(0) + ((hash << 5) - hash)
  }
  let rgb = [0, 8, 16].map(shift => (hash >> shift) & 0xff)
  while (luminance(rgb) < MIN_LUMINANCE) {
    rgb = rgb.map(v => Math.round(v + (255 - v) * 0.1))
  }
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('')
}

// one edge per pair of actors, covering every movie they share
const createEdge = (from: string, to: string, inCommon: NonNullable<EdgeType["inCommon"]>): EdgeType => {
  const label = inCommon.slice(0, MAX_LABEL_TITLES).map(ic => `${ic.title} - ${ic.year}`)
  if (inCommon.length > MAX_LABEL_TITLES) {
    label.push('...', `${inCommon.length - MAX_LABEL_TITLES} more`)
  }

  return {
    id: pairId(from, to),
    from,
    to,
    inCommon,
    label: label.join('\n'),
    width: EDGE_WIDTH + inCommon.length - 1,
    color: {
      color: stringToColour(inCommon[0].movieId),
      hover: EDGE_HOVER_COLOR,
      highlight: EDGE_HOVER_COLOR
    }
  }
}

const Graph = ({
  onNodeClick,
  onNodeBlur,
  onNodeHover,
  onEdgeHover,
  onEdgeBlur,
  ref
}: GraphProps) => {
  const { settings } = useContext(SettingsContext)

  const containerRef = useRef<HTMLDivElement>(null)
  const networkRef = useRef<Network>(null)
  const nodeDS = useRef<DataSet<NodeType, "id">>(new DataSet([]))
  const edgeDS = useRef<DataSet<EdgeType, "id">>(new DataSet([]))
  // co-stars added so far per movie
  const movieToActors = useRef(new Map<string, string[]>())
  const freezeTimer = useRef<number>(undefined)

  // Let the layout move, then freeze it. It rarely settles by itself and
  // would otherwise keep the CPU busy for as long as the page is open
  const runPhysics = () => {
    clearTimeout(freezeTimer.current)
    networkRef.current?.startSimulation()
    freezeTimer.current = window.setTimeout(
      () => networkRef.current?.stopSimulation(),
      settleTime(nodeDS.current.length)
    )
  }

  // give ref to the network 
  useImperativeHandle(ref, () => ({
    addData: ({ rootNode, newNodes, movies }: Expansion) => {
      if(!networkRef.current) return

      const rootId = rootNode.id
      const rootExists = !!nodeDS.current.get(rootId)
      const nodesToAdd = newNodes.filter(n => !nodeDS.current.get(n.id))

      const newEdges = newNodes
        .filter(n => !edgeDS.current.get(pairId(rootId, n.id)))
        .map(n => createEdge(rootId, n.id, n.movies.map(movieId => ({ movieId, ...movies[movieId] }))))

      // Add invisible edges to increase attraction between nodes in the same
      //  movies. Linking only part of each cast makes the clusters fall apart
      const pseudoEdges = new Map<string, EdgeType>()
      for(const node of nodesToAdd){
        for(const movieId of node.movies){
          const cast = movieToActors.current.get(movieId) ?? []
          for(const otherId of cast){
            const id = `pseudo-${pairId(node.id, otherId)}`
            pseudoEdges.set(id, { id, from: node.id, to: otherId, hidden: true, length: 40 })
          }
          cast.push(node.id)
          movieToActors.current.set(movieId, cast)
        }
      }

      // nodes grow with the number of movies behind their new edges
      const degrees = new Map<string, number>()
      for(const { from, to, inCommon } of newEdges){
        for(const id of [from, to]){
          degrees.set(id, (degrees.get(id) ?? 0) + inCommon!.length)
        }
      }
      const grow = (node: NodeType) => {
        const growth = Math.log(degrees.get(node.id) ?? 1) * 10
        const size = (node.size ?? 16) + growth
        return {
          id: node.id,
          size,
          font: { size: (node.font?.size ?? 14) + growth },
          mass: Math.log(size)
        }
      }

      // place nodes around the root if it exists
      const rootPosition = rootExists ? networkRef.current.getPosition(rootId) : { x:0, y:0 }
      const added = (rootExists ? nodesToAdd : [rootNode, ...nodesToAdd]).map(n => ({
        ...n,
        ...grow(n),
        x: rootPosition.x + (Math.random() * 200 - 100),
        y: rootPosition.y + (Math.random() * 200 - 100)
      }))
      const addedIds = new Set(added.map(n => n.id))
      const resized = nodeDS.current
        .get([...degrees.keys()].filter(id => !addedIds.has(id)))
        .map(grow)

      nodeDS.current.add(added)
      nodeDS.current.update(resized)
      edgeDS.current.update([...pseudoEdges.values(), ...newEdges])
      runPhysics()
    },
    clear: () => {
      nodeDS.current.clear()
      edgeDS.current.clear()
      movieToActors.current.clear()
    },
    getNodeCount: () => nodeDS.current.length,
    getNode: (id: string) => nodeDS.current.get(id),
    getEdge: (id: string) => edgeDS.current.get(id),
    getNodes: () => nodeDS.current.get(),
    focusNode: (id: string) => {
      networkRef.current?.focus(id, { animation: true, scale: 1.25 })
      // select it to highlight it, without its edges
      networkRef.current?.selectNodes([id], false)
    },
    getDOMPosition: (id: string) =>  {
      const canvasPos = networkRef.current?.getPosition(id) ?? { x:0 ,y:0 }
      return networkRef.current?.canvasToDOM(canvasPos) ?? { x: 0, y: 0}
    },
    getNumConnections: (id:string) => {
      if(!nodeDS.current.get(id)) return 0
      const edgeIds = (networkRef.current?.getConnectedEdges(id) ?? []) as string[]
      return edgeDS.current.get(edgeIds).filter(e => !e.hidden).length
      // TODO add back better node remove function
    }
  }));
  
  // mount/unmount useeffect
  useEffect(()=> {
    if(!containerRef.current) return

    networkRef.current = new Network(
      containerRef.current,
      {
        nodes: nodeDS.current,
        edges: edgeDS.current
      },
      OPTIONS 
    )

    // dragging a node wakes the layout up, freeze it again afterwards
    networkRef.current.on('dragStart', ({ nodes }: { nodes: string[] }) => {
      if(nodes.length) clearTimeout(freezeTimer.current)
    })
    networkRef.current.on('dragEnd', ({ nodes }: { nodes: string[] }) => {
      if(nodes.length) runPhysics()
    })

    // destroy on unmount
    return () => {
      clearTimeout(freezeTimer.current)
      networkRef.current!.destroy()
    }
  }, [])

  // update graph options with settings
  useEffect(() => {
    if (!networkRef.current) return

    networkRef.current.setOptions({
      ...OPTIONS, // base config
      physics: settings.physicsEngine === "forceAtlas2Based"
        ? physics_forceAtlas2Based
        : physics_barnesHut,
      // more settings? add them here
    })
    runPhysics()
  }, [settings.physicsEngine])

  // add the click handler
  useEffect(() => {
    if(!networkRef.current) return

    const handleClick = (params: { nodes: string[]; }) => {
      const nodeId = params.nodes[0];
      if(!nodeId) return
      if (networkRef.current?.isCluster(nodeId)) {
        networkRef.current?.openCluster(nodeId)
        return
      }
      onNodeClick(nodeId);
    }

    networkRef.current.on('click', handleClick);

    return () => 
      networkRef.current?.off('click', handleClick)

  }, [onNodeClick])

  useEffect(() => {
    if(!networkRef.current) return

    const handleHover = (params: { node: string; }) => {
      const nodeId = params.node;
      if(!nodeId) return
      if (networkRef.current?.isCluster(nodeId)) return

      onNodeHover(nodeId);
    }

    networkRef.current.on('hoverNode', handleHover);

    return () => 
      networkRef.current?.off('hoverNode', handleHover)

  }, [onNodeHover])

  useEffect(() => {
    if(!networkRef.current) return

    const handleBlur= (params: { node: string }) => {
      const nodeId = params.node;
      if(!nodeId) return
      if (networkRef.current?.isCluster(nodeId)) return

      onNodeBlur(nodeId)
    }

    networkRef.current.on('blurNode', handleBlur);

    return () => 
      networkRef.current?.off('blurNode', handleBlur)

  }, [onNodeBlur])

  // handle edge hover
  useEffect(() => {
    if(!networkRef.current) return

    const handleHover = (params: { edge: string, pointer: { DOM: { x:number, y: number }} }) => {
      const {edge, pointer} = params
      if(!edge) return
      if(!pointer?.DOM?.x || !pointer?.DOM?.y) return

      onEdgeHover(edge, {
        x: pointer.DOM.x,
        y: pointer.DOM.y
      })
    }

    networkRef.current.on('hoverEdge', handleHover);

    return () => 
      networkRef.current?.off('hoverEdge', handleHover)

  }, [onEdgeHover])

  useEffect(() => {
    if(!networkRef.current) return

    const handleBlur= (params: { edge: string }) => {
      const edgeId = params.edge;
      if(!edgeId) return

      onEdgeBlur(edgeId)
    }

    networkRef.current.on('blurEdge', handleBlur);

    return () => 
      networkRef.current?.off('blurEdge', handleBlur)

  }, [onEdgeBlur])

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
    />
  )
}

export default Graph