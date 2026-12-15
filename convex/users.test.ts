import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertWarehouse, seedWorld, snapshot } from "./test.setup";

describe("users.updateUserRole", () => {
  it("rejects the sole admin demoting themself", async () => {
    const { t, a } = await seedWorld();
    const before = await snapshot(t);
    await expectConvexError(
      a.as.ADMIN.mutation(api.users.updateUserRole, { userId: a.userIds.ADMIN, role: "MANAGER" }),
      /only admin/
    );
    expect(await snapshot(t)).toEqual(before);
  });

  it("allows an admin to demote themself when another admin exists", async () => {
    const { t, a } = await seedWorld();
    await a.as.ADMIN.mutation(api.users.updateUserRole, { userId: a.userIds.MANAGER, role: "ADMIN" });
    await a.as.ADMIN.mutation(api.users.updateUserRole, { userId: a.userIds.ADMIN, role: "OPERATOR" });
    const me = await t.run(async (ctx) => ctx.db.get(a.userIds.ADMIN));
    expect(me?.role).toBe("OPERATOR");
  });

  it("lets an admin change another member's role and writes an audit log", async () => {
    const { t, a } = await seedWorld();
    await a.as.ADMIN.mutation(api.users.updateUserRole, { userId: a.userIds.OPERATOR, role: "MANAGER" });
    const op = await t.run(async (ctx) => ctx.db.get(a.userIds.OPERATOR));
    expect(op?.role).toBe("MANAGER");
    const logs = await t.run(async (ctx) => ctx.db.query("auditLogs").collect());
    expect(logs.some((l) => l.action === "UPDATE_USER_ROLE")).toBe(true);
  });

  it("rejects non-admins", async () => {
    const { a } = await seedWorld();
    await expectConvexError(a.as.MANAGER.mutation(api.users.updateUserRole, { userId: a.userIds.OPERATOR, role: "ADMIN" }), /Permission denied/);
    await expectConvexError(a.as.OPERATOR.mutation(api.users.updateUserRole, { userId: a.userIds.OPERATOR, role: "ADMIN" }), /Permission denied/);
  });

  it("rejects an admin of another organization", async () => {
    const { t, a, b } = await seedWorld();
    const before = await snapshot(t);
    await expectConvexError(b.as.ADMIN.mutation(api.users.updateUserRole, { userId: a.userIds.ADMIN, role: "OPERATOR" }));
    expect(await snapshot(t)).toEqual(before);
  });
});

describe("users.deleteUser", () => {
  it("rejects self-removal", async () => {
    const { t, a } = await seedWorld();
    const before = await snapshot(t);
    await expectConvexError(a.as.ADMIN.mutation(api.users.deleteUser, { userId: a.userIds.ADMIN }), /cannot delete your own/);
    expect(await snapshot(t)).toEqual(before);
  });

  it("lets an admin remove another member", async () => {
    const { t, a } = await seedWorld();
    await a.as.ADMIN.mutation(api.users.deleteUser, { userId: a.userIds.OPERATOR });
    expect(await t.run(async (ctx) => ctx.db.get(a.userIds.OPERATOR))).toBeNull();
  });

  it("rejects non-admins and admins of other organizations", async () => {
    const { t, a, b } = await seedWorld();
    const before = await snapshot(t);
    await expectConvexError(a.as.MANAGER.mutation(api.users.deleteUser, { userId: a.userIds.OPERATOR }), /Permission denied/);
    await expectConvexError(b.as.ADMIN.mutation(api.users.deleteUser, { userId: a.userIds.OPERATOR }));
    expect(await snapshot(t)).toEqual(before);
  });
});

