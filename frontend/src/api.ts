import type { Actor } from './components/ActorAutocomplete/ActorAutocomplete'
import type { Expansion } from './components/Graph/Graph.dto'

const getJSON = async <T,>(path: string): Promise<T> => {
  const res = await fetch(`/api/explore/${path}`)
  if (!res.ok) throw new Error(`${path} failed with status ${res.status}`)
  return res.json()
}

export const searchActors = async (query: string): Promise<Actor[]> => {
  const rows = await getJSON<{ result: Actor }[]>(`search?query=${encodeURIComponent(query)}`)
  return rows.map(r => r.result)
}

// Hovering a node loads its expansion to count the new nodes, so keep recent
// ones around: repeat hovers and the click that follows are then instant
const MAX_CACHED = 50
const expansions = new Map<string, Promise<Expansion>>()

export const fetchExpansion = (id: string): Promise<Expansion> => {
  const cached = expansions.get(id)
  if (cached) return cached

  const request = getJSON<Expansion>(`expand-node/${encodeURIComponent(id)}`)
  expansions.set(id, request)
  // don't remember failures
  request.catch(() => expansions.delete(id))

  if (expansions.size > MAX_CACHED) {
    expansions.delete(expansions.keys().next().value!)
  }
  return request
}
