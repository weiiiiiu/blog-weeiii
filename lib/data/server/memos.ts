import { writeJson } from "lib/fs/fs";
import type veliteConfig from "../../../velite.config";

import { toMdxCode } from "lib/md-compile/compile";
import { extractTags, remarkTag } from "lib/remark/remark-tag";
import path from "path";
import ReadingTime from "reading-time";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import {
  INFOFILE,
  MEMO_PAGE_SIZE as PAGE_SIZE,
  type MemoInfo,
  type MemoPost,
  type MemoPostJsx,
  type MemoTag,
} from "../memos.common";

type Collections = typeof veliteConfig.collections;
type Memo = Collections["memos"]["schema"]["_output"];

const MEMO_CSR_DATA_DIR = path.join(process.cwd(), "public", "data", "memos");
const IMG_LINE = /^!\[.*\]\(.+\)$/;

/**
 * Velite Processor: 一整文件的 Memo markdown raw string，按二级标题分割成多条 MemoPost
 * 1. 整行图片单独收集到 imgs_md，不进入 content
 * 2. 标签与正文渲染（remarkTag）使用同一规则提取
 * 正文开头没有 ## 时，开头内容自成一条，id 留空由 velite transform 回填为文件 date。
 */
export function splitMemo(raw: string, sourceFile: string = ""): MemoPost[] {
  const memos: MemoPost[] = [];
  const start = (id: string) =>
    memos.push({
      id,
      content: "",
      tags: [],
      imgs_md: [],
      sourceFile,
      csrIndex: [-1, -1], // set by buildMemoCsrData
      word_count: -1,
    });

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith("## ")) {
      start(line.slice(3).trim());
      continue;
    }
    if (memos.length === 0) {
      if (line.trim() === "") continue; // 跳过正文前的空行
      start("");
    }
    const memo = memos[memos.length - 1];
    if (IMG_LINE.test(line.trim())) memo.imgs_md.push(line.trim());
    else memo.content += line + "\n";
  }

  for (const memo of memos) {
    memo.tags = extractTags(memo.content);
    memo.word_count = ReadingTime(memo.content).words;
  }
  return memos;
}

/** All memos, newest file first (by file name), file order kept inside. */
export function flattenMemos(files: Memo[]): MemoPost[] {
  return [...files]
    .sort((a, b) => (a.file_path < b.file_path ? 1 : -1))
    .flatMap((file) => file.memos);
}

/**
 * Memo CSR Public Folder:
 * 1. paged MemoPostJsx[] json files
 * 2. imgs.json: memos with images
 * 3. tags.json: MemoTag[]
 * 4. status.json: MemoInfo
 */
export async function buildMemoCsrData(files: Memo[]) {
  const allMemos = flattenMemos(files);
  allMemos.forEach((memo, index) => {
    memo.csrIndex = [Math.floor(index / PAGE_SIZE), index % PAGE_SIZE];
  });

  const tags = buildTags(allMemos);
  const imgs = allMemos.filter((m) => m.imgs_md.length > 0);
  const info: MemoInfo = {
    memos: allMemos.length,
    tags: tags.length,
    imgs: imgs.length,
    pages: Math.ceil(allMemos.length / PAGE_SIZE),
  };

  const compiled: MemoPostJsx[] = await Promise.all(
    allMemos.map(async ({ content, ...rest }) => ({
      ...rest,
      content_jsx: (
        await toMdxCode(content, {
          remarkPlugins: [remarkGfm, remarkTag],
          rehypePlugins: [rehypeHighlight],
        })
      ).code,
    })),
  );

  await Promise.all([
    ...Array.from({ length: info.pages }, (_, page) =>
      writeJson(
        path.join(MEMO_CSR_DATA_DIR, `${page}.json`),
        compiled.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
      ),
    ),
    writeJson(path.join(MEMO_CSR_DATA_DIR, INFOFILE), info),
    writeJson(path.join(MEMO_CSR_DATA_DIR, "tags.json"), tags),
    writeJson(path.join(MEMO_CSR_DATA_DIR, "imgs.json"), imgs),
  ]);

  console.log(
    `[memos.ts] Built CSR data: ${allMemos.length} memos, ${info.pages} pages`,
  );
}

function buildTags(memos: MemoPost[]): MemoTag[] {
  const tagMap = new Map<string, string[]>();
  for (const memo of memos) {
    for (const tag of memo.tags) {
      const ids = tagMap.get(tag);
      if (ids) ids.push(memo.id);
      else tagMap.set(tag, [memo.id]);
    }
  }
  return Array.from(tagMap, ([name, memoIds]) => ({ name, memoIds }));
}
