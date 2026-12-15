import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { jwtVerify, createLocalJWKSet } from "jose";
import { api } from "./_generated/api";
import { publicJwks } from "./lib/jwt";
import { passwordPolicyError, hashPassword, verifyPassword } from "./lib/password";
import { expectConvexError, newTest, type TestConvex } from "./test.setup";

const PASSWORD = "Tractor-4-field";

beforeAll(() => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.JWT_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  process.env.CONVEX_SITE_URL = "https://test-deployment.convex.site";
  process.env.SITE_URL = "https://app.test";
  process.env.AUTH_LOG_LINKS = "true";
  process.env.AUTH_PBKDF2_ITERATIONS = "1000"; // honoured only under vitest
});

let links: string[] = [];
beforeEach(() => {
  links = [];
  delete process.env.AUTH_REQUIRE_EMAIL_VERIFICATION;
  vi.spyOn(console, "log").mockImplementation((msg: unknown) => {
    const m = String(msg).match(/link for .*?: (https?:\/\/\S+)/);
    if (m) links.push(m[1]);
  });
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

function tokenFromLink(link: string) {
  return new URL(link).searchParams.get("token")!;
}

async function signUpAndVerify(t: TestConvex, email = "nina@farm.test") {
  await t.action(api.authApi.signUp, { email, password: PASSWORD, name: "Nina Field" });
  await t.action(api.authApi.verifyEmail, { token: tokenFromLink(links[links.length - 1]) });
}

describe("password helpers", () => {
  it("hashes with a random salt and verifies", async () => {
    const h1 = await hashPassword(PASSWORD);
    const h2 = await hashPassword(PASSWORD);
    expect(h1).not.toEqual(h2);
    expect(h1).not.toContain(PASSWORD);
    expect(await verifyPassword(PASSWORD, h1)).toBe(true);
    expect(await verifyPassword("wrong-password-1", h1)).toBe(false);
    expect(await verifyPassword(PASSWORD, "not-a-hash")).toBe(false);
  });

  it("enforces the password policy", () => {
    expect(passwordPolicyError("short1")).toMatch(/at least/);
    expect(passwordPolicyError("onlyletterspassword")).toMatch(/letter and one number/);
    expect(passwordPolicyError("1234567890123")).toMatch(/letter and one number/);
    expect(passwordPolicyError(PASSWORD)).toBeNull();
  });
});

describe("sign-up and email verification", () => {
  it("creates an unverified account with its own organization and sends a link", async () => {
    const t = newTest();
    const res = await t.action(api.authApi.signUp, { email: " Nina@Farm.test ", password: PASSWORD, name: "Nina Field" });
    expect(res.status).toBe("verification_sent");
    const users = await t.run(async (ctx) => ctx.db.query("users").collect());
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ email: "nina@farm.test", role: "ADMIN" });
    expect(users[0].emailVerifiedAt).toBeUndefined();
    expect(users[0].passwordHash).not.toContain(PASSWORD);
    expect(users[0].organizationId).toBeDefined();
    expect(links).toHaveLength(1);
    expect(links[0]).toMatch(/^https:\/\/app\.test\/verify-email\?token=/);
  });

  it("stores only a hash of the verification token", async () => {
    const t = newTest();
    await t.action(api.authApi.signUp, { email: "nina@farm.test", password: PASSWORD, name: "Nina" });
    const token = tokenFromLink(links[0]);
    const rows = await t.run(async (ctx) => ctx.db.query("authTokens").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toContain(token);
  });

  it("rejects weak passwords, bad emails and empty names", async () => {
    const t = newTest();
    await expectConvexError(t.action(api.authApi.signUp, { email: "a@x.test", password: "short", name: "A" }), /at least/);
    await expectConvexError(t.action(api.authApi.signUp, { email: "nope", password: PASSWORD, name: "A" }), /valid email/);
    await expectConvexError(t.action(api.authApi.signUp, { email: "a@x.test", password: PASSWORD, name: "  " }), /name/);
    expect(await t.run(async (ctx) => ctx.db.query("users").collect())).toHaveLength(0);
  });

  it("does not reveal that an email is already registered and creates no second account", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const res = await t.action(api.authApi.signUp, { email: "nina@farm.test", password: "Other-pass-99", name: "Mallory" });
    expect(res.status).toBe("verification_sent");
    const users = await t.run(async (ctx) => ctx.db.query("users").collect());
    expect(users).toHaveLength(1);
    expect(users[0].name).toBe("Nina Field");
  });

  it("verification links work once and then fail", async () => {
    const t = newTest();
    await t.action(api.authApi.signUp, { email: "nina@farm.test", password: PASSWORD, name: "Nina" });
    const token = tokenFromLink(links[0]);
    await t.action(api.authApi.verifyEmail, { token });
    await expectConvexError(t.action(api.authApi.verifyEmail, { token }), /invalid or has expired/);
    await expectConvexError(t.action(api.authApi.verifyEmail, { token: "garbage" }), /invalid or has expired/);
  });

  it("rejects an expired verification link", async () => {
    const t = newTest();
    await t.action(api.authApi.signUp, { email: "nina@farm.test", password: PASSWORD, name: "Nina" });
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("authTokens").collect()) await ctx.db.patch(row._id, { expiresAt: Date.now() - 1 });
    });
    await expectConvexError(t.action(api.authApi.verifyEmail, { token: tokenFromLink(links[0]) }), /invalid or has expired/);
  });

  it("auto-verifies when verification is switched off", async () => {
    process.env.AUTH_REQUIRE_EMAIL_VERIFICATION = "false";
    const t = newTest();
    const res = await t.action(api.authApi.signUp, { email: "nina@farm.test", password: PASSWORD, name: "Nina" });
    expect(res.status).toBe("ready");
    expect(links).toHaveLength(0);
    const tokens = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    expect(tokens.accessToken).toBeTruthy();
  });
});

