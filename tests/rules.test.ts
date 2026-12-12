import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import he from "../messages/he.json";
import { errorCode, inviteState, isMinor, safePath } from "@/lib/rules";

const now = new Date(2026, 11, 12, 12);

it("turns 18 on the birthday itself", () => {
  expect(isMinor("2008-12-13", now)).toBe(true);
  expect(isMinor("2008-12-12", now)).toBe(false);
  expect(isMinor("1990-01-01", now)).toBe(false);
});

it("invite states", () => {
  const i = { revoked: false, expires_at: null, max_uses: 1, use_count: 0 };
  expect(inviteState(i, now)).toBe("valid");
  expect(inviteState({ ...i, use_count: 1 }, now)).toBe("used");
  expect(inviteState({ ...i, max_uses: null, use_count: 99 }, now)).toBe("valid");
  expect(inviteState({ ...i, expires_at: "2026-12-11T00:00:00Z" }, now)).toBe("expired");
  expect(inviteState({ ...i, revoked: true, use_count: 1 }, now)).toBe("revoked");
});

it("email links only lead inside the site", () => {
  expect(safePath("/he/reset-password")).toBe("/he/reset-password");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "@evil.com", ".evil.com", null]) expect(safePath(bad)).toBe("/go");
});

it("unknown database errors get a general message", () => {
  expect(errorCode("invite_used")).toBe("invite_used");
  expect(errorCode("duplicate key value")).toBe("generic");
});

describe("translations", () => {
  const keys = (o: object, p = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v, `${p}${k}.`) : [p + k]));
  it("Hebrew and English have the same texts", () => expect(keys(en).sort()).toEqual(keys(he).sort()));
});
