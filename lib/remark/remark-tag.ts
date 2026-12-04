import { findAndReplace } from "mdast-util-find-and-replace";

/** `#标签` at line start or after whitespace: Unicode letters, digits, `_`, `-`. */
export const TAG_PATTERN = /(?<=^|\s)#([\p{L}\p{N}_-]+)/gu;

// 将 #标签 替换为 <Tag text={"标签"} /> ，以解决与react hook的交互问题和事件绑定问题
export function remarkTag() {
  return (tree: Parameters<typeof findAndReplace>[0]) => {
    findAndReplace(tree, [
      [
        TAG_PATTERN,
        (match, tag) => ({
          type: "mdxJsxTextElement",
          name: "Tag",
          attributes: [{ type: "mdxJsxAttribute", name: "text", value: tag }],
          children: [{ type: "text", value: match }],
        }),
      ],
    ]);
  };
}

/**
 * Tags exactly as remarkTag renders them (code is skipped, like in the mdast
 * text nodes remarkTag sees). Unique, in order of appearance.
 */
export function extractTags(markdown: string): string[] {
  const text = markdown
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, "") // fenced code
    .replace(/`[^`\n]*`/g, ""); // inline code
  return [...new Set(Array.from(text.matchAll(TAG_PATTERN), (m) => m[1]))];
}
