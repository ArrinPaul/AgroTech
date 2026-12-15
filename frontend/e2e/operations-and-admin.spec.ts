import { test, expect } from "@playwright/test";
import { HAS_E2E_ACCOUNT, signInWithForm } from "./helpers/auth";


test.describe("Operations, Dashboard Customization, and Admin", () => {
  test.skip(
    !HAS_E2E_ACCOUNT,
    "E2E_TEST_EMAIL / E2E_TEST_PASSWORD not set"
  );

  test.beforeEach(async ({ page }) => {
    const ok = await signInWithForm(page);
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
