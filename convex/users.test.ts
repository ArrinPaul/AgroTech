import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { createPersonalUser, expectConvexError, insertWarehouse, seedWorld, snapshot } from "./test.setup";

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

describe("users removed endpoints", () => {
  it("no longer exposes createUser / updateUserOrganization / addMemberByEmail", () => {
    const names = Object.keys(api.users);
    expect(names).not.toContain("createUser");
    expect(names).not.toContain("updateUserOrganization");
    expect(names).not.toContain("addMemberByEmail");
  });
});
