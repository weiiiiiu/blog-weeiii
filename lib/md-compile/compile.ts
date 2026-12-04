import type { CompileOptions } from "@mdx-js/mdx";

let mdx: Promise<typeof import("@mdx-js/mdx")> | undefined;
const loadMdx = () => (mdx ??= import("@mdx-js/mdx"));

/**
 * Compile Markdown to an MDX function body (evaluated by MDXContent).
 *
 * Text that is fine in Markdown but invalid MDX ("a <b", an unclosed "{") is
 * retried as plain Markdown, so one memo can never ship code that crashes the
 * page. Raw HTML is dropped in that fallback.
 */
export async function toMdxCode(
  src: string,
  options: Partial<CompileOptions> = {},
) {
  const { compile } = await loadMdx();
  const opts = { ...options, outputFormat: "function-body" as const };
  try {
    return { code: String(await compile(src, opts)) };
  } catch (error) {
    console.warn(
      `[compile.ts] invalid MDX, falling back to plain Markdown: ${(error as Error).message}`,
    );
    return { code: String(await compile(src, { ...opts, format: "md" })) };
  }
}
