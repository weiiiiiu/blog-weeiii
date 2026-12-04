import { useEffect, useSyncExternalStore } from "react";
import { PrefetchPageLinks, useLocation } from "react-router";

/**
 * 站内跳转预取：让文章点开即现。
 * 参考 https://liudon.com/posts/hugo-blog-prefetch-practice/ ，按 React Router 改写：
 * 站内跳转只请求目标页的 `.data` 和路由 JS（不请求 HTML），所以用
 * <PrefetchPageLinks> 预取这些资源，而不是 Speculation Rules。
 *
 * 1. 意图预取：鼠标悬停 65ms / 触摸按下 / 键盘聚焦链接时立即预取。
 * 2. 可视区域预取（手机没有悬停）：load + 空闲后才开始，不抢首屏；
 *    链接在屏幕内停留 150ms 才排队，按 DOM 顺序每 300ms 预取 2 条，
 *    轮到前已滚出屏幕的跳过，页面在后台时暂停。
 * 每页最多 24 条，其中可视区域最多 16 条。省流量模式、2G 和不支持
 * <link rel="prefetch"> 的浏览器（iOS Safari）不预取。
 *
 * 注意：Cloudflare Speed Brain 会对带 `Sec-Purpose: prefetch` 的未缓存请求
 * 返回 503，需在 Cloudflare 后台关闭，否则这里的预取全部失效。
 */

const HOVER_MS = 65;
const DWELL_MS = 150;
const BATCH = 2;
const BATCH_INTERVAL_MS = 300;
const VIEWPORT_LIMIT = 16;
const TOTAL_LIMIT = 24;
/** Chrome reuses a prefetched response without revalidation within 5 minutes. */
const REUSE_MS = 5 * 60_000;
const NOT_PAGE = /\.(xml|json|png|jpe?g|webp|gif|svg|ico|pdf|zip)$|^\/rss$/i;

// ---- store: pages currently rendered as <PrefetchPageLinks> -------------
let pages: string[] = [];
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn));
const setPages = (next: string[]) => {
  pages = next;
  listeners.forEach((fn) => fn());
};

const prefetchedAt = new Map<string, number>();
const budget = { total: 0, viewport: 0 };

const trimSlash = (p: string) => (p.length > 1 ? p.replace(/\/$/, "") : p);

/** The in-app page a link points to, or null when it should not be prefetched. */
function pageOf(a: HTMLAnchorElement): string | null {
  if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return null;
  if (a.closest("[data-no-prefetch]")) return null;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || NOT_PAGE.test(url.pathname)) return null;
  const page = trimSlash(url.pathname) + url.search;
  return page === trimSlash(location.pathname) + location.search ? null : page;
}

type Outcome = "sent" | "done" | "limit";
function prefetch(page: string, source: "intent" | "viewport"): Outcome {
  if (Date.now() - (prefetchedAt.get(page) ?? -Infinity) < REUSE_MS) return "done";
  if (budget.total >= TOTAL_LIMIT) return "limit";
  if (source === "viewport" && budget.viewport >= VIEWPORT_LIMIT) return "limit";
  budget.total++;
  if (source === "viewport") budget.viewport++;
  prefetchedAt.set(page, Date.now());
  setPages([...pages, page]);
  return "sent";
}

function canPrefetch() {
  const conn = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (conn?.saveData || conn?.effectiveType?.includes("2g")) return false;
  try {
    return document.createElement("link").relList.supports("prefetch");
  } catch {
    return false;
  }
}

/** Layer 1: hover / touch / focus. */
function listenForIntent() {
  let hoverTimer: number | undefined;
  const linkOf = (e: Event) =>
    (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]") ?? null;
  const now = (e: Event) => {
    const a = linkOf(e);
    const page = a && pageOf(a);
    if (page) prefetch(page, "intent");
  };
  const over = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return; // touch is handled by touchstart
    clearTimeout(hoverTimer);
    hoverTimer = window.setTimeout(() => now(e), HOVER_MS);
  };
  const out = () => clearTimeout(hoverTimer);
  document.addEventListener("pointerover", over, { passive: true });
  document.addEventListener("pointerout", out, { passive: true });
  document.addEventListener("touchstart", now, { passive: true });
  document.addEventListener("focusin", now);
  return () => {
    clearTimeout(hoverTimer);
    document.removeEventListener("pointerover", over);
    document.removeEventListener("pointerout", out);
    document.removeEventListener("touchstart", now);
    document.removeEventListener("focusin", now);
  };
}

/** Layer 2: links that stay on screen, in DOM order, a few at a time. */
function watchViewport() {
  const visible = new Set<Element>();
  const dwell = new Map<Element, number>();
  const queue: HTMLAnchorElement[] = [];
  const byDomOrder = (a: Node, b: Node) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

  const io = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const a = target as HTMLAnchorElement;
        if (!isIntersecting) {
          visible.delete(a);
          clearTimeout(dwell.get(a));
          dwell.delete(a);
          continue;
        }
        visible.add(a);
        if (dwell.has(a)) continue;
        dwell.set(
          a,
          window.setTimeout(() => {
            dwell.delete(a);
            if (visible.has(a) && !queue.includes(a)) queue.push(a);
            queue.sort(byDomOrder);
          }, DWELL_MS),
        );
      }
    },
    { rootMargin: "100px" },
  );
  // The header is on every page; its links are left to hover / touch.
  for (const a of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (!a.closest("header") && pageOf(a)) io.observe(a);
  }

  const tick = window.setInterval(() => {
    if (document.hidden) return;
    let sent = 0;
    while (sent < BATCH && queue.length > 0) {
      const a = queue.shift()!;
      const page = visible.has(a) && a.isConnected ? pageOf(a) : null; // scrolled away: skip
      if (!page) continue;
      const outcome = prefetch(page, "viewport");
      if (outcome === "limit") return stop();
      if (outcome === "sent") sent++;
    }
  }, BATCH_INTERVAL_MS);

  function stop() {
    io.disconnect();
    clearInterval(tick);
    dwell.forEach((t) => clearTimeout(t));
  }
  return stop;
}

/** Run `fn` after the page has loaded and the main thread is idle. */
function afterLoadAndIdle(fn: () => void) {
  let cancelled = false;
  let idleId: number | undefined;
  const idle = () => {
    if (cancelled) return;
    idleId = window.requestIdleCallback
      ? window.requestIdleCallback(fn, { timeout: 2000 })
      : window.setTimeout(fn, 200);
  };
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", idle);
    if (idleId !== undefined) {
      if (window.cancelIdleCallback) window.cancelIdleCallback(idleId);
      else clearTimeout(idleId);
    }
  };
}

export function PrefetchManager() {
  const { pathname, search } = useLocation();
  const list = useSyncExternalStore(subscribe, () => pages, () => pages);

  useEffect(() => {
    if (!canPrefetch()) return;
    budget.total = 0;
    budget.viewport = 0;
    // Chrome reuses a prefetch only once: this page used it, allow a fresh one later.
    prefetchedAt.delete(trimSlash(pathname) + search);
    setPages([]); // links of the previous page; their responses stay in the cache
    const stopIntent = listenForIntent();
    let stopViewport: (() => void) | undefined;
    const cancelIdle = afterLoadAndIdle(() => (stopViewport = watchViewport()));
    return () => {
      stopIntent();
      cancelIdle();
      stopViewport?.();
    };
  }, [pathname, search]);

  return list.map((page) => <PrefetchPageLinks key={page} page={page} />);
}
