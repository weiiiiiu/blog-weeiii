import { dateToYMDHM, SITE_TIME_ZONE } from "lib/date";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { siteInfo } from "site.config";
import { MDCodeFence } from "~/components/markdown/MDCodeFence";
import { MDImg } from "~/components/markdown/MDImg";
import { MDXContent } from "~/components/markdown/MDXComponent";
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

const widthKey = "blog:reading-width";
const defaultWidth = 800;
const minWidth = 480;

function ReadingColumn({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointer: number;
    x: number;
    start: number;
    next: number;
  } | null>(null);
  const [preferred, setPreferred] = useState(defaultWidth);
  const [limit, setLimit] = useState(defaultWidth);
  const width = Math.min(preferred, limit);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    try {
      const saved = Number(localStorage.getItem(widthKey));
      if (Number.isFinite(saved) && saved >= minWidth) setPreferred(saved);
    } catch {}
    const observer = new ResizeObserver(([entry]) => {
      setLimit(Math.max(minWidth, Math.floor(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function save(value: number) {
    setPreferred(value);
    try {
      localStorage.setItem(widthKey, String(value));
    } catch {}
  }

  function finish(pointer: number, commit: boolean) {
    const pending = drag.current;
    if (!pending || pending.pointer !== pointer) return;
    drag.current = null;
    column.current?.style.removeProperty("--drag-width");
    if (commit && pending.next !== pending.start) save(pending.next);
  }

  return (
    <div className="reading-frame" ref={frame}>
      <div
        ref={column}
        className="reading-column px-5 py-15 max-sm:py-12"
        style={{ "--reading-width": width + "px" } as CSSProperties}
      >
        {children}
        {([-1, 1] as const).map((side) => (
          <div
            key={side}
            className="reading-rail"
            data-side={side === 1 ? "right" : "left"}
          >
            <div
              className="reading-grip"
              role="separator"
              aria-orientation="vertical"
              aria-label={side === 1 ? "正文宽度，右侧" : "正文宽度，左侧"}
              aria-valuemin={minWidth}
              aria-valuemax={limit}
              aria-valuenow={width}
              aria-valuetext={width + " 像素"}
              tabIndex={0}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0 || drag.current)
                  return;
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = {
                  pointer: event.pointerId,
                  x: event.clientX,
                  start: width,
                  next: width,
                };
              }}
              onPointerMove={(event) => {
                const grip = event.currentTarget;
                const bounds = grip.getBoundingClientRect();
                const y = Math.min(
                  bounds.height - 36,
                  Math.max(36, event.clientY - bounds.top),
                );
                grip.style.setProperty("--grip-y", y + "px");
                const pending = drag.current;
                if (!pending || pending.pointer !== event.pointerId) return;
                const next =
                  pending.start + side * 2 * (event.clientX - pending.x);
                pending.next = Math.max(
                  minWidth,
                  Math.min(limit, Math.round(next)),
                );
                column.current?.style.setProperty(
                  "--drag-width",
                  pending.next + "px",
                );
              }}
              onPointerLeave={(event) => {
                if (!drag.current)
                  event.currentTarget.style.removeProperty("--grip-y");
              }}
              onPointerUp={(event) => finish(event.pointerId, true)}
              onPointerCancel={(event) => finish(event.pointerId, false)}
              onLostPointerCapture={(event) => finish(event.pointerId, false)}
              onDoubleClick={() => save(defaultWidth)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && drag.current) {
                  finish(drag.current.pointer, false);
                  return;
                }
                if (event.key === "Home" || event.key === "Enter") {
                  event.preventDefault();
                  save(defaultWidth);
                  return;
                }
                if (!["ArrowLeft", "ArrowRight", "End"].includes(event.key))
                  return;
                event.preventDefault();
                const step =
                  (event.shiftKey ? 192 : 48) *
                  side *
                  (event.key === "ArrowLeft" ? -1 : 1);
                save(
                  event.key === "End"
                    ? limit
                    : Math.max(minWidth, Math.min(limit, width + step)),
                );
              }}
            />
          </div>
        ))}
      </div>
    </div>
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
