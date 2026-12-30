import type { EdgeType } from "./Graph/Graph.dto"

interface EdgeModalProps {
    edge: EdgeType| null
    pointerPosition: {
        x: number,
        y: number
    }
  }
  
  const EdgeModal = ({ edge, pointerPosition }: EdgeModalProps) => {
    if (!edge) return null

    // only long lists need the pointer, to scroll. Otherwise let it through
    // so the tooltip doesn't block the nodes and edges underneath
    const needsScroll = (edge.inCommon?.length ?? 0) > 5
  
    return (
      <div
        className={`absolute bg-[#333] text-white text-sm rounded-lg shadow-md px-4 py-3 z-50 text-left ${needsScroll ? '' : 'pointer-events-none'}`}
        style={{ left: pointerPosition.x + 10, top: pointerPosition.y + 10 }}
      >
        <div className="font-semibold">in common:</div>
        <ul className="max-h-64 overflow-y-auto pr-2 space-y-2">
          {edge.inCommon?.map(ic => 
            <li key={ic.movieId}>
              <div>{ic.title} - {ic.year}</div>
              <div className="text-gray-400 text-xs">ID: {ic.movieId}</div>
            </li>
            )}
        </ul>
      </div>
    )
  }


export default EdgeModal 