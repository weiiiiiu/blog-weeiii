import {
  fetchJson,
  INFOFILE,
  MEMO_CSR_API,
  type MemoInfo,
  type MemoLoaderData,
  type MemoPostJsx,
  type MemoTag,
} from "../memos.common";
import { MEMO_SEARCH_INDEX_FILE, type MemoSearchObj } from "../search.common";
import { toMdxCode } from "lib/md-compile/compile";
import { remarkTag } from "lib/remark/remark-tag";
import { createNaive } from "lib/search";
import { parseSearchQuery } from "~/hooks/use-search";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

/** Loaded only for search/tag filtering; the default feed needs no compiler. */
export async function filterMemos(
  q: string | null,
  tag: string | null,
): Promise<MemoLoaderData | null> {
  const fields: Array<keyof MemoSearchObj> = ["tags", "content"];
  // Tag filter: exact tag name in the tags field
  const { patterns, config } = q
    ? parseSearchQuery<MemoSearchObj>(q, fields)
    : { patterns: tag ? [tag] : [], config: { fields: ["tags"] as typeof fields } };
  if (patterns.length === 0) return null;

  const [info, tags, searchIndex] = await Promise.all([
    fetchJson<MemoInfo>(`${MEMO_CSR_API}/${INFOFILE}`),
    fetchJson<MemoTag[]>(`${MEMO_CSR_API}/tags.json`),
    fetchJson<MemoSearchObj[]>(`/data/${MEMO_SEARCH_INDEX_FILE}`),
  ]);

  const results = createNaive({
    data: searchIndex,
    field: fields,
    buildResult: (obj, matches) => ({ ...obj, matches }),
  }).search(patterns, config);

  // Compile markdown to jsx for MemoCard
  const memos: MemoPostJsx[] = await Promise.all(
    results.map(async (r) => ({
      id: r.id,
      content_jsx: (
        await toMdxCode(r.content, {
          remarkPlugins: [remarkGfm, remarkTag],
          rehypePlugins: [rehypeHighlight],
        })
      ).code,
      tags: r.tags,
      imgs_md: r.imgs_md,
      sourceFile: "",
      csrIndex: [0, 0] as [number, number],
      word_count: r.word_count,
    })),
  );

  return {
    memos,
    info,
    tags,
    source: "CSR",
    filterTag: tag ?? undefined,
    searchQuery: q ?? undefined,
  };
}
