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
        if (!shape.style.fill) shape.style.fill = fill;
        if (!shape.style.stroke) shape.style.stroke = line;
      });
    node.querySelectorAll<SVGElement>("text, tspan").forEach((label) => {
      if (!label.style.fill) label.style.fill = ink;
    });
  });

  const actors = new Map<string, number>();
  root.querySelectorAll<SVGRectElement>("rect.actor").forEach((actor) => {
    const key = actor.getAttribute("x") ?? "";
    if (!actors.has(key)) actors.set(key, actors.size);
    const [fill, line] = colors[actors.get(key)! % colors.length];
    actor.style.fill = fill;
    actor.style.stroke = line;
  });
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
          theme: "base",
          themeVariables: {
            darkMode: dark,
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
            signalColor: dark ? "#a7bded" : "#415f93",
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
        const { svg } = await mermaid.render("postDiagram" + ++diagramId, text);
        if (cancelled) return;
        const root = new DOMParser().parseFromString(
          svg,
          "image/svg+xml",
        ).documentElement;
        if (root.localName !== "svg") throw new Error("Invalid diagram");
        colorDiagram(root, colors);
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
    <div className="md-fence md-diagram" ref={container}>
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
              width: diagram.width,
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
