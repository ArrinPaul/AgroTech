import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { createPersonalUser, newTest, seedWorld } from "./test.setup";

describe("auth.getCurrentUser", () => {
  it("returns null when signed out", async () => {
    const t = newTest();
    expect(await t.query(api.auth.getCurrentUser, {})).toBeNull();
  });

  it("resolves the user from the token subject (the Convex user id)", async () => {
    const t = newTest();
    const me = await createPersonalUser(t, "nina@farm.test", "Nina Field");
    const user = await me.as.query(api.auth.getCurrentUser, {});
    expect(user).toMatchObject({ _id: me.userId, email: "nina@farm.test", role: "ADMIN" });
    expect(user?.organizationId).toBe(me.organizationId);
  });

  it("never exposes credential fields", async () => {
    const t = newTest();
    const me = await createPersonalUser(t, "nina@farm.test");
    const user = await me.as.query(api.auth.getCurrentUser, {});
    expect(user).not.toHaveProperty("passwordHash");
    expect(user).not.toHaveProperty("failedLoginCount");
    expect(user).not.toHaveProperty("lockedUntil");
  });

  it("returns null for a subject that is not a user id", async () => {
    const t = newTest();
    const stranger = t.withIdentity({ subject: "clerk_legacy_subject" });
    expect(await stranger.query(api.auth.getCurrentUser, {})).toBeNull();
  });

  it("gives two sign-ups two separate organizations", async () => {
    const t = newTest();
    const u1 = await createPersonalUser(t, "a@x.test");
    const u2 = await createPersonalUser(t, "b@x.test");
    expect(u1.organizationId).not.toBe(u2.organizationId);
    expect(await t.run(async (ctx) => ctx.db.query("organizations").collect())).toHaveLength(2);
  });

  it("does not leak credentials through team queries", async () => {
    const { a } = await seedWorld();
    const users = await a.as.ADMIN.query(api.users.listUsers, { organizationId: a.orgId });
    for (const u of users) expect(u).not.toHaveProperty("passwordHash");
  });

  it("does not leak password hashes through the organization data export", async () => {
    const { t, a } = await seedWorld();
    await t.run(async (ctx) => {
      await ctx.db.patch(a.userIds.MANAGER, { passwordHash: "pbkdf2$sha256$1$AA$AA" });
    });
    const exported = await a.as.ADMIN.query(api.governance.exportOrganizationData, { organizationId: a.orgId });
    expect(exported.users.length).toBeGreaterThan(0);
    for (const u of exported.users) expect(u).not.toHaveProperty("passwordHash");
  });
});
