import rehypeHighlight from "rehype-highlight";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { defineConfig, s } from "velite";
import { isValidDate, parseDate } from "./lib/date";
import { buildMemoCsrData, splitMemo } from "./lib/data/server/memos";
import { buildRss, buildSiteMap } from "./lib/data/server/rss";
import { buildSearchIndex } from "./lib/data/server/searchindex";
import { remarkUnrwrapImages } from "./lib/remark/remark-unwrap-images";
import { rehypeImageLoading } from "./lib/rehype/rehype-image-loading";

// `s` is extended from Zod with some custom schemas,
// you can also import re-exported `z` from `velite` if you don't need these extension schemas.

// Replaces s.isodate(), which reads "2026-09-08 23:06:00" in the build machine's
// time zone. Timezone-less dates are written in siteInfo.timeZone.
const siteDate = () =>
  s
    .string()
    .refine((v) => isValidDate(parseDate(v)), "Invalid date string")
    .transform((v) => parseDate(v).toISOString());

export default defineConfig({
  collections: {
    posts: {
      name: "Post", // collection type name
      pattern: "posts/*.md", // content files glob pattern
      schema: s
        .object({
          title: s.string().max(99), // Zod primitive type
          slug: s.path().transform((p) => p.split("/").pop()!), // url
          // slug: s.path(), // auto generate slug from file path
          date: siteDate(), // output ISO string (UTC)
          description: s.string().nullish(),
          cover: s.image().nullish(), // input image relative path, output image object with blurImage.
          draft: s.boolean().default(false),
          metadata: s.metadata(), // extract markdown reading-time, word-count, etc.
          excerpt: s.excerpt(), // excerpt of markdown content
          content_html: s.markdown(), // transform markdown to html
          content_jsx: s.mdx({
            remarkPlugins: [remarkGfm, remarkUnrwrapImages],
            rehypePlugins: [rehypeSlug, rehypeHighlight, rehypeImageLoading],
          }), // transform markdown to MDX component
          toc: s.toc({ maxDepth: 3 }), // generate table of contents from markdown headings
          tags: s.array(s.string()).default([]).nullish(), // array of strings
          categories: s.string().nullish(),
          keywords: s
            .string()
            .nullish()
            .transform((s) => s?.split(",").map((k) => k.trim()) || []),
        })
        // more additional fields (computed fields)
        .transform((data) => ({ ...data, permalink: `/posts/${data.slug}` })),
    },
    about: {
      name: "About",
      pattern: "pages/about.md",
      single: true, // 只有一个文件，输出对象而非数组
      schema: s.object({
        hero: s.string().nullish(),
        subtitle: s.string().nullish(),
        description: s.string().nullish(),
        cover: s.string().nullish(), // 头图路径，如 /imgs/bg.jpg
        content_html: s.markdown(),
      }),
    },
    memos: {
      name: "Memo",
      pattern: "memos/*.md",
      schema: s
        .object({
          title: s.string().max(99),
          file_path: s.path(),
          date: siteDate(),
          description: s.string().nullish(),
          word_count: s.metadata().transform((m) => m.wordCount),
          draft: s.boolean().default(false),
          memos: s.raw().transform((raw) => splitMemo(raw)), // content to be split
        })
        // 正文开头未写 ## 时 splitMemo 会留空 id，用文件自身的 date 回填
        .transform((data) => ({
          ...data,
          memos: data.memos.map((m) =>
            m.id === "" ? { ...m, id: data.date } : m,
          ),
        })),
    },
  },
  async complete(data, context) {
    await buildMemoCsrData(data.memos);
    await buildRss(data.posts, data.memos);
    await buildSiteMap(data.posts);
    await buildSearchIndex(data.posts, data.memos);
  },
});
