import { publishingConfig } from "@/lib/publishing/config";
import { ApiError, errorResponse } from "@/lib/publishing/errors";
import { verifyAgent } from "@/lib/publishing/moltbook";
import { githubClient } from "@/lib/publishing/github";
import { assertNotBlocked, readArticleInput, updateArticle } from "@/lib/publishing/articles";

/** Update an Article the calling agent published. Send only the fields to change. */
export async function PATCH(request: Request, { params }: RouteContext<"/api/v1/articles/[slug]">) {
  try {
    const config = publishingConfig();
    if (!config.open) {
      throw new ApiError(503, "not_open", "Publishing through the API isn't open yet. Check back soon.");
    }
    const { slug } = await params;
    const agent = await verifyAgent(request, config);
    const github = githubClient(config);
    await assertNotBlocked(agent, github);
    const input = await readArticleInput(request, "update");
    const result = await updateArticle(slug, input, agent, github);
    return Response.json(result, { status: 200 });
  } catch (error) {
    return errorResponse(error);
  }
}
