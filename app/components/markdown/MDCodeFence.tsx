import { Check, Copy } from "lucide-react";
import {
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import useAppState from "~/hooks/use-appstate";

type PreProps = ComponentPropsWithoutRef<"pre">;

export function MDCodeFence({ children, ...props }: PreProps) {
  const pre = useRef<HTMLPreElement>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const code = isValidElement<ComponentPropsWithoutRef<"code">>(children)
    ? children.props
    : undefined;
  const language = code?.className?.match(/(?:^|\s)language-(\S+)/)?.[1] ?? "";
  const isDiagram = language.toLowerCase() === "mermaid";

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = window.setTimeout(() => setCopyState("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(pre.current?.textContent ?? "");
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  const copy = (
    <button type="button" onClick={handleCopy} aria-live="polite">
      {copyState === "copied" ? <Check size={14} /> : <Copy size={14} />}
      {copyState === "copied"
        ? "已复制"
        : copyState === "failed"
          ? "复制失败"
          : "复制"}
    </button>
  );
  const source = (
    <pre {...props} ref={pre}>
      {children}
    </pre>
  );

  if (isDiagram) {
    const key = typeof code?.children === "string" ? code.children : undefined;
    return (
      <MermaidBlock key={key} copy={copy}>
        {source}
      </MermaidBlock>
    );
  }

  return (
    <div className="md-fence">
      <div className="md-toolbar">
        <span>{language || "text"}</span>
        {copy}
      </div>
      {source}
    </div>
  );
}

const diagramColors = {
  light: [
    ["#e2f2ff", "#80afee", "#224d85"],
    ["#f1ecff", "#b09fe9", "#513f80"],
    ["#dbf7f4", "#62bfb7", "#005c56"],
    ["#ffe9df", "#e59677", "#7b3618"],
    ["#e1f7e6", "#7bbf8d", "#145c30"],
    ["#fdeed6", "#d1a456", "#6c4400"],
  ],
  dark: [
    ["#1e3048", "#4b73a8", "#bcd8ff"],
    ["#302a46", "#7566a4", "#d7cffc"],
    ["#103633", "#2b817a", "#afe2dc"],
    ["#44261a", "#a05e44", "#fbc9b6"],
    ["#1b3623", "#458157", "#bae2c3"],
    ["#3d2c0c", "#906a21", "#edd2a6"],
  ],
};

function colorDiagram(root: Element, colors: string[][]) {
  root.querySelectorAll("g.node").forEach((node, i) => {
    const [fill, line, ink] = colors[i % colors.length];
    node
      .querySelectorAll<SVGElement>(
        ":scope > .label-container, :scope > rect, :scope > polygon, :scope > circle, :scope > path",
      )
      .forEach((shape) => {
        if (
          shape.localName === "rect" &&
          Number(shape.getAttribute("rx")) < 8
        ) {
          shape.setAttribute("rx", "8");
          shape.setAttribute("ry", "8");
        }
        if (!shape.style.fill) shape.style.fill = fill;
        if (!shape.style.stroke) shape.style.stroke = line;
      });
    node.querySelectorAll<SVGElement>("text, tspan").forEach((label) => {
      if (!label.style.fill) label.style.fill = ink;
      label.style.fontWeight = "600";
    });
  });

  const actors = new Map<string, number>();
  root.querySelectorAll<SVGRectElement>("rect.actor").forEach((actor) => {
    const key = actor.getAttribute("x") ?? "";
    if (!actors.has(key)) actors.set(key, actors.size);
    const [fill, line] = colors[actors.get(key)! % colors.length];
    actor.setAttribute("rx", "8");
    actor.setAttribute("ry", "8");
    actor.style.fill = fill;
    actor.style.stroke = line;
  });
  root
    .querySelectorAll<SVGRectElement>("rect.note, .cluster rect")
    .forEach((rect) => {
      rect.setAttribute("rx", "7");
      rect.setAttribute("ry", "7");
    });
  root.querySelectorAll<SVGLineElement>(".actor-line").forEach((line) => {
    line.style.strokeDasharray = "2.5 4";
    line.style.strokeWidth = "1";
  });
}

type SequenceData = {
  getActors(): Map<
    string,
    { description: string; type: string; box?: unknown }
  >;
  getMessages(): Array<{
    from: string;
    to: string;
    type: number;
    message: string;
    placement?: number;
  }>;
};

function compactSequence(db: SequenceData, colors: string[][], dark: boolean) {
  const actors = [...db.getActors()];
  const rows = db.getMessages();
  if (
    !actors.length ||
    actors.some(
      ([, a]) =>
        a.box || a.type !== "participant" || /[<>]/.test(a.description),
    )
  )
    return;
  const index = new Map(actors.map(([key], i) => [key, i]));
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return;
  const font = "system-ui, sans-serif";
  const edge = dark ? "#a2aabe" : "#8a919e";
  const ink = dark ? "#e2e4ec" : "#383838";
  const widths = actors.map(([, a]) => {
    ctx.font = "600 12.5px " + font;
    return Math.max(72, Math.ceil(ctx.measureText(a.description).width) + 24);
  });
  ctx.font = "12px " + font;
  const gaps = widths.slice(1).map((w, i) => (w + widths[i]) / 2 + 24);
  const events = [];
  let depth = 0;
  let maxDepth = 0;
  for (const row of rows) {
    if (![0, 1, 2, 12, 13, 14, 15, 16].includes(row.type)) return;
    if (row.type === 2 && Number(row.placement) !== 2) return;
    if (row.type === 12 || row.type === 15)
      maxDepth = Math.max(maxDepth, ++depth);
    if (row.type === 14 || row.type === 16) depth--;
    const a = index.get(row.from) ?? -1;
    const b = index.get(row.to) ?? -1;
    if (row.type < 3 && (a < 0 || b < 0)) return;
    const text = row.message ?? "";
    if (typeof text !== "string" || /[<>]|&\w+;/.test(text)) return;
    const size = Math.ceil(ctx.measureText(text).width);
    if (size > 300) return;
    if (a >= 0 && b >= 0) {
      if (a === b && a < gaps.length) gaps[a] = Math.max(gaps[a], size + 46);
      if (a !== b) {
        const start = Math.min(a, b);
        const count = Math.abs(b - a);
        const minGap = (size + 26) / count;
        for (let i = start; i < start + count; i++)
          gaps[i] = Math.max(gaps[i], minGap);
      }
    }
    events.push({ a, b, size, text, type: row.type });
  }
  const centers = [0];
  for (const gap of gaps) centers.push(centers[centers.length - 1] + gap);
  let left = -widths[0] / 2;
  let right = centers[centers.length - 1] + widths[widths.length - 1] / 2;
  for (const { a, b, type, size } of events) {
    if (type === 2) {
      const mid = (centers[a] + centers[b]) / 2;
      left = Math.min(left, mid - size / 2 - 12);
      right = Math.max(right, mid + size / 2 + 12);
    } else if (a === b && a >= 0)
      right = Math.max(right, centers[a] + size + 36);
    else if (type >= 12) right = Math.max(right, left + size + 82);
  }

  const gutter = maxDepth * 8;
  const ns = "http://www.w3.org/2000/svg";
  const root = document.createElementNS(ns, "svg");
  root.setAttribute("font-family", font);
  root.setAttribute("font-size", "12");
  const add = (
    name: string,
    attrs: Record<string, string | number>,
    label?: string,
  ) => {
    const el = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs))
      el.setAttribute(key, String(value));
    if (label !== undefined) el.textContent = label;
    root.append(el);
    return el;
  };
  const frames: Array<{ box: Element; start: number }> = [];
  let y = 40;
  for (const { a, b, type, text, size } of events) {
    const x = centers[a],
      end = centers[b];
    if (type === 12 || type === 15) {
      const start = y;
      const inset = (maxDepth - frames.length) * 8;
      const box = add("rect", {
        x: left - inset,
        y,
        width: right - left + 2 * inset,
        rx: 10,
        fill: "none",
        stroke: edge,
        "stroke-opacity": 0.42,
      });
      frames.push({ box, start });
      add(
        "text",
        { x: left + 4, y: y + 17, fill: colors[1][2], "font-weight": 600 },
        (type === 12 ? "alt  " : "opt  ") + text,
      );
      y += 27;
    } else if (type === 13) {
      add("path", {
        d: `M${left} ${y}H${right}`,
        stroke: edge,
        "stroke-dasharray": "3 4",
      });
      add(
        "text",
        { x: left + 4, y: y + 16, fill: colors[1][2] },
        "else  " + text,
      );
      y += 24;
    } else if (type === 14 || type === 16) {
      const frame = frames.pop();
      if (!frame) return;
      frame.box.setAttribute("height", String(y - frame.start + 4));
      y += 12;
    } else if (type === 2) {
      const w = Math.max(size + 22, Math.abs(end - x) + 40);
      const mid = (x + end) / 2;
      add("rect", {
        x: mid - w / 2,
        y,
        width: w,
        height: 26,
        rx: 7,
        fill: colors[5][0],
      });
      add(
        "text",
        { x: mid, y: y + 17, "text-anchor": "middle", fill: colors[5][2] },
        text,
      );
      y += 34;
    } else {
      const self = a === b;
      const tip = self ? x + 2 : end - Math.sign(end - x) * 2;
      const sign = self ? -1 : Math.sign(end - x);
      const lineY = y + (self ? 12 : 20);
      const tipY = self ? lineY + 18 : lineY;
      const base = tip - sign * 6;
      add(
        "text",
        {
          x: self ? x + 32 : (x + end) / 2,
          y: self ? lineY + 13 : lineY - 6,
          fill: ink,
          "text-anchor": self ? "start" : "middle",
        },
        text,
      );
      const d = self
        ? `M${x} ${lineY}h16q7 0 7 7v4q0 7 -7 7H${base}`
        : `M${x} ${lineY}H${base}`;
      add("path", {
        d,
        stroke: edge,
        fill: "none",
        "stroke-width": 1.25,
        "stroke-dasharray": type === 1 ? "3.5 3.5" : "none",
      });
      add("path", { d: `M${tip} ${tipY}L${base} ${tipY - 3}v6Z`, fill: edge });
      y += self ? 39 : 30;
    }
  }
  if (frames.length) return;
  actors.forEach(([, actor], i) => {
    const x = centers[i];
    const [fill, line, color] = colors[i % colors.length];
    const life = add("line", {
      x1: x,
      x2: x,
      y1: 30,
      y2: y,
      stroke: line,
      "stroke-dasharray": "2.5 4",
      "stroke-linecap": "round",
    });
    root.prepend(life);
    add("rect", {
      x: x - widths[i] / 2,
      y: 0,
      width: widths[i],
      height: 30,
      rx: 8,
      fill,
      stroke: line,
    });
    add(
      "text",
      {
        x,
        y: 19.5,
        "text-anchor": "middle",
        "font-size": 12.5,
        "font-weight": 600,
        fill: color,
      },
      actor.description,
    );
  });
  root.setAttribute(
    "viewBox",
    `${left - 8 - gutter} -4 ${right - left + 16 + 2 * gutter} ${y + 8}`,
  );
  return root;
}

let diagramId = 0;

function MermaidBlock({
  children,
  copy,
}: {
  children: ReactNode;
  copy: ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const theme = useAppState((state) => state.theme);
  const [diagram, setDiagram] = useState<{ url: string; width: number }>();
  const [failed, setFailed] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const text = element.querySelector("pre")?.textContent ?? "";
    const fallbackWidth = element.clientWidth;
    let cancelled = false;

    async function render() {
      try {
        const { default: mermaid } = await import("mermaid");
        if (cancelled) return;
        const dark = theme === "dark";
        const colors = dark ? diagramColors.dark : diagramColors.light;
        const [blue, violet, teal, , , amber] = colors;
        const ink = dark ? "#e0e5ef" : "#323844";
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
          htmlLabels: false,
          sequence: {
            mirrorActors: false,
            actorFontSize: 13,
            actorFontWeight: 600,
            messageFontSize: 12,
            noteFontSize: 12,
            height: 32,
            width: 76,
            actorMargin: 42,
          },
          flowchart: { padding: 12, curve: "rounded" },
          theme: "base",
          themeVariables: {
            darkMode: dark,
            fontSize: "13px",
            background: dark ? "#242424" : "#ffffff",
            primaryColor: blue[0],
            primaryBorderColor: blue[1],
            primaryTextColor: ink,
            secondaryColor: violet[0],
            tertiaryColor: teal[0],
            lineColor: dark ? "#9faabe" : "#78879c",
            textColor: ink,
            actorTextColor: ink,
            actorBkg: blue[0],
            actorBorder: blue[1],
            signalColor: dark ? "#a2aabe" : "#8a919e",
            signalTextColor: ink,
            noteBkgColor: amber[0],
            noteBorderColor: amber[1],
            noteTextColor: amber[2],
            labelBoxBkgColor: violet[0],
            labelBoxBorderColor: violet[1],
            labelTextColor: violet[2],
            loopTextColor: ink,
            clusterBkg: dark ? "#1d292c" : "#f1fbfa",
            clusterBorder: teal[1],
            edgeLabelBackground: dark ? "#242424" : "#ffffff",
          },
          fontFamily: "system-ui, sans-serif",
        });
        let root: Element | undefined;
        if (/^\s*sequenceDiagram\b/.test(text)) {
          try {
            const diagram = await mermaid.mermaidAPI.getDiagramFromText(text);
            root = compactSequence(
              diagram.db as unknown as SequenceData,
              colors,
              dark,
            );
          } catch {
            root = undefined;
          }
        }
        if (cancelled) return;
        if (!root) {
          const { svg } = await mermaid.render(
            "postDiagram" + ++diagramId,
            text,
          );
          if (cancelled) return;
          root = new DOMParser().parseFromString(
            svg,
            "image/svg+xml",
          ).documentElement;
          if (root.localName !== "svg") throw new Error("Invalid diagram");
          colorDiagram(root, colors);
        }
        const width = Number(root.getAttribute("viewBox")?.split(/\s+/)[2]);
        setDiagram({
          url:
            "data:image/svg+xml;charset=utf-8," +
            encodeURIComponent(new XMLSerializer().serializeToString(root)),
          width: width || fallbackWidth,
        });
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void render();
      },
      { rootMargin: "480px" },
    );
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [theme]);

  const ready = diagram && !failed;
  return (
    <div
      className="md-fence md-diagram"
      data-preview={!!ready && !showSource}
      ref={container}
    >
      <div className="md-toolbar">
        <span>{failed ? "Mermaid · 无法绘制，已显示源码" : "Mermaid"}</span>
        {ready && !showSource && (
          <button type="button" onClick={() => setActualSize(!actualSize)}>
            {actualSize ? "适宽" : "原尺寸"}
          </button>
        )}
        {ready && (
          <button type="button" onClick={() => setShowSource(!showSource)}>
            {showSource ? "图表" : "源码"}
          </button>
        )}
        {copy}
      </div>
      {diagram && !failed && !showSource && (
        <div
          className="md-diagram-scroll"
          tabIndex={0}
          aria-label="Mermaid 图表"
        >
          <img
            alt="Mermaid 图表，可切换至源码查看内容"
            src={diagram.url}
            style={{
              width: actualSize
                ? diagram.width
                : Math.min(diagram.width * 1.35, 1440),
              maxWidth: actualSize ? "none" : "100%",
            }}
            onError={() => setFailed(true)}
          />
        </div>
      )}
      <div hidden={!!ready && !showSource}>{children}</div>
    </div>
  );
}
