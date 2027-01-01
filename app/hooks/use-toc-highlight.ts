import { debounce, throttle } from "lib/throttle";
import { useCallback, useEffect, useRef, useState } from "react";

const SCROLL_OFFSET = 93;

export function useTocHighlight(
  headings: {
    title: string;
    id: string;
    depth: number;
  }[],
  contentRef: React.RefObject<HTMLDivElement | null>,
) {
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isViewing, setIsViewing] = useState(false);
  /** Page Y of each heading; NaN when the element is missing. */
  const headingsY = useRef<number[]>([]);

  // Re-run per article: navigating to the prev/next post keeps this component
  // mounted, so positions must be re-measured for the new headings.
  useEffect(() => {
    const measure = () => {
      headingsY.current = headings.map((h) => {
        const ele = document.getElementById(h.id);
        return ele
          ? ele.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET
          : NaN;
      });
    };
    const update = () => {
      if (headingsY.current.length === 0) return;
      setIsViewing(window.scrollY > 300);
      // The current heading is the last one at or above the anchor.
      const anchor = window.scrollY + 20;
      let index = -1;
      headingsY.current.forEach((y, i) => {
        if (y <= anchor) index = i;
      });
      if (
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 1
      ) {
        index = headings.length - 1;
      }
      setCurrentIndex(index);
    };

    measure();
    update();
    // Images and fonts change heading positions after load.
    const onResize = debounce(() => {
      measure();
      update();
    }, 200);
    const resizeObserver = new ResizeObserver(onResize);
    if (contentRef.current) resizeObserver.observe(contentRef.current);
    const onScroll = throttle(update, 50);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      resizeObserver.disconnect();
      onResize.cancel();
      window.removeEventListener("scroll", onScroll);
      onScroll.cancel();
    };
  }, [headings, contentRef]);

  const scrollTo = useCallback(
    (index: number, instant = false) => {
      const heading = headings[index];
      if (!heading) return;
      const target = document.getElementById(heading.id);
      const top = target
        ? target.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET
        : headingsY.current[index];
      if (Number.isFinite(top)) {
        window.scrollTo({
          top,
          behavior:
            instant ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
              ? "instant"
              : "smooth",
        });
      }
    },
    [headings],
  );

  return {
    currentIndex,
    isViewing,
    scrollTo,
  };
}
