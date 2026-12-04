import type veliteConfig from "../../../velite.config";
// server side, must use relative path becuase 
// it will be translated to await import(".velite") in runtime,
import { posts } from "../../../.velite";

type Collections = typeof veliteConfig.collections;
type Post = Collections["posts"]["schema"]["_output"];

import { dateToYMDHM, SITE_TIME_ZONE } from "lib/date";

const TAG_UNTAGGED = "Untagged";

export type PostsDB = ReturnType<typeof buildPostsDB>;

/**
 * Build posts database from velite data
 */
export function buildPostsDB(postsData: Post[]) {
  console.log("[posts.ts] building posts database from Velite...");

  /**
   * metas sorted by date (newest first)
   */
  const velite = [...postsData].sort((a, b) => {
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  /**
   * categories with post counts
   */
  const categories = (function () {
    const cats = new Map<string, number>();

    velite.forEach((p) => {
      if (p.categories) {
        const c = p.categories;
        cats.set(c, (cats.get(c) || 0) + 1);
      }
    });

    return cats;
  })();

  /**
   * tags with post counts
   */
  const tags = (function () {
    const tagMap = new Map<string, number>();
    let untaggedCount = 0;

    velite.forEach((p) => {
      if (p.tags && p.tags.length > 0) {
        p.tags.forEach((t) => {
          tagMap.set(t, (tagMap.get(t) || 0) + 1);
        });
      } else {
        untaggedCount++;
      }
    });

    if (untaggedCount > 0) {
      tagMap.set(TAG_UNTAGGED, untaggedCount);
    }

    return tagMap;
  })();

  /**
   * return posts in tag t, sorted by date
   */
  function inTag(t: string) {
    return velite
      .filter(
        // Untagged must match how `tags` counts it: null and [] both count.
        (p) => p.tags?.includes(t) || (t === TAG_UNTAGGED && !p.tags?.length),
      )
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        date: p.date,
      }));
  }

  /**
   * return posts in category c, sorted by date
   */
  function inCategory(c: string) {
    return velite
      .filter((p) => p.categories === c)
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        date: p.date,
      }));
  }

  return {
    velite,
    categories,
    tags,
    inTag,
    inCategory,
  };
}

export const posts_db: PostsDB = buildPostsDB(posts);

/**
 * Group posts by year in the site time zone; dates become "YYYY-MM-DD HH:mm".
 */
export function groupByYear(
  posts: { slug: string; title: string; date: string }[],
): Record<string, { slug: string; title: string; date: string }[]> {
  const tree: Record<string, { slug: string; title: string; date: string }[]> =
    {};
  for (const p of posts) {
    const date = dateToYMDHM(new Date(p.date), SITE_TIME_ZONE);
    (tree[date.slice(0, 4)] ??= []).push({ slug: p.slug, title: p.title, date });
  }
  return tree;
}
