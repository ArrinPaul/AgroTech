import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, newTest } from "./test.setup";

describe("auth.createOrGetUser", () => {
  it("creates a new organization and an ADMIN user for a first-time identity", async () => {
    const t = newTest();
    const me = t.withIdentity({ subject: "clerk_new", email: "New@Farm.test", name: "Nina Field" });
    const user = await me.mutation(api.auth.createOrGetUser, {});
    expect(user).toMatchObject({ clerkId: "clerk_new", email: "new@farm.test", role: "ADMIN", name: "Nina Field" });
    expect(user?.organizationId).toBeDefined();
    const orgs = await t.run(async (ctx) => ctx.db.query("organizations").collect());
    expect(orgs).toHaveLength(1);
    expect(orgs[0]._id).toBe(user?.organizationId);
    expect(orgs[0].name).toBe("Nina's Farm");
  });

  it("gives two different identities two different organizations", async () => {
    const t = newTest();
    const u1 = await t.withIdentity({ subject: "c1", email: "a@x.test" }).mutation(api.auth.createOrGetUser, {});
    const u2 = await t.withIdentity({ subject: "c2", email: "b@x.test" }).mutation(api.auth.createOrGetUser, {});
    expect(u1?.organizationId).toBeDefined();
    expect(u2?.organizationId).toBeDefined();
    expect(u1?.organizationId).not.toBe(u2?.organizationId);
    expect(await t.run(async (ctx) => ctx.db.query("organizations").collect())).toHaveLength(2);
  });

  it("is idempotent for the same identity", async () => {
    const t = newTest();
    const me = t.withIdentity({ subject: "c1", email: "a@x.test" });
    const first = await me.mutation(api.auth.createOrGetUser, {});
    const second = await me.mutation(api.auth.createOrGetUser, {});
    expect(second?._id).toBe(first?._id);
    expect(second?.organizationId).toBe(first?.organizationId);
    expect(await t.run(async (ctx) => ctx.db.query("users").collect())).toHaveLength(1);
    expect(await t.run(async (ctx) => ctx.db.query("organizations").collect())).toHaveLength(1);
  });

  it("throws ConvexError when unauthenticated", async () => {
    const t = newTest();
    await expectConvexError(t.mutation(api.auth.createOrGetUser, {}), /Not authenticated/);
    expect(await t.run(async (ctx) => ctx.db.query("organizations").collect())).toHaveLength(0);
  });

  it("does not trust a client-supplied clerkId over the verified identity", async () => {
    const t = newTest();
    const user = await t
      .withIdentity({ subject: "real", email: "r@x.test" })
      .mutation(api.auth.createOrGetUser, { clerkId: "someone_else", email: "r@x.test" });
    expect(user?.clerkId).toBe("real");
  });
});
