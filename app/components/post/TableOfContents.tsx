import { useEffect, useRef, useState, type PointerEvent } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

type Props = {
  flatItems: {
    title: string;
    id: string;
    depth: number;
  }[];
  currentIndex: number;
  isMobileOpen: boolean;
  onClose: () => void;
  onScrollTo: (index: number, instant?: boolean) => void;
};

export function TableOfContents({
  flatItems,
  currentIndex,
  isMobileOpen,
  onClose,
  onScrollTo,
}: Props) {
  const { t } = useTranslation();

  return (
    <>
      {flatItems.length > 0 && (
        <HeadingRail
          flatItems={flatItems}
          currentIndex={currentIndex}
          onScrollTo={onScrollTo}
        />
      )}
      <aside
        aria-hidden={!isMobileOpen}
        inert={!isMobileOpen}
        className={`border-ui-line-gray-3 bg-bg shadow-float-menu fixed right-2 bottom-34 z-10 max-h-[calc(100dvh-13rem)] w-75 overflow-auto rounded-lg border transition-all duration-300 max-sm:right-[2%] max-sm:bottom-0 max-sm:w-[96%] lg:hidden ${isMobileOpen ? "opacity-100" : "pointer-events-none opacity-0 max-sm:translate-y-full sm:translate-x-full"}`}
      >
        {/* Header */}
        <div className="max-lg:bg-bg sticky top-0 z-9 mb-2 pt-4 pr-4 pb-2 pl-8 text-xl font-bold max-lg:pr-4 max-lg:pl-8">
          {t("ui.toc")}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className={`text-text-gray-2 hover:text-accent float-right hidden cursor-pointer text-[1rem] max-lg:block ${!isMobileOpen && "invisible"} `}
          >
            <X size="1.5em" />
          </button>
        </div>

        {/* Content */}
        <nav className="pr-4 pb-4 pl-8 max-lg:px-6 max-lg:pr-4 max-lg:pl-8">
          {flatItems.length > 0 ? (
            <div className="relative">
              {flatItems.map((item, i) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onScrollTo(i);
                    onClose();
                  }}
                  style={{ paddingLeft: `${item.depth - 1}em` }}
                  className={`toc-link ${currentIndex === i ? "active" : ""}`}
                >
                  <span className="transition-shadow duration-500">
                    {item.title}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <span className="text-sm opacity-60">这是一篇没有目录的文章。</span>
          )}
        </nav>
      </aside>
    </>
  );
}

function HeadingRail({
  flatItems,
  currentIndex,
  onScrollTo,
}: Pick<Props, "flatItems" | "currentIndex" | "onScrollTo">) {
  const rail = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const cursor = useRef<number | null>(null);
  const last = flatItems.length - 1;
  const active = Math.max(0, currentIndex);
  const selected = preview ?? active;

  function reveal(index: number, navigate = false) {
    const next = Math.max(0, Math.min(last, index));
    cursor.current = next;
    setPreview(next);
    if (navigate) onScrollTo(next, true);
  }

  function dismiss() {
    cursor.current = null;
    setPreview(null);
  }

  function point(event: PointerEvent<HTMLDivElement>, jump: boolean) {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(
      ((event.clientY - top) / height) * flatItems.length,
    );
    if (
      Math.max(0, Math.min(last, index)) !== cursor.current ||
      event.type === "pointerdown"
    )
      reveal(index, jump);
  }

  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    let delta = 0;
    let previous = 0;
    function step(event: WheelEvent) {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      if (event.timeStamp - previous > 180 || delta * event.deltaY < 0)
        delta = 0;
      previous = event.timeStamp;
      delta += event.deltaY * (event.deltaMode === 0 ? 1 : 32);
      if (Math.abs(delta) < 32) return;
      const next = Math.max(
        0,
        Math.min(last, (cursor.current ?? active) + Math.sign(delta)),
      );
      delta = 0;
      if (next === cursor.current) return;
      cursor.current = next;
      setPreview(next);
      onScrollTo(next, true);
    }
    el.addEventListener("wheel", step, { passive: false });
    return () => el.removeEventListener("wheel", step);
  }, [active, last, onScrollTo]);

  return (
    <div
      className="heading-rail"
      ref={rail}
      onPointerLeave={(e) => {
        if (!e.currentTarget.firstElementChild?.hasPointerCapture(e.pointerId))
          dismiss();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) dismiss();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          dismiss();
          return;
        }
        if (e.target instanceof HTMLAnchorElement && e.key === "Enter") return;
        const moves: Record<string, number> = {
          ArrowDown: selected + 1,
          ArrowUp: selected - 1,
          Home: 0,
          End: last,
          Enter: selected,
          " ": selected,
        };
        if (!Object.hasOwn(moves, e.key)) return;
        e.preventDefault();
        reveal(moves[e.key], true);
      }}
    >
      <div
        className="heading-ticks"
        tabIndex={0}
        role="slider"
        aria-label="文章目录"
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={flatItems.length}
        aria-valuenow={selected + 1}
        aria-valuetext={flatItems[selected]?.title}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) reveal(active);
        }}
        onPointerEnter={(e) => point(e, false)}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e, true);
        }}
        onPointerMove={(e) =>
          point(e, e.currentTarget.hasPointerCapture(e.pointerId))
        }
        onPointerCancel={dismiss}
        onLostPointerCapture={(e) => {
          if (e.pointerType === "touch" || !rail.current?.matches(":hover"))
            dismiss();
        }}
      >
        {flatItems.map((item, i) => (
          <span
            key={item.id}
            data-current={i === active}
            data-near={preview === null ? undefined : Math.abs(i - preview)}
          />
        ))}
      </div>
      {preview !== null && (
        <nav
          className="heading-preview"
          aria-label="附近的标题"
          style={{
            top: `clamp(12px, ${((preview + 0.5) / flatItems.length) * 100}%, max(12px, 100% - 12px))`,
          }}
        >
          {flatItems
            .slice(Math.max(0, preview - 2), preview + 3)
            .map((item, offset) => {
              const i = Math.max(0, preview - 2) + offset;
              return (
                <a
                  href={"#" + item.id}
                  key={item.id}
                  title={item.title}
                  data-selected={i === preview}
                  aria-current={i === currentIndex ? "location" : undefined}
                  style={{ paddingInlineStart: 10 + (item.depth - 1) * 12 }}
                  onClick={(e) => {
                    e.preventDefault();
                    onScrollTo(i);
                    dismiss();
                  }}
                >
                  {item.title}
                </a>
              );
            })}
        </nav>
      )}
    </div>
  );
}
