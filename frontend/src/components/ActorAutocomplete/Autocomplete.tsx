import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from "react"

const DEBOUNCE_MS = 150

export interface AutocompleteProps<T> {
    dropdownDirection?: 'UP' | 'DOWN'
    onSelect: (item: T) => void
    onQueryChange: (query: string) => Promise<T[]>
    label: string
    placeholder: string
    displayItem: (item: T) => string
}

function Autocomplete<T extends { id: string }>({ 
   onSelect,
   onQueryChange,
   label,
   placeholder,
   displayItem,
   // could be calculated using getBoundingClientRect
   dropdownDirection = 'DOWN'
 }: AutocompleteProps<T>) {
    const inputId = useId()
    const [query, setQuery] = useState("")
    const [results, setResults] = useState<T[]>([])
    // the query that `results` belongs to
    const [resultsQuery, setResultsQuery] = useState("")
    const [showDropdown, setShowDropdown] = useState(false)
    const [failed, setFailed] = useState(false)
    // item highlighted with the arrow keys
    const [activeIndex, setActiveIndex] = useState(-1)
    const isOpen = showDropdown && results.length > 0

    useEffect(() => {
        setActiveIndex(-1)
        setFailed(false)

        if(query === ""){
            setResults([])
            setResultsQuery("")
            setShowDropdown(false)
            return
        }

        setShowDropdown(true)

        // ignore the response if the query changed in the meantime
        let stale = false
        const timer = setTimeout(async () => {
            try {
                const items = await onQueryChange(query)
                if(stale) return
                setResults(items)
                setResultsQuery(query)
                setActiveIndex(-1)
            } catch (err) {
                console.error("Search failed", err)
                if(stale) return
                setResults([])
                setFailed(true)
            }
        }, DEBOUNCE_MS)

        return () => {
            stale = true
            clearTimeout(timer)
        }
    }, [query])

    const formSubmit = async (e:FormEvent) => {
        e.preventDefault()
        if(isOpen && results[activeIndex]) {
            handleSubmit(results[activeIndex])
            return
        }
        try {
            // enter can be pressed before the results for the query are in
            const items = resultsQuery === query ? results : await onQueryChange(query)
            if(items.length > 0) handleSubmit(items[0])
        } catch (err) {
            console.error("Search failed", err)
            setFailed(true)
        }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
        if(e.key === "Escape") {
            setShowDropdown(false)
            setActiveIndex(-1)
            return
        }
        if((e.key !== "ArrowDown" && e.key !== "ArrowUp") || results.length === 0) return

        e.preventDefault()
        setShowDropdown(true)
        const step = e.key === "ArrowDown" ? 1 : -1
        setActiveIndex(i => i === -1 && step === -1
            ? results.length - 1
            : (i + step + results.length) % results.length
        )
    }

    const handleSubmit = (item: T) => {
        onSelect(item) 
        setShowDropdown(false)
        setActiveIndex(-1)
    }

    return (
        <form onSubmit={formSubmit} className="relative flex flex-col w-100 max-w-full">
            <label htmlFor={inputId} className="text-left">{label}</label>
            <input 
                id={inputId}
                placeholder={placeholder}
                className="border rounded w-full bg-[#242424]/80"
                required
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setShowDropdown(false)}
                autoComplete="off"
                role="combobox"
                aria-expanded={isOpen}
                aria-controls={`${inputId}-list`}
                aria-activedescendant={isOpen && activeIndex >= 0 ? `${inputId}-${activeIndex}` : undefined}
            />
            { showDropdown && query !== "" && (failed || (resultsQuery === query && results.length === 0)) &&
            <div role="status" className={`absolute z-10 border rounded w-full px-4 py-2 text-gray-400 bg-[#242424] ${
                dropdownDirection === 'DOWN' ? "top-full mt-2" : "bottom-full"
            }`}>
                {failed ? "search failed, try again" : "no matches"}
            </div>
            }
            { isOpen &&
            <ul id={`${inputId}-list`} role="listbox" className={`absolute z-10 border rounded shadow-lg max-h-60 overflow-auto w-full ${
                dropdownDirection === 'DOWN' ? "top-full mt-2" : "bottom-full"
            }`}>
                {results.map((item, i) => (
                    <li
                        key={item.id}
                        id={`${inputId}-${i}`}
                        role="option"
                        aria-selected={i === activeIndex}
                        ref={i === activeIndex ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                        className={`px-4 py-2 cursor-pointer hover:bg-[#4E4E4E]/80 ${
                            i === activeIndex ? "bg-[#4E4E4E]/80" : "bg-[#242424]/80"
                        }`}
                        onMouseDown={(e) => {
                            e.preventDefault()
                            handleSubmit(item)
                        }}
                    >
                        {displayItem(item)}
                    </li>
                ))}
                </ul>
            }
        </form>
    )
}

export default Autocomplete