import { afterEach, expect, mock, test } from "bun:test";
import { carnetClickup, carnetClickupReady } from "./carnet-clickup.server";

const fetchBefore = globalThis.fetch;
const keyBefore = process.env["LOVABLE_API_KEY"];
const connectionBefore = process.env["CLICKUP_CONNECTION_KEY"];
afterEach(() => {
  globalThis.fetch = fetchBefore;
  if (keyBefore === undefined) delete process.env["LOVABLE_API_KEY"];
  else process.env["LOVABLE_API_KEY"] = keyBefore;
  if (connectionBefore === undefined) delete process.env["CLICKUP_CONNECTION_KEY"];
  else process.env["CLICKUP_CONNECTION_KEY"] = connectionBefore;
});

test("collection calls use the linked gateway, never the direct API token", async () => {
  process.env["LOVABLE_API_KEY"] = "test-lovable";
  process.env["CLICKUP_CONNECTION_KEY"] = "test-connection";
  const calls: Array<{ url: string; headers: Headers }> = [];
  globalThis.fetch = mock(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), headers: new Headers(init?.headers) });
    return Response.json({ tasks: [] });
  }) as unknown as typeof fetch;
  expect(carnetClickupReady()).toBe(true);
  expect(await carnetClickup("/list/1200750000009781/task")).toEqual({ tasks: [] });
  expect(calls[0]?.url).toBe("https://connector-gateway.lovable.dev/clickup/api/v2/list/1200750000009781/task");
  expect(calls[0]?.headers.get("Authorization")).toBe("Bearer test-lovable");
  expect(calls[0]?.headers.get("X-Connection-Api-Key")).toBe("test-connection");
});

test("missing linked credentials stop collection calls", async () => {
  delete process.env["CLICKUP_CONNECTION_KEY"];
  expect(carnetClickupReady()).toBe(false);
  await expect(carnetClickup("/team")).rejects.toThrow("missing_CLICKUP_CONNECTION_KEY");
});

test("provider failure is surfaced without a direct API fallback", async () => {
  process.env["LOVABLE_API_KEY"] = "test-lovable";
  process.env["CLICKUP_CONNECTION_KEY"] = "test-connection";
  const fetchMock = mock(async () => new Response('{"err":"Team not authorized"}', { status: 401 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  await expect(carnetClickup("/team")).rejects.toThrow('ClickUp 401 {"err":"Team not authorized"}');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});