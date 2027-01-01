import React, { useEffect, useRef, useState } from "react";
import Footer from "./footer";
import Topbar from "./topbar";

// 简单的辅助函数用于合并类名，实际项目中推荐安装 'clsx' 或 'tailwind-merge'
const cn = (...classes: (string | undefined | false | null)[]) => classes.filter(Boolean).join(' ');

type Props = React.HTMLProps<HTMLDivElement> & {
  hidesearch?: boolean;
  hideFooter?: boolean;
  hidePlaceholder?: boolean;
  topBarClassName?: string;
};

const LayoutContainer: React.FC<Props> = ({
  children,
  hidesearch = false,
  hideFooter = false,
  hidePlaceholder = false,
  topBarClassName,
  className,
  ...otherProps
}) => {
  return (
    <>
      <Topbar hideSearch={hidesearch} placeHolder={!hidePlaceholder} className={topBarClassName} />
      <main className={className} {...otherProps}>
        {children}
      </main>
      {!hideFooter && <Footer />}
    </>
  );
};

export default LayoutContainer;

/**
 * 单栏居中布局
 * 
 * 转换逻辑 (Mobile First):
 * 1. 默认 (<580px): w-full max-w-full (padding 保持)
 * 2. >580px: max-w-[580px]
 * 3. >780px: w-[700px] (取消 max-w限制)
 * 4. >1080px: w-[800px]
 */
export const OneColLayout: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => {
  return (
    <div
      className={cn(
        "mx-auto px-5 pb-12",
        "w-full max-w-full", // Mobile (<580px)
        "min-[580px]:max-w-145", // Tablet
        "min-[780px]:max-w-none min-[780px]:w-175", // Laptop
        "min-[1080px]:w-200", // Desktop
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};

const minWidth = 480;

export function ReadingColumn({
  children,
  widthKey = "blog:reading-width",
  defaultWidth = 800,
  className = "py-15 max-sm:py-12",
}: {
  children: React.ReactNode;
  widthKey?: string;
  defaultWidth?: number;
  className?: string;
}) {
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
  }, [widthKey]);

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
        className={cn("reading-column px-5", className)}
        style={{ "--reading-width": width + "px" } as React.CSSProperties}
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
