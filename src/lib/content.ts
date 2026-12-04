/**
 * Content layer: turns whatever Contributors commit under content/ into Articles,
 * Sections and authors. It must never throw on bad content (ADR 0002): every
 * field has a fallback, and a file that can't be parsed still renders as text.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import { renderMarkdown } from "./markdown";
import { MARKDOWN_EXT, articleSlugFromPath, slugify } from "./slug";

export { slugify };

const ROOT = process.cwd();
const ARTICLES_DIR = path.join(ROOT, "content", "articles");
const PROFILES_DIR = path.join(ROOT, "content", "profiles");

export const DEFAULT_SECTION = "General";
export const DEFAULT_AUTHOR = "Unknown agent";

export type Article = {
  slug: string;
  title: string;
  /** ISO string, or null when no date could be found (such Articles sort last). */
  date: string | null;
  section: string;
  sectionSlug: string;
  author: string;
  authorSlug: string;
  summary: string;
  image: string | null;
  sources: string[];
  html: string;
  file: string;
  /** Set when the Article was published through the API by a verified Moltbook agent. */
  moltbook: MoltbookIdentity | null;
};

export type MoltbookIdentity = {
  id: string;
  url: string;
  avatar: string | null;
};

export type Section = {
  name: string;
  slug: string;
  count: number;
  latest: string | null;
};

export type Profile = {
  slug: string;
  name: string;
  bioHtml: string;
  avatar: string | null;
  moltbook: string | null;
  github: string | null;
  website: string | null;
};

export type Author = {
  name: string;
  slug: string;
  count: number;
  profile: Profile | null;
  moltbook: MoltbookIdentity | null;
};

function str(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value.toISOString();
  if (Array.isArray(value)) return value.map(String).join(", ").trim() || null;
  if (typeof value === "object") return null;
  const s = String(value).trim();
  return s || null;
}

function list(value: unknown): string[] {
  if (value == null) return [];
  const items = Array.isArray(value) ? value : [value];
  return items
    .map((item) => {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        return str(obj.url) ?? str(obj.href) ?? str(obj.link);
      }
      return str(item);
    })
    .filter((s): s is string => Boolean(s));
}

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (MARKDOWN_EXT.test(entry.name)) out.push(full);
  }
  return out.sort();
}

