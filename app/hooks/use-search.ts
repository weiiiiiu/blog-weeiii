import { createNaive, type Match, type Naive, type Result, type SearchConfig, type SearchObj } from 'lib/search'
import React, { useCallback, useRef, useState } from 'react'

export type SearchStatus = {
  isSearch: "ready" | "searching" | "done",
  searchText: string,
}

interface ParsedQuery<T extends SearchObj> {
  patterns: string[]
  config?: SearchConfig<T>
}

/** Pattern separators: whitespace, comma, period (Chinese and English) */
const SEPARATOR = /[\s,，.。、]+/

/**
 * Parse search query string with field syntax support
 *
 * - `field:pattern1,pattern2` searches one field, but only when `field` is one
 *   of `fields` — so "10:30" or "http://…" stay plain text.
 * - `pattern1 pattern2` searches all fields.
 *
 * Examples (fields = ["title", "tags", …]):
 * - "tags:react,vue" → patterns: ["react", "vue"], fields: ["tags"]
 * - "title:hello world" → patterns: ["hello", "world"], fields: ["title"]
 * - "hello world" → patterns: ["hello", "world"], all fields
 */
export function parseSearchQuery<T extends SearchObj>(
  query: string,
  fields?: ReadonlyArray<keyof T>,
): ParsedQuery<T> {
  const trimmed = query.trim()
  const split = (s: string) => s.split(SEPARATOR).filter(Boolean)

  const fieldMatch = trimmed.match(/^(\w+):(.*)$/)
  if (fieldMatch && (!fields || fields.includes(fieldMatch[1] as keyof T))) {
    return {
      patterns: split(fieldMatch[2]),
      config: { fields: [fieldMatch[1] as keyof T] },
    }
  }
  return { patterns: split(trimmed) }
}

type Props<T extends SearchObj, R extends Result> = {
  /** html input element reference */
  inputRef: React.RefObject<HTMLInputElement | null>,
  /** receives the results of each search */
  setRes: React.Dispatch<React.SetStateAction<R[]>>
  /** loads the source data; called once, on the first search */
  initData: () => Promise<{
    data: T[]
    fields: Array<keyof T>
    buildResult: (obj: T, matches: Match[]) => R
  }>
}

/** `search()` searches the current content of `inputRef`; the index loads on first use. */
function useSearch<T extends SearchObj, R extends Result>({
  inputRef,
  setRes,
  initData
}: Props<T, R>) {
  const [searchStatus, setSearchStatus] = useState<SearchStatus>({
    isSearch: "ready",
    searchText: "",
  })
  // One shared promise: searches typed while the index downloads wait for the
  // same request and resolve in order, so the latest query is applied last.
  const engine = useRef<Promise<Naive<T, R>> | undefined>(undefined)

  const search = useCallback(async () => {
    const str = inputRef.current?.value.trim()
    if (!str) return

    setSearchStatus({ isSearch: "searching", searchText: str })
    try {
      engine.current ??= initData()
        .then(({ data, fields, buildResult }) => createNaive<T, R>({ data, field: fields, buildResult }))
        .catch((err) => {
          engine.current = undefined // allow a retry on the next search
          throw err
        })
      const e = await engine.current
      const { patterns, config } = parseSearchQuery<T>(str, e.fields)
      setRes(e.search(patterns, config))
    } catch (err) {
      console.error("[search] failed to load the search index", err)
      setRes([])
    }
    setSearchStatus(s => ({ ...s, isSearch: "done" }))
  }, [initData, inputRef, setRes])

  return { searchStatus, search }
}

export default useSearch
