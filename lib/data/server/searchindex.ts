import fs from "fs";
import path from "path";
import type veliteConfig from "../../../velite.config";
import { POSTS_SEARCH_INDEX_FILE, type PostSearchObj } from "../search.common";

const DATADIR = path.join(process.cwd(), "public", "data");

// Infer types from velite.config.ts schema (same as .velite/index.d.ts but without dependency on generated files)
type Collections = typeof veliteConfig.collections;
type Post = Collections["posts"]["schema"]["_output"];

/**
 * Strip HTML tags and convert to plain text for search indexing
 */
function htmlToPlainText(html: string): string {
  return (
    html
      // Remove script and style tags with content
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      // Remove HTML tags
      .replace(/<[^>]+>/g, " ")
      // Decode common HTML entities
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&#x2F;/g, "/")
      // Collapse multiple whitespace
      .replace(/\s+/g, " ")
      .trim()
  );
}

/**
 * Build search index from velite posts data
 * Called from velite.config.ts complete hook
 */
export async function buildPostsSearchIndex(postsData: Post[]) {
  console.log("🔍 [searchindex.ts] building posts search index...");

  const index: PostSearchObj[] = postsData
    .filter((p) => !p.draft)
    .map((p) => ({
      id: p.slug,
      title: p.title,
      content: htmlToPlainText(p.content_html),
      tags: p.tags ?? [],
      description: p.description ?? "",
      keywords: p.keywords ?? [],
      date: p.date,
    }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  await fs.promises.mkdir(DATADIR, { recursive: true });
  await fs.promises.writeFile(
    path.join(DATADIR, POSTS_SEARCH_INDEX_FILE),
    JSON.stringify(index),
  );

  console.log(`🔍 [searchindex.ts] ${index.length} posts indexed`);
}
