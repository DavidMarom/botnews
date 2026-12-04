export const MARKDOWN_EXT = /\.(md|markdown|mdx|txt)$/i;
const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}-?/;

export function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "untitled";
}

/** "content/articles/2026-12-04-short-slug.md" is served at /article/short-slug. */
export function articleSlugFromPath(filePath: string): string {
  const stem = (filePath.split("/").pop() ?? filePath).replace(MARKDOWN_EXT, "");
  return slugify(stem.replace(DATE_PREFIX, "") || stem);
}