describe("sign-in", () => {
  it("blocks sign-in until the email is verified", async () => {
    const t = newTest();
    await t.action(api.authApi.signUp, { email: "nina@farm.test", password: PASSWORD, name: "Nina" });
    await expectConvexError(t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD }), /EMAIL_NOT_VERIFIED/);
  });

  it("returns an access token whose subject is the user id and which verifies against the public JWKS", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const res = await t.action(api.authApi.signIn, { email: "NINA@farm.test", password: PASSWORD });
    const user = (await t.run(async (ctx) => ctx.db.query("users").collect()))[0];
    const jwks = createLocalJWKSet(await publicJwks());
    const { payload } = await jwtVerify(res.accessToken, jwks, {
      issuer: "https://test-deployment.convex.site",
      audience: "stockledger",
    });
    expect(payload.sub).toBe(user._id);
    expect(payload.exp! - payload.iat!).toBe(res.expiresIn);
    // Public JWKS must never contain private key material.
    const keys = (await publicJwks()).keys[0] as Record<string, unknown>;
    expect(keys.d).toBeUndefined();
    expect(keys.p).toBeUndefined();
  });

  it("gives the same generic error for unknown email and wrong password", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    await expectConvexError(t.action(api.authApi.signIn, { email: "ghost@x.test", password: PASSWORD }), /Invalid email or password/);
    await expectConvexError(t.action(api.authApi.signIn, { email: "nina@farm.test", password: "Wrong-pass-1" }), /Invalid email or password/);
  });

  it("locks the account after repeated failures, then recovers on a correct password after the lock ends", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    for (let i = 0; i < 5; i++) {
      await expectConvexError(t.action(api.authApi.signIn, { email: "nina@farm.test", password: "Wrong-pass-1" }), /Invalid email or password/);
    }
    await expectConvexError(t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD }), /Too many failed/);
    await t.run(async (ctx) => {
      const u = (await ctx.db.query("users").collect())[0];
      await ctx.db.patch(u._id, { lockedUntil: Date.now() - 1 });
    });
    const ok = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    expect(ok.refreshToken).toBeTruthy();
  });

  it("rate limits sign-in attempts per email", async () => {
    const t = newTest();
    for (let i = 0; i < 20; i++) {
      await expectConvexError(t.action(api.authApi.signIn, { email: "ghost@x.test", password: PASSWORD }), /Invalid email or password/);
    }
    await expectConvexError(t.action(api.authApi.signIn, { email: "ghost@x.test", password: PASSWORD }), /Too many attempts/);
  });

  it("cannot sign in to a migrated account that has no password yet", async () => {
    const t = newTest();
    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.insert("users", { email: "old@clerk.test", clerkId: "user_123", role: "ADMIN", createdAt: now, updatedAt: now });
    });
    await expectConvexError(t.action(api.authApi.signIn, { email: "old@clerk.test", password: PASSWORD }), /Invalid email or password/);
  });
});

