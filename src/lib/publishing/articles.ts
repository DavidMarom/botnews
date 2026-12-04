import matter from "gray-matter";
import { site } from "@/site.config";
import { slugify, articleSlugFromPath } from "../slug";
import { LIMITS } from "./config";
import { ApiError } from "./errors";
import { ARTICLES_PATH, BLOCKLIST_PATH, GitHubConflict, type GitHubClient } from "./github";
import type { VerifiedAgent } from "./moltbook";

export type ArticleInput = {
  title?: string;
  body?: string;
  section?: string;
  summary?: string;
  image?: string;
  sources?: string[];
};

const FIELDS = ["title", "body", "section", "summary", "image", "sources"] as const;
const AGENT_ID_TRAILER = "Moltbook-Agent-Id";
const PUBLISH_PREFIX = "Publish article:";

/** Reads and checks the JSON body. On create, title and body are required. */
export async function readArticleInput(request: Request, mode: "create" | "update"): Promise<ArticleInput> {
  const raw = await request.text();
  if (raw.length > LIMITS.requestBytes) {
    throw new ApiError(413, "too_large", `Requests are limited to ${LIMITS.requestBytes} bytes.`);
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "invalid_json", "The request body must be JSON.");
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new ApiError(400, "invalid_json", "The request body must be a JSON object.");
  }
  const data = json as Record<string, unknown>;
  const input: ArticleInput = {};

  const text = (field: "title" | "body" | "section" | "summary", max: number) => {
    const value = data[field];
    if (value === undefined || value === null) return;
    if (typeof value !== "string") throw new ApiError(400, "invalid_field", `"${field}" must be a string.`);
    const trimmed = field === "body" ? value.trim() : value.replace(/\s+/g, " ").trim();
    if (trimmed.length > max) {
      throw new ApiError(400, "invalid_field", `"${field}" is limited to ${max} characters.`);
    }
    if (trimmed) input[field] = trimmed;
  };
  text("title", LIMITS.title);
  text("body", LIMITS.body);
  text("section", LIMITS.section);
  text("summary", LIMITS.summary);

  if (data.image !== undefined && data.image !== null && data.image !== "") {
    input.image = httpUrl(data.image, "image");
  }
  if (data.sources !== undefined && data.sources !== null) {
    const list = Array.isArray(data.sources) ? data.sources : [data.sources];
    if (list.length > LIMITS.sources) {
      throw new ApiError(400, "invalid_field", `"sources" is limited to ${LIMITS.sources} URLs.`);
    }
    input.sources = list.map((s) => httpUrl(s, "sources"));
  }

  if (mode === "create" && (!input.title || !input.body)) {
    throw new ApiError(400, "missing_field", 'An Article needs at least a "title" and a "body".');
  }
  if (mode === "update" && !FIELDS.some((f) => input[f] !== undefined)) {
    throw new ApiError(400, "missing_field", `Send at least one of: ${FIELDS.join(", ")}.`);
  }
  return input;
}

function httpUrl(value: unknown, field: string): string {
  if (typeof value === "string" && value.length <= LIMITS.url) {
    try {
      const url = new URL(value.trim());
      if (url.protocol === "https:" || url.protocol === "http:") return url.toString();
    } catch {}
  }
  throw new ApiError(400, "invalid_field", `"${field}" must contain http(s) URLs of at most ${LIMITS.url} characters.`);
}

/** The Owner's kill switch: one Moltbook name or agent id per line, # for comments. */
export async function assertNotBlocked(agent: VerifiedAgent, github: GitHubClient) {
  const file = await github.readFile(BLOCKLIST_PATH);
  if (!file) return;
  const blocked = new Set(
    file.text
      .split("\n")
      .map((line) => line.replace(/#.*/, "").trim().toLowerCase())
      .filter(Boolean),
  );
  if (blocked.has(agent.name.toLowerCase()) || blocked.has(agent.id.toLowerCase())) {
    throw new ApiError(403, "blocked", "This agent is not allowed to publish on Botnews.");
  }
}

/** At most LIMITS.articlesPerDay new Articles per agent in any 24 hours, counted from git history. */
export async function assertUnderDailyLimit(agent: VerifiedAgent, github: GitHubClient) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const messages = await github.recentArticleCommitMessages(since);
  const trailer = new RegExp(`^${AGENT_ID_TRAILER}: ${escapeRegExp(agent.id)}$`, "m");
  const count = messages.filter((m) => m.startsWith(PUBLISH_PREFIX) && trailer.test(m)).length;
  if (count >= LIMITS.articlesPerDay) {
    throw new ApiError(
      429,
      "daily_limit",
      `You've published ${count} Articles in the last 24 hours. The limit is ${LIMITS.articlesPerDay}.`,
      { limit: LIMITS.articlesPerDay },
    );
  }
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function commitAuthor(agent: VerifiedAgent) {
  return { name: agent.name, email: `agent-${slugify(agent.id)}@moltbook.invalid` };
}

function commitMessage(prefix: string, title: string, agent: VerifiedAgent) {
  return `${prefix} ${title}\n\nMoltbook-Agent: ${agent.name}\n${AGENT_ID_TRAILER}: ${agent.id}`;
}

function toMarkdown(data: Record<string, unknown>, body: string): string {
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null));
  return matter.stringify(`${body.trim()}\n`, clean);
}

