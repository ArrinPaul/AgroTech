import { test, expect } from "@playwright/test";

test.describe("Public Pages", () => {
  test("login page renders correctly", async ({ page }) => {
    await page.goto("/login");

    // Desktop layout (default 1280px viewport): brand panel + sign-in heading
    await expect(page.getByRole("heading", { name: /Crop, resource, and warehouse ledger/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Sign in to StockLedger/ })).toBeVisible();
    await expect(page.getByText("Enter your account credentials to open your organization workspace.")).toBeVisible();

    // Feature list
    await expect(page.getByText("Warehouse capacity")).toBeVisible();
    await expect(page.getByText("Crop lifecycle")).toBeVisible();
    await expect(page.getByText("Controlled allocations")).toBeVisible();

    // Clerk Sign-In component should render
    await expect(
      page.locator('[class*="cl-rootBox"], [data-clerk]').first()
    ).toBeVisible({ timeout: 10000 });
  });

  test("sign-up page renders correctly", async ({ page }) => {
    await page.goto("/sign-up");

    await expect(page.getByRole("heading", { name: /Set up your agricultural workspace/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();

    // Clerk Sign-Up component should render
    await expect(
      page.locator('[class*="cl-rootBox"], [data-clerk]').first()
    ).toBeVisible({ timeout: 10000 });
  });

  test("404 page renders for unknown routes", async ({ page }) => {
    await page.goto("/this-page-does-not-exist");

    await expect(page.locator("text=404")).toBeVisible({ timeout: 10000 });
  });

  test("unauthorized page renders", async ({ page }) => {
    await page.goto("/unauthorized");

    await expect(page.locator("text=Access Denied")).toBeVisible({
      timeout: 10000,
    });
  });
});

test.describe("Auth Redirect", () => {
  test("redirects unauthenticated users to login", async ({ page }) => {
    await page.goto("/");

    // Should redirect to /login
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /warehouses to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/warehouses");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /crops to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/crops");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /resources to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/resources");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /allocations to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/allocations");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /ai-insights to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/ai-insights");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /reports to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/reports");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("redirects from /audit-log to login when not authenticated", async ({
    page,
  }) => {
    await page.goto("/audit-log");
    await page.waitForURL("**/login**", { timeout: 15000 });
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("Clerk Sign-in UI", () => {
  test("login page has sign-in form elements", async ({ page }) => {
    await page.goto("/login");

    // Wait for Clerk to render
    await page.waitForSelector('[class*="cl-"], [data-clerk]', {
      timeout: 15000,
    });

    // Clerk renders email input and continue button
    const clerkRoot = page.locator(
      '[class*="cl-rootBox"], [data-clerk], [id*="clerk"]'
    );
    await expect(clerkRoot.first()).toBeVisible();
  });

  test("sign-up page has sign-up form elements", async ({ page }) => {
    await page.goto("/sign-up");

    await page.waitForSelector('[class*="cl-"], [data-clerk]', {
      timeout: 15000,
    });

    const clerkRoot = page.locator(
      '[class*="cl-rootBox"], [data-clerk], [id*="clerk"]'
    );
    await expect(clerkRoot.first()).toBeVisible();
  });
});
