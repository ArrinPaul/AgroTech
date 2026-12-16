import { test, expect } from "@playwright/test";
import { HAS_E2E_ACCOUNT, signInWithForm } from "./helpers/auth";

// Needs a verified account on the deployment the app points at (E2E_TEST_EMAIL / E2E_TEST_PASSWORD).
// The account should be an organization ADMIN (a fresh sign-up is the admin of its own workspace).
test.describe("Account settings and admin flows (live account)", () => {
  test.skip(!HAS_E2E_ACCOUNT, "E2E_TEST_EMAIL / E2E_TEST_PASSWORD not set");

  test.beforeEach(async ({ page }) => {
    const ok = await signInWithForm(page);
    if (!ok) test.skip();
  });

  test("account page lists this device and the security forms", async ({ page }) => {
    await page.getByRole("link", { name: "Account settings" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Email address" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Password" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Signed-in devices" })).toBeVisible();
    await expect(page.getByText("This device")).toBeVisible();
    // The destructive actions are present but are not clicked here.
    await expect(page.getByRole("button", { name: "Sign out everywhere" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Change password" })).toBeDisabled();
  });

  test("team page offers invitations by email", async ({ page }) => {
    await page.goto("/team");
    await expect(page.getByText("Invite a teammate by email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send invitation" })).toBeVisible();
  });

  test("custom field: create, see it listed, archive it", async ({ page }) => {
    const name = `E2E field ${Date.now()}`;
    await page.goto("/custom-fields");
    await page.getByPlaceholder("e.g. Certification ID").fill(name);
    await page.getByRole("button", { name: "Add field" }).click();
    await expect(page.getByText("Custom field created")).toBeVisible();

    const row = page.getByRole("row", { name: new RegExp(name) });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /Archive/ }).click();
    await expect(page.getByText("Custom field archived")).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);
  });

  test("language switch translates the app and survives a reload", async ({ page }) => {
    await page.getByRole("button", { name: "Language" }).click();
    await expect(page.getByRole("link", { name: "डैशबोर्ड" }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: "डैशबोर्ड" }).first()).toBeVisible();
    await page.getByRole("button", { name: "भाषा" }).click(); // restore English
  });
});
