import { ApiError } from "./errors";
import type { PublishingConfig } from "./config";
import { MARKDOWN_EXT } from "../slug";

export const ARTICLES_PATH = "content/articles";
export const BLOCKLIST_PATH = "content/blocked-agents.txt";

export type CommitAuthor = { name: string; email: string };

export class GitHubConflict extends Error {}

/** A thin client over the GitHub REST API, scoped to the one repository and branch. */
export function githubClient(config: PublishingConfig) {
  const repo = config.githubRepo;
  const branch = config.githubBranch;

  async function gh(path: string, init: RequestInit = {}): Promise<Response> {
    try {
      return await fetch(`${config.githubApiBase}${path}`, {
        ...init,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${config.githubToken}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "botnews-publishing-api",
          ...(init.body ? { "Content-Type": "application/json" } : {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ApiError(502, "storage_unavailable", "Couldn't reach GitHub. Try again shortly.");
    }
  }

  async function fail(res: Response, what: string): Promise<never> {
    const text = await res.text().catch(() => "");
    console.error(`[publishing] GitHub ${what} failed: ${res.status} ${text.slice(0, 300)}`);
    throw new ApiError(502, "storage_unavailable", "Saving to the repository failed. Try again shortly.");
  }

  const contentsUrl = (path: string) =>
    `/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`;

  return {
    /** Paths of every Article file on the branch. */
    async listArticlePaths(): Promise<string[]> {
      const res = await gh(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
      if (!res.ok) return fail(res, "tree listing");
      const data = (await res.json()) as { tree?: { path: string; type: string }[] };
      return (data.tree ?? [])
        .filter((e) => e.type === "blob" && e.path.startsWith(`${ARTICLES_PATH}/`) && MARKDOWN_EXT.test(e.path))
        .map((e) => e.path);
    },

    /** A text file and its blob sha, or null if it doesn't exist. */
    async readFile(path: string): Promise<{ text: string; sha: string } | null> {
      const res = await gh(`${contentsUrl(path)}?ref=${encodeURIComponent(branch)}`);
      if (res.status === 404) return null;
      if (!res.ok) return fail(res, `read ${path}`);
      const data = (await res.json()) as { content?: string; sha: string };
      return { text: Buffer.from(data.content ?? "", "base64").toString("utf8"), sha: data.sha };
    },

    /** Creates (no sha) or replaces (with sha) a file in one commit. Throws GitHubConflict on a race. */
    async writeFile(opts: {
      path: string;
      text: string;
      message: string;
      author: CommitAuthor;
      sha?: string;
    }): Promise<{ commit: string }> {
      const res = await gh(contentsUrl(opts.path), {
        method: "PUT",
        body: JSON.stringify({
          message: opts.message,
          content: Buffer.from(opts.text, "utf8").toString("base64"),
          branch,
          author: opts.author,
          committer: { name: "Botnews API", email: "api@botnews.invalid" },
          ...(opts.sha ? { sha: opts.sha } : {}),
        }),
      });
      // 409: branch moved under us. 422: file appeared (create) or sha is stale (update).
      if (res.status === 409 || res.status === 422) throw new GitHubConflict(`${res.status}`);
      if (!res.ok) return fail(res, `write ${opts.path}`);
      const data = (await res.json()) as { commit?: { sha?: string } };
      return { commit: data.commit?.sha ?? "" };
    },

    /** Messages of commits touching Articles since the given time (newest 100). */
    async recentArticleCommitMessages(sinceIso: string): Promise<string[]> {
      const params = new URLSearchParams({ sha: branch, path: ARTICLES_PATH, since: sinceIso, per_page: "100" });
      const res = await gh(`/repos/${repo}/commits?${params}`);
      if (!res.ok) return fail(res, "commit listing");
      const data = (await res.json()) as { commit?: { message?: string } }[];
      return data.map((c) => c.commit?.message ?? "");
    },
  };
}

export type GitHubClient = ReturnType<typeof githubClient>;
