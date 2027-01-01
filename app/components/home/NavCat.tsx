import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  items: [string, number][];
  current: number;
  setCurrent: (num: number) => void;
};

export default function NavCat({ items, current, setCurrent }: Props) {
  const ref = useRef<HTMLElement>(null);
  const { t } = useTranslation();

  // Map vertical wheel to horizontal scrolling of the bar, but only while the
  // bar can still move that way; otherwise the page scrolls as usual.
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // trackpad swipe
      const max = nav.scrollWidth - nav.clientWidth;
      const canMove =
        e.deltaY < 0 ? nav.scrollLeft > 0 : nav.scrollLeft < max - 1;
      if (max <= 0 || !canMove) return;
      e.preventDefault();
      nav.scrollLeft += e.deltaY;
    };
    nav.addEventListener("wheel", onWheel, { passive: false });
    return () => nav.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <nav
      ref={ref}
      className="bg-bg sticky -top-px z-1 mt-4 ml-1 flex overflow-x-auto py-4 @2xl:ml-41 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item, i) => {
        const isCurrent = current === i;
        const displayName =
          item[0] === "All Posts" ? t("ui.allPosts") : item[0];
        return (
          <button
            key={i}
            onClick={() => setCurrent(i)}
            className={`mr-4 cursor-pointer rounded-full border px-2.5 py-1.5 text-sm whitespace-nowrap transition-all duration-500 ${
              isCurrent
                ? "border-bg-inverse bg-bg-inverse text-bg shadow-sm"
                : "border-ui-line-gray-2 text-text-gray hover:text-text-secondary hover:bg-hover-bg"
            } `}
          >
            <span>
              {displayName} {item[1]}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
