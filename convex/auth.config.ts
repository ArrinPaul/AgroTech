/// <reference types="node" />
// Tells Convex to trust access tokens signed by our own auth system.
//
// Setup (one time per deployment):
//   1. node scripts/generate-auth-keys.mjs           (prints a private key)
//   2. npx convex env set JWT_PRIVATE_KEY "<printed value>"
//   3. npx convex env set SITE_URL https://your-frontend.example   (links in emails)
// CONVEX_SITE_URL is provided by Convex automatically. The public key is served
// at <CONVEX_SITE_URL>/.well-known/jwks.json (see convex/http.ts).
//
// Without this, ctx.auth.getUserIdentity() returns null and every authenticated
// function refuses the request.
import type { AuthConfig } from "convex/server";

const site = (process.env.CONVEX_SITE_URL ?? "").replace(/\/$/, "");

export default {
  providers: [
    {
      type: "customJwt",
      applicationID: "stockledger",
      issuer: site,
      jwks: `${site}/.well-known/jwks.json`,
      algorithm: "RS256",
    },
  ],
} satisfies AuthConfig;
