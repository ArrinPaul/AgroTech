import type { Page } from "@playwright/test";

export interface RecordedCall {
  path: string;
  args: Record<string, unknown>;
}

type Reply = { value: unknown } | { error: string };
export type Handler = (args: Record<string, unknown>) => Reply;

/**
 * Stands in for the Convex HTTP API (POST /api/action) so the auth screens can be driven end to
 * end without a deployment or an email provider. Keys are function paths such as
 * "authApi:signIn". Every call is recorded so a test can assert exactly what the UI sent.
 * Unmocked functions fail loudly instead of hanging.
 */
export async function mockConvexActions(page: Page, handlers: Record<string, Handler>): Promise<RecordedCall[]> {
  const calls: RecordedCall[] = [];
  await page.route("**/api/action", async (route) => {
    const body = route.request().postDataJSON() as { path: string; args?: unknown };
    const args = (Array.isArray(body.args) ? body.args[0] : body.args) as Record<string, unknown> | undefined;
    calls.push({ path: body.path, args: args ?? {} });
    const handler = handlers[body.path];
    const reply: Reply = handler ? handler(args ?? {}) : { error: `Unmocked action ${body.path}` };
    const payload =
      "error" in reply
        ? { status: "error", errorMessage: reply.error, errorData: reply.error, logLines: [] }
        : { status: "success", value: reply.value, logLines: [] };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
  return calls;
}