describe("users.addMemberByEmail", () => {
  async function freshPersonalUser(email: string, subject: string) {
    const w = await seedWorld();
    const user = await w.t.withIdentity({ subject, email }).mutation(api.auth.createOrGetUser, {});
    return { ...w, newUserId: user!._id, newOrgId: user!.organizationId! };
  }

  it("moves a user whose personal organization is unused", async () => {
    const w = await freshPersonalUser("fresh@x.test", "fresh");
    const id = await w.a.as.ADMIN.mutation(api.users.addMemberByEmail, { email: "  Fresh@X.test ", role: "MANAGER" });
    expect(id).toBe(w.newUserId);
    const moved = await w.t.run(async (ctx) => ctx.db.get(w.newUserId));
    expect(moved).toMatchObject({ organizationId: w.a.orgId, role: "MANAGER" });
  });

  it("rejects a user whose current organization has other members", async () => {
    const w = await freshPersonalUser("fresh@x.test", "fresh");
    const now = Date.now();
    await w.t.run(async (ctx) =>
      ctx.db.insert("users", { clerkId: "mate", email: "mate@x.test", role: "OPERATOR", organizationId: w.newOrgId, createdAt: now, updatedAt: now })
    );
    const before = await snapshot(w.t);
    await expectConvexError(w.a.as.ADMIN.mutation(api.users.addMemberByEmail, { email: "fresh@x.test", role: "OPERATOR" }), /active organization/);
    expect(await snapshot(w.t)).toEqual(before);
  });

  it.each(["warehouse", "crop", "resource"] as const)("rejects a user whose organization holds a %s", async (kind) => {
    const w = await freshPersonalUser("fresh@x.test", "fresh");
    const now = Date.now();
    if (kind === "warehouse") await insertWarehouse(w.t, w.newOrgId);
    if (kind === "crop") {
      await w.t.run(async (ctx) => ctx.db.insert("crops", { name: "c", quantity: 1, status: "PLANTED", organizationId: w.newOrgId, createdAt: now, updatedAt: now }));
    }
    if (kind === "resource") {
      await w.t.run(async (ctx) => ctx.db.insert("resources", { name: "r", type: "FERTILIZER", stockQuantity: 1, organizationId: w.newOrgId, createdAt: now, updatedAt: now }));
    }
    const before = await snapshot(w.t);
    await expectConvexError(w.a.as.ADMIN.mutation(api.users.addMemberByEmail, { email: "fresh@x.test", role: "OPERATOR" }), /active organization/);
    expect(await snapshot(w.t)).toEqual(before);
  });

  it("rejects a non-ADMIN caller", async () => {
    const w = await freshPersonalUser("fresh@x.test", "fresh");
    const before = await snapshot(w.t);
    await expectConvexError(w.a.as.MANAGER.mutation(api.users.addMemberByEmail, { email: "fresh@x.test", role: "OPERATOR" }), /Permission denied/);
    await expectConvexError(w.a.as.OPERATOR.mutation(api.users.addMemberByEmail, { email: "fresh@x.test", role: "OPERATOR" }), /Permission denied/);
    expect(await snapshot(w.t)).toEqual(before);
  });

  it("rejects org A's admin taking org B's admin (live org)", async () => {
    const { t, a, b } = await seedWorld();
    const before = await snapshot(t);
    await expectConvexError(a.as.ADMIN.mutation(api.users.addMemberByEmail, { email: "admin@b.test", role: "ADMIN" }), /active organization/);
    expect(await snapshot(t)).toEqual(before);
    expect(b.orgId).toBeDefined();
  });

  it("rejects unknown emails and existing members", async () => {
    const { a } = await seedWorld();
    await expectConvexError(a.as.ADMIN.mutation(api.users.addMemberByEmail, { email: "nobody@x.test", role: "OPERATOR" }), /No account/);
    await expectConvexError(a.as.ADMIN.mutation(api.users.addMemberByEmail, { email: "operator@a.test", role: "OPERATOR" }), /already in your organization/);
  });
});

describe("users removed endpoints", () => {
  it("no longer exposes createUser / updateUserOrganization", () => {
    const names = Object.keys(api.users);
    expect(names).not.toContain("createUser");
    expect(names).not.toContain("updateUserOrganization");
  });
});
