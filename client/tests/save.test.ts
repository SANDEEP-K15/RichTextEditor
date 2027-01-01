import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("@/lib/authOptions", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    document_Permissions: { findFirst: mocks.findFirst },
    document: { create: mocks.create, update: mocks.update },
  },
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/docs/save/route";

const save = (body: object) =>
  POST(new NextRequest("http://localhost/api/docs/save", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.session.mockResolvedValue({ user: { id: "u1", email: "a@b.com" } });
});

it("rejects logged-out users", async () => {
  mocks.session.mockResolvedValue(null);
  expect((await save({ title: "T", content: "" })).status).toBe(401);
});

it("creates a new document owned by the user, even if the title is taken", async () => {
  await save({ title: "Notes", content: "x" });
  expect(mocks.update).not.toHaveBeenCalled();
  expect(mocks.create.mock.calls[0][0].data).toMatchObject({
    owner_id: "u1",
    permissions: { create: { email: "a@b.com", permission_level: "OWNER" } },
  });
});

it.each(["VIEWER", null])("does not let %s access change a document", async (level) => {
  mocks.findFirst.mockResolvedValue(level && { permission_level: level });
  expect((await save({ id: "d1", title: "T", content: "hacked" })).status).toBe(403);
  expect(mocks.update).not.toHaveBeenCalled();
});

it("lets editors save, and clears live state only outside a live session", async () => {
  mocks.findFirst.mockResolvedValue({ permission_level: "EDITOR" });
  await save({ id: "d1", title: "T", content: "x" });
  await save({ id: "d1", title: "T", content: "x", live: true });
  expect(mocks.update.mock.calls[0][0].data).toEqual({ title: "T", content: "x", yjs_state: null });
  expect(mocks.update.mock.calls[1][0].data).toEqual({ title: "T", content: "x" });
});
