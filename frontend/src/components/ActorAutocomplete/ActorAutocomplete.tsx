import Autocomplete from "./Autocomplete"
import { searchActors } from "../../api"

export interface Actor {
    id: string,
    name: string,
    birthYear?: string
}

const ActorAutocomplete = ({ 
   onSelect 
 }: { 
    onSelect: (actor:Actor) => void
}) => {
   return (
        <Autocomplete<Actor>
            onSelect={onSelect}
            onQueryChange={searchActors}
            label="choose an actor"
            placeholder="keanu reeves"
            displayItem={(actor) => `${actor.name} ${actor.birthYear ? actor.birthYear : ''}`}
        />
   ) 
}

export default ActorAutocomplete