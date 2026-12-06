import { describe, expect, test } from "bun:test";
import { sniffImageType } from "./carnet.server";

describe("photos du carnet", () => {
  test("reconnaît JPEG, PNG et WebP à leurs premiers octets", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("image/png");
    expect(sniffImageType(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
  });
  test("refuse une page HTML (page de connexion ClickUp)", () => {
    expect(sniffImageType(new TextEncoder().encode("<!doctype html><html>"))).toBeNull();
  });
});
