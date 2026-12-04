import type { Engine, Match, Result, SearchConfig, SearchObj } from "./common";

interface Config<T extends SearchObj, R extends Result> {
  /** Data to search in */
  data: T[];
  /** Fields to search. `tags` matches whole tags; other fields (string or string[]) match substrings. */
  field: Array<keyof T>;
  /** Build a result from the source object and its matches, e.g. `(obj, matches) => ({ id: obj.id, matches })` */
  buildResult: (obj: T, matches: Match[]) => R;
}

export interface Naive<T extends SearchObj = SearchObj, R extends Result = Result>
  extends Engine<T> {
  fields: Array<keyof T>;
  search: (patterns: string[], config?: SearchConfig<T>) => R[];
}

type Text = { raw: string; lower: string };
type Matcher = { word: string; find: (lower: string) => number };

/**
 * Naive in-memory search.
 *
 * Granularity is one object; all patterns must hit the same field.
 * Patterns are an ordered AND with partial matching: [p1], [p1, p2], [p1, p2, p3]
 * can match, [p2] alone cannot — earlier words weigh more, and the first miss
 * stops matching that field. Results are ranked by the number of matched words.
 * Pure Latin words match on word boundaries; anything else (CJK, "c++") is a
 * substring match, since the browser has no word segmenter for Chinese.
 */
export function createNaive<T extends SearchObj, R extends Result>(
  conf: Config<T, R>,
): Naive<T, R> {
  // Lower-case every searchable field once instead of on every keystroke.
  const docs = conf.data.map((obj) => {
    const texts = new Map<keyof T, Text>();
    for (const f of conf.field) {
      const v = obj[f];
      const raw =
        typeof v === "string" ? v : Array.isArray(v) ? v.join(" ") : undefined;
      if (f !== "tags" && raw) texts.set(f, { raw, lower: raw.toLowerCase() });
    }
    return { obj, texts };
  });

  const toMatcher = (p: string): Matcher => {
    const word = p.toLowerCase();
    if (/^[a-z]+$/.test(word)) {
      const re = new RegExp(`\\b${word}\\b`);
      return { word, find: (s) => s.search(re) };
    }
    return { word, find: (s) => s.indexOf(word) };
  };

  const findInDoc = (
    { obj, texts }: (typeof docs)[number],
    patterns: string[],
    matchers: Matcher[],
    fields: Array<keyof T>,
  ): R | null => {
    for (const f of fields) {
      if (f === "tags") {
        const hit = (obj.tags ?? []).filter((t) => patterns.includes(t));
        if (hit.length > 0) return conf.buildResult(obj, hit.map((word) => ({ word })));
        continue;
      }

      const text = texts.get(f);
      if (!text) continue;
      const matches: Match[] = [];
      for (const m of matchers) {
        const i = m.find(text.lower);
        if (i === -1) break;
        matches.push({
          word: m.word,
          excerpt:
            f === "title"
              ? undefined
              : text.raw.slice(Math.max(0, i - 10), i + 40).replaceAll("\n", ""),
        });
      }
      if (matches.length > 0) return conf.buildResult(obj, matches);
    }
    return null;
  };

  const search = (patterns: string[], config?: SearchConfig<T>): R[] => {
    patterns = patterns.map((s) => s.trim()).filter(Boolean);
    if (patterns.length === 0) return [];

    const requested = config?.fields?.filter((f) => conf.field.includes(f));
    const fields = requested?.length ? requested : conf.field;
    const matchers = patterns.map(toMatcher);

    const results: R[] = [];
    for (const doc of docs) {
      const r = findInDoc(doc, patterns, matchers, fields);
      if (r) results.push(r);
    }
    // Stable sort: equal ranks keep data order (newest first).
    return results.sort((a, b) => b.matches.length - a.matches.length);
  };

  return { fields: conf.field, search };
}
