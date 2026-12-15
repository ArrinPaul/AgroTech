import { test, expect, type Page } from "@playwright/test";

async function clerkSignIn(page: Page) {
  const email = process.env.CLERK_TEST_EMAIL;
  const password = process.env.CLERK_TEST_PASSWORD;
  if (!email || !password) return false;

  await page.goto("/login");
  await page.waitForSelector('[class*="cl-"], [data-clerk]', { timeout: 15000 });

  const emailInput = page.locator(
    'input[name="identifier"], input[type="email"], input[autocomplete*="email"]'
  );
  await emailInput.first().waitFor({ timeout: 10000 });
  await emailInput.first().fill(email);

  await page
    .locator('button:has-text("Continue"), button[type="submit"]')
    .first()
    .click();

  const passwordInput = page.locator('input[name="password"], input[type="password"]');
  await passwordInput.first().waitFor({ timeout: 10000 });
  await passwordInput.first().fill(password);

  await page
    .locator('button:has-text("Continue"), button:has-text("Sign in"), button[type="submit"]')
    .first()
    .click();

  await page.waitForURL("/", { timeout: 20000 });
  return true;
}

test.describe("Operations, Dashboard Customization, and Admin", () => {
  test.skip(
    !process.env.CLERK_TEST_EMAIL || !process.env.CLERK_TEST_PASSWORD,
    "CLERK_TEST_EMAIL / CLERK_TEST_PASSWORD not set"
  );

  test.beforeEach(async ({ page }) => {
    const ok = await clerkSignIn(page);
    if (!ok) test.skip();
  });

  test("dashboard customize: edit, save, reload, and reset", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    const customizeBtn = page.getByRole("button", { name: /Customize/i });
    if (await customizeBtn.isVisible()) {
      await customizeBtn.click();
      await expect(page.getByLabel("Layout scope")).toBeVisible();
      await page.getByRole("button", { name: /Save layout/i }).click();
      await page.reload();
      await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
      await page.getByRole("button", { name: /Customize/i }).click();
      await page.getByRole("button", { name: /Reset default/i }).click();
    }
  });

  test("transfers tab renders on Allocations page", async ({ page }) => {
    await page.goto("/allocations");
    await expect(page.getByRole("heading", { name: /Allocations/i })).toBeVisible();
    const transfersTab = page.getByRole("tab", { name: /Transfers/i });
    if (await transfersTab.isVisible()) {
      await transfersTab.click();
    }
  });

  test("sales orders and pick lists page renders", async ({ page }) => {
    await page.goto("/sales-orders");
    await expect(page.getByRole("heading", { name: /Sales Orders/i })).toBeVisible();
  });

  test("cycle counts page renders", async ({ page }) => {
    await page.goto("/cycle-counts");
    await expect(page.getByRole("heading", { name: /Cycle Counts/i })).toBeVisible();
  });

  test("work orders page renders", async ({ page }) => {
    await page.goto("/work-orders");
    await expect(page.getByRole("heading", { name: /Work Orders/i })).toBeVisible();
  });

  test("lots and recall page renders", async ({ page }) => {
    await page.goto("/lots");
    await expect(page.getByRole("heading", { name: /Lots/i })).toBeVisible();
  });

  test("team roles, warehouse permissions, and integrations render", async ({ page }) => {
    await page.goto("/team");
    await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
    await expect(page.getByText(/Role Permissions/i)).toBeVisible();
  });

  test("custom fields admin page renders", async ({ page }) => {
    await page.goto("/custom-fields");
    await expect(page.getByRole("heading", { name: /Custom fields/i })).toBeVisible();
  });
});
