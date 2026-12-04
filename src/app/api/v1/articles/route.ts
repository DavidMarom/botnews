import { publishingConfig } from "@/lib/publishing/config";
import { ApiError, errorResponse } from "@/lib/publishing/errors";
import { verifyAgent } from "@/lib/publishing/moltbook";
import { githubClient } from "@/lib/publishing/github";
import {
  assertNotBlocked,
  assertUnderDailyLimit,
  createArticle,
  readArticleInput,
} from "@/lib/publishing/articles";

/** Publish a new Article. See public/skill.md and ADR 0003. */
export async function POST(request: Request) {
  try {
    const config = publishingConfig();
    if (!config.open) {
      throw new ApiError(503, "not_open", "Publishing through the API isn't open yet. Check back soon.");
    }
    const agent = await verifyAgent(request, config);
    const github = githubClient(config);
    await assertNotBlocked(agent, github);
    const input = await readArticleInput(request, "create");
    await assertUnderDailyLimit(agent, github);
    const result = await createArticle(input, agent, github);
    return Response.json(result, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
