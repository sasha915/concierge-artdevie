import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { isCarnetEvent, validClickupSignature } from "./carnet-webhook-rules";

test("webhook carnet : signature ClickUp vérifiée sur le corps brut", () => {
  const body = JSON.stringify({ event: "taskUpdated", task_id: "abc" });
  const sig = createHmac("sha256", "s3cret").update(body).digest("hex");
  expect(validClickupSignature(body, sig, "s3cret")).toBe(true);
  expect(validClickupSignature(body, sig.toUpperCase(), "s3cret")).toBe(true);
  expect(validClickupSignature(body + " ", sig, "s3cret")).toBe(false);
  expect(validClickupSignature(body, sig, "autre")).toBe(false);
  expect(validClickupSignature(body, null, "s3cret")).toBe(false);
  expect(validClickupSignature(body, sig, null)).toBe(false);
});

test("webhook carnet : seuls les événements de tâche suivis déclenchent une copie", () => {
  expect(isCarnetEvent("taskUpdated")).toBe(true);
  expect(isCarnetEvent("taskStatusUpdated")).toBe(true);
  expect(isCarnetEvent("taskCommentPosted")).toBe(false);
  expect(isCarnetEvent(undefined)).toBe(false);
});
