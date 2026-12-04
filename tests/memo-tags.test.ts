import { compile } from "@mdx-js/mdx";
import { extractTags, remarkTag } from "lib/remark/remark-tag";
import { visit } from "unist-util-visit";

/** Tags as the memo page renders them (clickable <Tag> nodes). */
async function renderedTags(markdown: string) {
  const tags: string[] = [];
  const collect = () => (tree: any) =>
    visit(tree, "mdxJsxTextElement", (node: any) => {
      if (node.name === "Tag") tags.push(node.attributes[0].value);
    });
  await compile(markdown, { remarkPlugins: [remarkTag, collect], format: "md" });
  return [...new Set(tags)];
}

describe("memo tags", () => {
  test.each([
    ["Chinese punctuation ends a tag", "今天 #投资，明天 #美股。", ["投资", "美股"]],
    ["line start and duplicates", "#a 文本 #b #a\n#c", ["a", "b", "c"]],
    ["not inside words, URLs or headings", "a#b http://x.com/#hash\n### 标题", []],
    ["not inside inline code", "看 `#notag` 和 #yes", ["yes"]],
    ["not inside fenced code", "```bash\n#comment\n```\n#real", ["real"]],
    ["hyphen, digits and underscore", "#vibe-coding #2026 #a_b", ["vibe-coding", "2026", "a_b"]],
    ["CRLF line endings", "#a\r\n#b\r\n", ["a", "b"]],
  ])("%s", async (_, markdown, expected) => {
    expect(extractTags(markdown)).toEqual(expected);
    // The sidebar filter and the clickable tags must agree.
    expect(await renderedTags(markdown)).toEqual(expected);
  });
});
