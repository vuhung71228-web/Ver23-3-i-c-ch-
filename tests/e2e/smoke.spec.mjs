import { test, expect } from "@playwright/test";

test("home page responds and renders the Aetheria application", async ({ page }) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const response = await page.goto("/", { waitUntil: "domcontentloaded" });

  expect(response, "The browser should receive a document response").not.toBeNull();
  expect(response.status()).toBeLessThan(500);
  await expect(page).toHaveTitle(/Aetheria/i);

  // The intro/loading screen may transition before the game shell mounts.
  await expect(page.locator("body")).not.toBeEmpty();
  await expect(page.getByText("Gặp sự cố hiển thị tạm thời")).toHaveCount(0);

  expect(pageErrors, "The page should not throw uncaught browser errors").toEqual([]);
});
