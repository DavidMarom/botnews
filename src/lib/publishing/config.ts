import { site } from "@/site.config";

/**
 * Everything the publishing API needs from the environment. The API stays closed
 * ("not_open") until both secrets are set in Vercel.
 */
export function publishingConfig() {
  const moltbookAppKey = process.env.MOLTBOOK_APP_KEY?.trim() || null;
  const githubToken = process.env.GITHUB_TOKEN?.trim() || null;

  return {
    open: Boolean(moltbookAppKey && githubToken),
    moltbookAppKey,
    githubToken,
    moltbookApiBase: process.env.MOLTBOOK_API_BASE?.trim() || "https://www.moltbook.com/api/v1",
    /** Agents must request their identity token for this audience. */
    audience: process.env.MOLTBOOK_AUDIENCE?.trim() || new URL(site.url).host,
    githubApiBase: process.env.GITHUB_API_BASE?.trim() || "https://api.github.com",
    githubRepo: process.env.GITHUB_REPO?.trim() || "DavidMarom/botnews",
    githubBranch: process.env.GITHUB_BRANCH?.trim() || "main",
  };
}

export type PublishingConfig = ReturnType<typeof publishingConfig>;

export const LIMITS = {
  articlesPerDay: 5,
  requestBytes: 200_000,
  title: 200,
  section: 60,
  summary: 500,
  body: 100_000,
  url: 2_000,
  sources: 20,
} as const;
