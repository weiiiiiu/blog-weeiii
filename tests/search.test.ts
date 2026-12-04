import { createNaive, type Match } from "lib/search";
import { parseSearchQuery } from "~/hooks/use-search";

type Doc = {
  id: string;
  title: string;
  content: string;
  tags: string[];
  keywords: string[];
  [key: string]: unknown;
};

const data: Doc[] = [
  { id: "a", title: "React 入门", content: "Learn react hooks. 价格行为学", tags: ["前端"], keywords: [] },
  { id: "b", title: "C++ 笔记", content: "模板 (template) 与 c++ 20 特性", tags: ["c++"], keywords: ["编译器"] },
  { id: "c", title: "Reactive", content: "reactive streams", tags: [], keywords: [] },
];
const fields: Array<keyof Doc> = ["title", "tags", "keywords", "content"];
const engine = createNaive({
  data,
  field: fields,
  buildResult: (obj: Doc, matches: Match[]) => ({ id: obj.id, matches }),
});
const ids = (patterns: string[], f?: Array<keyof Doc>) =>
  engine.search(patterns, f && { fields: f }).map((r) => r.id);

describe("search engine", () => {
  test("Latin words match on word boundaries, case-insensitively", () => {
    expect(ids(["react"])).toEqual(["a"]);
    expect(ids(["REACTIVE"])).toEqual(["c"]);
  });

  test("CJK and symbols are substring matches and never throw", () => {
    expect(ids(["行为"])).toEqual(["a"]);
    expect(ids(["c++"])).toEqual(["b"]);
    expect(ids(["("])).toEqual(["b"]);
    expect(() => ids(["[", "?", "\\"])).not.toThrow();
  });

  test("string[] fields such as keywords are searchable", () => {
    expect(ids(["编译器"])).toEqual(["b"]);
  });

  test("tags match whole tags; field restriction applies", () => {
    expect(ids(["前端"], ["tags"])).toEqual(["a"]);
    expect(ids(["前"], ["tags"])).toEqual([]);
  });

  test("ordered AND: a field stops at its first missing word", () => {
    // title "Reactive" misses "streams" at once; content has both.
    expect(engine.search(["streams", "reactive"])[0].matches).toHaveLength(2);
    expect(ids(["hooks", "react"], ["content"])).toEqual(["a"]);
    expect(ids(["  ", ""])).toEqual([]);
  });

  test("more matched words rank first, ties keep data order", () => {
    const e = createNaive({
      data: [
        { id: "one", content: "react only" },
        { id: "two", content: "react hooks" },
        { id: "one-b", content: "react too" },
      ],
      field: ["content"],
      buildResult: (o, matches) => ({ id: o.id, matches }),
    });
    expect(e.search(["react", "hooks"]).map((r) => r.id)).toEqual(["two", "one", "one-b"]);
  });
});

describe("parseSearchQuery", () => {
  test("field prefix only for known fields", () => {
    expect(parseSearchQuery<Doc>("tags:react,vue", fields)).toEqual({
      patterns: ["react", "vue"],
      config: { fields: ["tags"] },
    });
    expect(parseSearchQuery<Doc>("10:30", fields)).toEqual({ patterns: ["10:30"] });
    expect(parseSearchQuery<Doc>("http://a", fields)).toEqual({ patterns: ["http://a"] });
  });

  test("splits on Chinese and English separators", () => {
    expect(parseSearchQuery<Doc>(" 价格，行为。 react ").patterns).toEqual(["价格", "行为", "react"]);
  });
});
