import { useCallback, useContext, useRef, useState } from 'react'
import './App.css'
import Graph from './components/Graph/Graph'
import InfoBar from './components/InfoBar'
import type { Expansion, GraphHandle } from './components/Graph/Graph.dto'
import type { Actor } from './components/ActorAutocomplete/ActorAutocomplete'
import ActorAutocomplete from './components/ActorAutocomplete/ActorAutocomplete'
import NodeModal from './components/NodeModal'
import Sidebar from './components/Sidebar'
import { SettingsContext } from './context/SettingsContext'
import EdgeModal from './components/EdgeModal'
import { fetchExpansion } from './api'

// don't flash a loading message for fast requests
const LOADING_DELAY_MS = 300

function App() {
  const [rootActor, setRootActor] = useState("")
  const [expanded, setExpanded] = useState<string[]>([])
  const [nodeCount, setNodeCount] = useState(0)
  const [hoveredNode, setHoveredNode] = useState("")
  const [hoveredEdge, setHoveredEdge] = useState("")
  const [pointerPos, setPointerPos] = useState({ x:0, y:0 })
  const [menuOpen, setMenuOpen] = useState(false)
  const { settings }= useContext(SettingsContext)

  // graph
  const graphRef = useRef<GraphHandle>(null)

  // shown below the search, for slow or failed requests
  const [message, setMessage] = useState("")

  const loadExpansion = useCallback(async (id: string, errorMessage: string) => {
    const timer = setTimeout(() => setMessage("loading..."), LOADING_DELAY_MS)
    try {
      const expansion = await fetchExpansion(id)
      setMessage("")
      return expansion
    } catch (err) {
      console.error(errorMessage, err)
      setMessage(errorMessage)
      return null
    } finally {
      clearTimeout(timer)
    }
  }, [])

  // latest requested root, responses for any other root are outdated
  const currentRoot = useRef("")

  const expandNode = useCallback(async (id: string) => {
    if(expanded.includes(id)) return

    const root = currentRoot.current
    const expansion = await loadExpansion(id, "couldn't expand this actor, try again")
    if(!expansion || currentRoot.current !== root) return

    graphRef.current?.addData(expansion)
    setExpanded((prev) => prev.includes(id) ? prev : [id, ...prev])
    setNodeCount(graphRef.current?.getNodeCount() ?? 0)
  }, [expanded, loadExpansion])

  const onSelectRoot = useCallback(async (root: Actor) => {
    const previousRoot = currentRoot.current
    currentRoot.current = root.id

    const expansion = await loadExpansion(root.id, `couldn't load ${root.name}, try again`)
    if(currentRoot.current !== root.id) return
    if(!expansion) {
      // the previous graph is still on screen
      currentRoot.current = previousRoot
      return
    }

    graphRef.current?.clear()
    graphRef.current?.addData(expansion)

    setRootActor(root.id)
    setExpanded([root.id])
    setNodeCount(graphRef.current?.getNodeCount() ?? 0)
  }, [loadExpansion])

  const countNewNodes = useCallback((expansion: Expansion) =>
    expansion.newNodes.filter(n => !graphRef.current?.getNode(n.id)).length
  , [])

  return (
    <div className='relative w-screen h-screen overflow-hidden'>
      <div className='absolute inset-0 z-0'>
        <Graph 
          ref={graphRef} 
          onNodeClick={expandNode} 
          onNodeBlur={() => setHoveredNode("")}
          onNodeHover={setHoveredNode}
          onEdgeHover={(id, pointer) => {
            setHoveredEdge(id)
            setPointerPos(pointer)
          }}
          onEdgeBlur={() => setHoveredEdge("")}
          />
        <NodeModal
          node={graphRef.current?.getNode(hoveredNode) ?? null}
          getDOMPosition={graphRef.current?.getDOMPosition ?? (()=>({ x: 0, y: 0}))}
          isExpanded={expanded.includes(hoveredNode)}
          numConnections={graphRef.current?.getNumConnections(hoveredNode) ?? 0}
          countNewNodes={countNewNodes}
        />
        <EdgeModal 
          edge={graphRef.current?.getEdge(hoveredEdge) ?? null}
          pointerPosition={pointerPos}
        />
      </div>

      <div className='absolute z-100'>
        <button
          className="p-0! border-0! bg-transparent!"
          aria-label="Settings menu"
          aria-expanded={menuOpen}
          onClick={()=>setMenuOpen(v => !v)}
        >
          <img className="w-12 h-12" src="/burger_white.svg" alt=""/>
        </button>
      </div>

      <div 
        className={`absolute w-full px-4 flex flex-col items-center transition-transform duration-1200 z-10 ${
          !rootActor ? 'translate-y-100' : 'translate-y-10'
        }`}
      >
        <ActorAutocomplete onSelect={onSelectRoot}/>
        { message &&
          <div role="status" className="text-gray-200 text-sm mt-2 px-3 py-1 rounded bg-[#242424]/80">{message}</div>
        }
        { !rootActor && 
          <div className="text-gray-400 text-sm italic p-2">hint: click a node to expand the graph</div>
        }
      </div>
      
      {
        !settings.hideBottomBar && <div className={`absolute w-full bottom-10 transition transform duration-2000 ${!rootActor ? 'translate-y-100 invisible' : 'visible'}`}>
          <InfoBar 
            nodeCount={nodeCount} 
            expanded={expanded} 
            getNode={graphRef.current?.getNode ?? (() => null)}
            getNodes={graphRef.current?.getNodes ?? (()=>[])}
            focusNode={graphRef.current?.focusNode ?? (()=>null)}
          />
        </div>
      }

      

      <Sidebar isOpen={menuOpen} />
    </div>
  )
}

export default App
