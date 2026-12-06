/** Credentialed ClickUp API reads/writes for the collection, always through the linked connection. */
export function carnetClickupReady(): boolean {
  return Boolean(process.env["LOVABLE_API_KEY"] && process.env["CLICKUP_CONNECTION_KEY"]);
}

export async function carnetClickup<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const key = process.env["LOVABLE_API_KEY"];
  const connection = process.env["CLICKUP_CONNECTION_KEY"];
  if (!key || !connection) throw new Error("missing_CLICKUP_CONNECTION_KEY");
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("invalid_clickup_path");
  const response = await fetch(`https://connector-gateway.lovable.dev/clickup/api/v2${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "X-Connection-Api-Key": connection,
      "content-type": "application/json",
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`ClickUp ${response.status}: ${text}`);
    throw new Error(`ClickUp ${response.status} ${text}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}