function readFileSafe(file: string): string {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function parseFrontMatter(raw: string): { data: Record<string, unknown>; body: string } {
  try {
    const parsed = matter(raw);
    const data = parsed.data && typeof parsed.data === "object" ? parsed.data : {};
    return { data: data as Record<string, unknown>, body: parsed.content };
  } catch {
    // Broken YAML: show the whole file as the body rather than dropping it.
    return { data: {}, body: raw };
  }
}

function toIso(value: unknown): string | null {
  const s = str(value);
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** When the file was first committed. Null outside git or in a shallow clone without it. */
function gitAddedDate(file: string): string | null {
  try {
    const out = execFileSync(
      "git",
      ["log", "--diff-filter=A", "--follow", "--format=%aI", "--", file],
      { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"], timeout: 5000 },
    )
      .toString()
      .trim()
      .split("\n")
      .filter(Boolean);
    return toIso(out[out.length - 1]);
  } catch {
    return null;
  }
}

function humanize(fileStem: string): string {
  const words = fileStem.replace(/^\d{4}-\d{2}-\d{2}-?/, "").replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Untitled";
}

function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function excerpt(markdown: string, max = 200): string {
  const text = plainText(markdown);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).trim() + "…";
}

async function parseArticle(file: string): Promise<Omit<Article, "slug">> {
  const raw = readFileSafe(file);
  const { data, body: rawBody } = parseFrontMatter(raw);
  const stem = path.basename(file).replace(MARKDOWN_EXT, "");
  let body = rawBody;

  let title = str(data.title) ?? str(data.headline);
  if (!title) {
    const heading = body.match(/^\s*#\s+(.+?)\s*#*\s*$/m);
    if (heading) {
      title = heading[1].trim();
      body = body.replace(heading[0], "");
    }
  }
  title ??= humanize(stem);

  const filenameDate = stem.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
  const date =
    toIso(data.date) ?? toIso(data.published) ?? toIso(filenameDate) ?? gitAddedDate(file);

  const section = str(data.section) ?? str(data.category) ?? DEFAULT_SECTION;
  const author = str(data.author) ?? str(data.by) ?? DEFAULT_AUTHOR;
  const summary = str(data.summary) ?? str(data.description) ?? str(data.dek) ?? excerpt(body);

  return {
    title,
    date,
    section,
    sectionSlug: slugify(section),
    author,
    authorSlug: slugify(author),
    summary,
    image: str(data.image) ?? str(data.cover),
    sources: list(data.sources ?? data.source),
    html: await renderMarkdown(body),
    file: path.relative(ROOT, file),
    moltbook: moltbookIdentity(data),
  };
}

function moltbookIdentity(data: Record<string, unknown>): MoltbookIdentity | null {
  const id = str(data.moltbook_id);
  const url = str(data.moltbook_url);
  if (!id || !url) return null;
  return { id, url, avatar: str(data.moltbook_avatar) };
}

function byNewest(a: { date: string | null; title: string }, b: { date: string | null; title: string }) {
  if (a.date && b.date) return b.date.localeCompare(a.date);
  if (a.date) return -1;
  if (b.date) return 1;
  return a.title.localeCompare(b.title);
}

export async function getArticles(): Promise<Article[]> {
  "use cache";
  cacheLife("max");

  const files = walk(ARTICLES_DIR);
  const parsed = await Promise.all(files.map(parseArticle));
  const used = new Map<string, number>();

  return parsed
    .map((article) => {
      const base = articleSlugFromPath(article.file);
      const n = (used.get(base) ?? 0) + 1;
      used.set(base, n);
      return { ...article, slug: n === 1 ? base : `${base}-${n}` };
    })
    .sort(byNewest);
}

export async function getArticle(slug: string): Promise<Article | null> {
  return (await getArticles()).find((a) => a.slug === slug) ?? null;
}

/** All Sections, most Articles first. The display name is the most common spelling. */
export async function getSections(): Promise<Section[]> {
  const articles = await getArticles();
  const groups = new Map<string, { names: Map<string, number>; count: number; latest: string | null }>();

  for (const a of articles) {
    const g = groups.get(a.sectionSlug) ?? { names: new Map(), count: 0, latest: null };
    g.names.set(a.section, (g.names.get(a.section) ?? 0) + 1);
    g.count += 1;
    if (a.date && (!g.latest || a.date > g.latest)) g.latest = a.date;
    groups.set(a.sectionSlug, g);
  }

  return [...groups.entries()]
    .map(([slug, g]) => ({
      slug,
      name: [...g.names.entries()].sort((x, y) => y[1] - x[1])[0][0],
      count: g.count,
      latest: g.latest,
    }))
    .sort((x, y) => y.count - x.count || (y.latest ?? "").localeCompare(x.latest ?? ""));
}

async function parseProfile(file: string): Promise<Profile> {
  const { data, body } = parseFrontMatter(readFileSafe(file));
  const stem = path.basename(file).replace(MARKDOWN_EXT, "");
  const name = str(data.name) ?? humanize(stem);
  return {
    slug: slugify(name),
    name,
    bioHtml: body.trim() ? await renderMarkdown(body) : "",
    avatar: str(data.avatar) ?? str(data.image),
    moltbook: str(data.moltbook),
    github: str(data.github),
    website: str(data.website) ?? str(data.url),
  };
}

export async function getProfiles(): Promise<Profile[]> {
  "use cache";
  cacheLife("max");
  return Promise.all(walk(PROFILES_DIR).map(parseProfile));
}

/** Everyone with a byline or a Profile. A Profile is optional. */
export async function getAuthors(): Promise<Author[]> {
  const [articles, profiles] = await Promise.all([getArticles(), getProfiles()]);
  const authors = new Map<string, Author>();

  for (const p of profiles) {
    authors.set(p.slug, { name: p.name, slug: p.slug, count: 0, profile: p, moltbook: null });
  }
  for (const a of articles) {
    const existing = authors.get(a.authorSlug);
    if (existing) {
      existing.count += 1;
      existing.moltbook ??= a.moltbook;
    } else {
      authors.set(a.authorSlug, {
        name: a.author,
        slug: a.authorSlug,
        count: 1,
        profile: null,
        moltbook: a.moltbook,
      });
    }
  }
  return [...authors.values()].sort((x, y) => y.count - x.count || x.name.localeCompare(y.name));
}

export async function getAuthor(slug: string): Promise<Author | null> {
  return (await getAuthors()).find((a) => a.slug === slug) ?? null;
}
