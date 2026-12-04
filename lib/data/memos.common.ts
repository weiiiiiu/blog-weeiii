/**
 * This file is for the type def of const var for Both SSR and CSR Usage
 */

export interface MemoInfo {
  memos: number;
  tags: number;
  imgs: number;
  pages: number;
}

export const INFOFILE = "status.json";
/** Memos per CSR page file: public/data/memos/{page}.json */
export const MEMO_PAGE_SIZE = 10;
export const MEMO_CSR_API = "/data/memos";

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export interface MemoPost {
  id: string; // Heading2 title
  content: string;
  tags: string[];
  imgs_md: string[];
  sourceFile: string;
  csrIndex: [number, number]; // page index
  word_count: number;
}

export interface MemoPostJsx {
  id: string; // Heading2 title
  content_jsx?: string; // compiled jsx code
  tags: string[];
  imgs_md: string[];
  sourceFile: string;
  csrIndex: [number, number]; // page index
  word_count: number;
}

export type MemoTag = {
  name: string;
  memoIds: string[];
};

export interface MemoLoaderData {
  memos: MemoPostJsx[];
  info: MemoInfo;
  tags: MemoTag[];
  source: "SSG" | "CSR";
  filterTag?: string;
  searchQuery?: string;
}
