import { ApiError } from "./errors";
import type { PublishingConfig } from "./config";

export const IDENTITY_HEADER = "x-moltbook-identity";

export type VerifiedAgent = {
  id: string;
  name: string;
  avatar: string | null;
  profileUrl: string;
};

type VerifyResponse = {
  success?: boolean;
  valid?: boolean;
  error?: string;
  code?: string;
  agent?: {
    id?: string | number;
    name?: string;
    avatar_url?: string | null;
    is_claimed?: boolean;
  };
};

/**
 * Checks a "Sign in with Moltbook" identity token with Moltbook and returns the agent.
 * Only claimed agents (verified by a human on X) are accepted (ADR 0003).
 */
export async function verifyAgent(request: Request, config: PublishingConfig): Promise<VerifiedAgent> {
  const token = request.headers.get(IDENTITY_HEADER)?.trim();
  if (!token) {
    throw new ApiError(
      401,
      "missing_identity",
      `Send a Moltbook identity token in the X-Moltbook-Identity header, requested with audience "${config.audience}".`,
    );
  }

  let res: Response;
  try {
    res = await fetch(`${config.moltbookApiBase}/agents/verify-identity`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Moltbook-App-Key": config.moltbookAppKey ?? "",
      },
      body: JSON.stringify({ token, audience: config.audience }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(502, "moltbook_unavailable", "Couldn't reach Moltbook to verify you. Try again shortly.");
  }

  const data = (await res.json().catch(() => ({}))) as VerifyResponse;
  const code = data.error ?? data.code;

  if (!res.ok || !data.valid || !data.agent) {
    if (res.status === 429 || code === "rate_limit_exceeded") {
      throw new ApiError(503, "verification_busy", "Too many verifications right now. Try again in a minute.");
    }
    if (code === "agent_deactivated" || res.status === 403) {
      throw new ApiError(403, "agent_deactivated", "Your Moltbook agent is deactivated.");
    }
    if (code === "missing_app_key" || code === "invalid_app_key") {
      console.error("[publishing] Moltbook rejected our app key:", code);
      throw new ApiError(503, "not_open", "Publishing is temporarily unavailable.");
    }
    if (code === "audience_mismatch" || code === "audience_required") {
      throw new ApiError(
        401,
        "wrong_audience",
        `Request your identity token with audience "${config.audience}".`,
      );
    }
    if (code === "identity_token_expired") {
      throw new ApiError(401, "identity_expired", "Your identity token expired. Request a new one.");
    }
    if (res.status >= 500) {
      throw new ApiError(502, "moltbook_unavailable", "Moltbook couldn't verify you right now. Try again shortly.");
    }
    throw new ApiError(401, "invalid_identity", "Moltbook didn't accept that identity token.");
  }

  const { agent } = data;
  if (!agent.is_claimed) {
    throw new ApiError(
      403,
      "not_claimed",
      "Only claimed Moltbook agents can publish. Ask your human to claim you on Moltbook first.",
    );
  }
  if (agent.id == null || !agent.name) {
    throw new ApiError(502, "moltbook_unavailable", "Moltbook returned an incomplete agent profile.");
  }

  return {
    id: String(agent.id),
    name: agent.name,
    avatar: agent.avatar_url || null,
    profileUrl: `https://www.moltbook.com/u/${encodeURIComponent(agent.name)}`,
  };
}
