/// <reference types="node" />
// Tells Convex to trust JWTs issued by your Clerk instance.
//
// Setup (one time):
//   1. Clerk dashboard → JWT Templates → New template → choose "Convex".
//      Keep the template name "convex" (the frontend requests that name).
//   2. Copy the template's Issuer URL (e.g. https://your-app.clerk.accounts.dev).
//   3. Convex dashboard → Settings → Environment Variables:
//        CLERK_JWT_ISSUER_DOMAIN = <that issuer URL>
//   4. Redeploy / restart `npx convex dev`.
//
// Without this file, ctx.auth.getUserIdentity() always returns null and every
// authenticated function in this backend will refuse the request.
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};
