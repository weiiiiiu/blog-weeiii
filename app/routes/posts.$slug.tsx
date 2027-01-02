import { dateToYMDHM, SITE_TIME_ZONE } from "lib/date";
import { useMemo, useRef, useState } from "react";
import { ReadingColumn } from "~/components/common/layout";
import { siteInfo } from "site.config";
import { MDCodeFence } from "~/components/markdown/MDCodeFence";
import { MDImg } from "~/components/markdown/MDImg";
import { MDParagraph, MDXContent } from "~/components/markdown/MDXComponent";
import { FloatButtons } from "~/components/post/FloatButtons";
import { Pagination } from "~/components/post/Pagination";
import { PostMeta } from "~/components/post/PostMeta";
import { TableOfContents } from "~/components/post/TableOfContents";
import { useTocHighlight } from "~/hooks/use-toc-highlight";
import type { Route } from "./+types/posts.$slug";

export async function loader({ params }: Route.LoaderArgs) {
  const { posts_db } = await import("lib/data/server/posts");
  const all = posts_db.velite;
  const i = all.findIndex((p) => p.slug === params.slug);
  if (i === -1) throw new Response("Not Found", { status: 404 });

  const p = all[i];
  // Only what the page renders: content_html / excerpt / metadata would be
  // inlined into every prerendered HTML and .data file for nothing.
  const post = {
    slug: p.slug,
    title: p.title,
    date: p.date,
    description: p.description || p.excerpt?.slice(0, 160) || "",
    cover: p.cover?.src,
    tags: p.tags ?? [],
    categories: p.categories,
    keywords: p.keywords,
    toc: p.toc,
    content_jsx: p.content_jsx,
  };
  const link = (q?: (typeof all)[number]) =>
    q ? { title: q.title, slug: q.slug } : null;

  // Prev = newer post (lower index), Next = older post (higher index)
  return { post, prevPost: link(all[i - 1]), nextPost: link(all[i + 1]) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const { post } = loaderData;
  const { description } = post;
  const url = `${siteInfo.domain}/posts/${post.slug}`;
  const keywords = [
    ...(post.keywords || []),
    ...(post.tags || []),
    post.categories,
  ]
    .filter(Boolean)
    .join(", ");

  return [
    { title: post.title },
    { name: "description", content: description },
    { name: "keywords", content: keywords },
    { name: "author", content: siteInfo.author },
    // Open Graph
    { property: "og:title", content: post.title },
    { property: "og:description", content: description },
    { property: "og:type", content: "article" },
    { property: "og:url", content: url },
    ...(post.cover ? [{ property: "og:image", content: post.cover }] : []),
    { property: "article:published_time", content: post.date },
    { property: "article:author", content: siteInfo.author },
    // Twitter Card
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: post.title },
    { name: "twitter:description", content: description },
    ...(post.cover ? [{ name: "twitter:image", content: post.cover }] : []),
  ];
}

export default function BlogPost({ loaderData }: Route.ComponentProps) {
  const { post, prevPost, nextPost } = loaderData;
  const contentRef = useRef<HTMLDivElement>(null);
  const [isMobileTocOpen, setIsMobileTocOpen] = useState(false);
  const headings = useMemo(() => flattenToc(post.toc), [post.toc]);

  const { currentIndex, isViewing, scrollTo } = useTocHighlight(
    headings,
    contentRef,
  );
  const mdxComponents = useMemo(() => {
    return {
      p: MDParagraph,
      img: MDImg,
      pre: MDCodeFence,
    };
  }, []);

  return (
    <>
      {/* Main article */}
      <ReadingColumn>
        <article className="relative">
          <h1 className="mx-auto mt-0 mb-0 text-center sm:w-4/5">
            {post.title}
          </h1>
          <PostMeta
            date={post.date}
            categories={post.categories}
            tags={post.tags}
          />
          <div className="relative">
            <div ref={contentRef} className="markdown-wrapper">
              {/* SSR rendered markdown */}
              <MDXContent code={post.content_jsx} components={mdxComponents} />
            </div>
            <div className="heading-track">
              <TableOfContents
                key={post.slug}
                flatItems={headings}
                currentIndex={currentIndex}
                isMobileOpen={isMobileTocOpen}
                onClose={() => setIsMobileTocOpen(false)}
                onScrollTo={scrollTo}
              />
            </div>
          </div>

          <section>
            <div className="mt-16 text-right text-sm opacity-50">
              更新于{" "}
              {dateToYMDHM(new Date(post.date), SITE_TIME_ZONE).slice(0, 10)}
            </div>
          </section>

          <Pagination prevPost={prevPost} nextPost={nextPost} />
        </article>
      </ReadingColumn>

      {/* Float buttons */}
      <FloatButtons
        isViewing={isViewing}
        onTocToggle={() => setIsMobileTocOpen((v) => !v)}
      />
    </>
  );
}

type TocItem = {
  title: string;
  url: string;
  items: TocItem[];
};
// Flatten nested TOC items for easier tracking
function flattenToc(
  items: {
    title: string;
    url: string;
    items: TocItem[];
  }[],
  depth = 1,
): Array<{ title: string; id: string; depth: number }> {
  const result: Array<{ title: string; id: string; depth: number }> = [];
  for (const item of items) {
    result.push({
      title: item.title,
      id: item.url.replace("#", ""),
      depth,
    });
    if (item.items?.length) {
      result.push(...flattenToc(item.items, depth + 1));
    }
  }
  return result;
}