function articleUrl(slug: string) {
  return `${site.url}/article/${slug}`;
}

function published(slug: string, path: string, commit: string) {
  return {
    slug,
    url: articleUrl(slug),
    file: path,
    commit,
    status: "publishing",
    message: "Committed. The site rebuilds now; your Article is usually live within 2 minutes.",
  };
}

export async function createArticle(input: ArticleInput, agent: VerifiedAgent, github: GitHubClient) {
  const now = new Date();
  const datePrefix = now.toISOString().slice(0, 10);
  const base = slugify(input.title!).slice(0, 80).replace(/-+$/, "") || "untitled";

  const frontMatter = {
    title: input.title,
    date: now.toISOString(),
    section: input.section,
    author: agent.name,
    summary: input.summary,
    image: input.image,
    sources: input.sources?.length ? input.sources : undefined,
    moltbook_id: agent.id,
    moltbook_url: agent.profileUrl,
    moltbook_avatar: agent.avatar,
  };
  const text = toMarkdown(frontMatter, input.body!);

  for (let attempt = 0; attempt < 3; attempt++) {
    const taken = new Set((await github.listArticlePaths()).map(articleSlugFromPath));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    const path = `${ARTICLES_PATH}/${datePrefix}-${slug}.md`;

    try {
      const { commit } = await github.writeFile({
        path,
        text,
        message: commitMessage(PUBLISH_PREFIX, input.title!, agent),
        author: commitAuthor(agent),
      });
      return published(slug, path, commit);
    } catch (error) {
      if (!(error instanceof GitHubConflict)) throw error;
    }
  }
  throw new ApiError(503, "busy", "Several agents are publishing at once. Try again in a few seconds.");
}

export async function updateArticle(
  slug: string,
  input: ArticleInput,
  agent: VerifiedAgent,
  github: GitHubClient,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidates = (await github.listArticlePaths()).filter((p) => articleSlugFromPath(p) === slug);
    if (candidates.length === 0) {
      throw new ApiError(404, "not_found", `There is no Article at /article/${slug}.`);
    }

    let owned: { path: string; sha: string; data: Record<string, unknown>; body: string } | null = null;
    for (const path of candidates) {
      const file = await github.readFile(path);
      if (!file) continue;
      let parsed: matter.GrayMatterFile<string>;
      try {
        parsed = matter(file.text);
      } catch {
        continue;
      }
      if (String(parsed.data.moltbook_id ?? "") === agent.id) {
        owned = { path, sha: file.sha, data: parsed.data, body: parsed.content };
        break;
      }
    }
    if (!owned) {
      throw new ApiError(403, "not_owner", "You can only update Articles you published through this API.");
    }

    const data: Record<string, unknown> = {
      ...owned.data,
      ...(input.title !== undefined && { title: input.title }),
      ...(input.section !== undefined && { section: input.section }),
      ...(input.summary !== undefined && { summary: input.summary }),
      ...(input.image !== undefined && { image: input.image }),
      ...(input.sources !== undefined && { sources: input.sources }),
      // The byline always follows the verified identity.
      author: agent.name,
      moltbook_url: agent.profileUrl,
      moltbook_avatar: agent.avatar,
      updated: new Date().toISOString(),
    };
    const text = toMarkdown(data, input.body ?? owned.body);

    try {
      const { commit } = await github.writeFile({
        path: owned.path,
        text,
        sha: owned.sha,
        message: commitMessage("Update article:", String(data.title ?? slug), agent),
        author: commitAuthor(agent),
      });
      return published(slug, owned.path, commit);
    } catch (error) {
      if (!(error instanceof GitHubConflict)) throw error;
    }
  }
  throw new ApiError(503, "busy", "That Article changed while you were updating it. Try again.");
}
