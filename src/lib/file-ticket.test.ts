import { expect, test } from "bun:test";
import { attachmentHeader, FILE_TICKET_SECONDS, readFileTicket, signFileTicket } from "./file-ticket-rules";

const ticket = { kind: "membre" as const, userId: "11111111-1111-4111-8111-111111111111", fileId: "22222222-2222-4222-8222-222222222222" };
const now = 1_800_000_000_000;

test("ticket de document : lu avec la bonne clé pendant une minute, refusé ensuite", () => {
  const token = signFileTicket(ticket, "cle", now);
  expect(readFileTicket(token, "cle", now)).toEqual({ ...ticket, expiresAt: now + 60_000 });
  expect(FILE_TICKET_SECONDS).toBe(60);
  expect(readFileTicket(token, "cle", now + 60_000)).not.toBeNull();
  expect(readFileTicket(token, "cle", now + 60_001)).toBeNull();
});

test("ticket de document : une signature fausse, une autre clé ou un contenu modifié sont refusés", () => {
  const token = signFileTicket(ticket, "cle", now);
  const [payload, mac] = token.split(".");
  const other = signFileTicket({ ...ticket, kind: "equipe" }, "cle", now).split(".")[0];
  expect(readFileTicket(token, "autre", now)).toBeNull();
  expect(readFileTicket(`${other}.${mac}`, "cle", now)).toBeNull();
  expect(readFileTicket(`${payload}.${"0".repeat(64)}`, "cle", now)).toBeNull();
  expect(readFileTicket(payload, "cle", now)).toBeNull();
  expect(readFileTicket(null, "cle", now)).toBeNull();
  expect(readFileTicket(token, "", now)).toBeNull();
});

test("téléchargement : toujours en pièce jointe, nom d'origine conservé", () => {
  expect(attachmentHeader("Confirmation été.pdf")).toBe(`attachment; filename="Confirmation _t_.pdf"; filename*=UTF-8''Confirmation%20%C3%A9t%C3%A9.pdf`);
  expect(attachmentHeader('a"b.pdf')).toContain('filename="a_b.pdf"');
});