describe("refresh tokens and sessions", () => {
  it("stores only a hash of the refresh token", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const res = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    const sessions = await t.run(async (ctx) => ctx.db.query("authSessions").collect());
    expect(sessions).toHaveLength(1);
    expect(sessions[0].refreshTokenHash).not.toContain(res.refreshToken);
  });

  it("rotates on refresh and the old token stops working", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const first = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    const second = await t.action(api.authApi.refresh, { refreshToken: first.refreshToken });
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: first.refreshToken }), /SESSION_EXPIRED/);
  });

  it("revokes every session when an already-used refresh token is replayed", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const first = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    const second = await t.action(api.authApi.refresh, { refreshToken: first.refreshToken });
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: first.refreshToken }), /SESSION_EXPIRED/); // replay
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: second.refreshToken }), /SESSION_EXPIRED/);
  });

  it("rejects unknown and expired refresh tokens", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: "nope" }), /SESSION_EXPIRED/);
    const res = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    await t.run(async (ctx) => {
      for (const s of await ctx.db.query("authSessions").collect()) await ctx.db.patch(s._id, { expiresAt: Date.now() - 1 });
    });
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: res.refreshToken }), /SESSION_EXPIRED/);
  });

  it("sign-out revokes the session", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const res = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    await t.action(api.authApi.signOut, { refreshToken: res.refreshToken });
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: res.refreshToken }), /SESSION_EXPIRED/);
  });
});

describe("password reset", () => {
  it("answers the same for unknown emails and sends no link", async () => {
    const t = newTest();
    await expect(t.action(api.authApi.requestPasswordReset, { email: "ghost@x.test" })).resolves.toEqual({ ok: true });
    expect(links).toHaveLength(0);
  });

  it("resets the password once, revokes sessions, and the old password stops working", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const session = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD });
    await t.action(api.authApi.requestPasswordReset, { email: "nina@farm.test" });
    const token = tokenFromLink(links[links.length - 1]);
    expect(links[links.length - 1]).toMatch(/\/reset-password\?token=/);

    await expectConvexError(t.action(api.authApi.resetPassword, { token, newPassword: "weak" }), /at least/);
    await t.action(api.authApi.resetPassword, { token, newPassword: "New-Tractor-77" });
    await expectConvexError(t.action(api.authApi.resetPassword, { token, newPassword: "Another-pass-88" }), /invalid or has expired/);

    await expectConvexError(t.action(api.authApi.signIn, { email: "nina@farm.test", password: PASSWORD }), /Invalid email or password/);
    await expectConvexError(t.action(api.authApi.refresh, { refreshToken: session.refreshToken }), /SESSION_EXPIRED/);
    const again = await t.action(api.authApi.signIn, { email: "nina@farm.test", password: "New-Tractor-77" });
    expect(again.accessToken).toBeTruthy();
  });

  it("lets a migrated Clerk user set a first password through reset and verifies their email", async () => {
    const t = newTest();
    const now = Date.now();
    const userId = await t.run(async (ctx) => {
      const orgId = await ctx.db.insert("organizations", { name: "Old Farm", createdAt: now, updatedAt: now });
      return await ctx.db.insert("users", { email: "old@clerk.test", clerkId: "user_123", role: "ADMIN", organizationId: orgId, createdAt: now, updatedAt: now });
    });
    await t.action(api.authApi.requestPasswordReset, { email: "old@clerk.test" });
    await t.action(api.authApi.resetPassword, { token: tokenFromLink(links[0]), newPassword: PASSWORD });
    const res = await t.action(api.authApi.signIn, { email: "old@clerk.test", password: PASSWORD });
    expect(res.accessToken).toBeTruthy();
    const user = await t.run(async (ctx) => ctx.db.get(userId));
    expect(user?.organizationId).toBeDefined(); // keeps its organization and data
  });

  it("a newer reset link invalidates the older one", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    await t.action(api.authApi.requestPasswordReset, { email: "nina@farm.test" });
    await t.action(api.authApi.requestPasswordReset, { email: "nina@farm.test" });
    const [older, newer] = links.slice(-2).map(tokenFromLink);
    await expectConvexError(t.action(api.authApi.resetPassword, { token: older, newPassword: PASSWORD }), /invalid or has expired/);
    await t.action(api.authApi.resetPassword, { token: newer, newPassword: PASSWORD });
  });
});

describe("change password", () => {
  it("requires the current password and a signed-in caller", async () => {
    const t = newTest();
    await signUpAndVerify(t);
    const user = (await t.run(async (ctx) => ctx.db.query("users").collect()))[0];
    const me = t.withIdentity({ subject: user._id });
    await expectConvexError(t.action(api.authApi.changePassword, { currentPassword: PASSWORD, newPassword: "New-Tractor-77" }), /Not authenticated/);
    await expectConvexError(me.action(api.authApi.changePassword, { currentPassword: "Wrong-pass-1", newPassword: "New-Tractor-77" }), /Current password is incorrect/);
    await me.action(api.authApi.changePassword, { currentPassword: PASSWORD, newPassword: "New-Tractor-77" });
    await t.action(api.authApi.signIn, { email: "nina@farm.test", password: "New-Tractor-77" });
  });
});
