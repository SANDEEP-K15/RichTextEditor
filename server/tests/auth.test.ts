import { encode } from "next-auth/jwt";
import { beforeEach, expect, it, vi } from "vitest";

const findFirst = vi.hoisted(() => vi.fn());
vi.mock("../src/lib/prisma", () => ({ prisma: { document_Permissions: { findFirst } } }));

import { canJoin, verifyToken } from "../src/auth";

const SECRET = "test-secret";
const makeToken = (over = {}) =>
    encode({ token: { email: "a@b.com" }, secret: SECRET, salt: "collab", maxAge: 60, ...over });

beforeEach(() => {
    process.env.NEXTAUTH_SECRET = SECRET;
    findFirst.mockReset();
});

it("accepts a valid token", async () => {
    expect(await verifyToken(await makeToken())).toBe("a@b.com");
});

it("rejects missing, forged, expired and login-session tokens", async () => {
    expect(await verifyToken(undefined)).toBeNull();
    expect(await verifyToken("a@b.com")).toBeNull();
    expect(await verifyToken(await makeToken({ secret: "other" }))).toBeNull();
    expect(await verifyToken(await makeToken({ maxAge: -60 }))).toBeNull();
    expect(await verifyToken(await makeToken({ salt: "" }))).toBeNull();
});

it.each([["OWNER", true], ["EDITOR", true], ["VIEWER", false]])("%s can join: %s", async (permission_level, expected) => {
    findFirst.mockResolvedValue({ permission_level });
    expect(await canJoin("doc1", await makeToken())).toBe(expected);
    expect(findFirst.mock.calls[0][0].where.document_id).toBe("doc1");
});

it("blocks people without access, and skips the database for bad tokens", async () => {
    expect(await canJoin("doc1", "bad")).toBe(false);
    expect(findFirst).not.toHaveBeenCalled();
    findFirst.mockResolvedValue(null);
    expect(await canJoin("doc1", await makeToken())).toBe(false);
});
