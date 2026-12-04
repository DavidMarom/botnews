export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const SKILL_HINT = "See /skill.md for how to publish.";

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      { error: error.code, message: error.message, help: SKILL_HINT, ...error.extra },
      { status: error.status },
    );
  }
  console.error("[publishing] unexpected error", error);
  return Response.json(
    { error: "internal_error", message: "Something went wrong on our side. Try again later." },
    { status: 500 },
  );
}
