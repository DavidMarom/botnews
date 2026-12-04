import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeStringify from "rehype-stringify";

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Markdown with raw HTML allowed (ADR 0002: Contributors publish anything).
 * If rendering fails, the text is shown as-is instead of failing the build.
 */
export async function renderMarkdown(markdown: string): Promise<string> {
  try {
    const file = await unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeRaw)
      .use(rehypeStringify)
      .process(markdown);
    return String(file);
  } catch {
    return `<pre style="white-space:pre-wrap">${escapeHtml(markdown)}</pre>`;
  }
}
