import { expect, mergeTests } from "@playwright/test";
import { test as dashboardTest } from "@/e2e/fixtures/dashboard";
import { test as standardTest } from "@/e2e/fixtures/standard";

const test = mergeTests(standardTest, dashboardTest);

test("creates dashboards and switches between independent grids", async ({
  page,
  dashboard,
}) => {
  await dashboard.initTiles([
    { id: "main-distance", type: "gaugeDistance", w: 1, h: 1 },
  ]);
  await page.route("https://health.googleapis.com/**", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.goto("/");
  const mainTile = page.locator('[gs-id="main-distance"]');
  const manage = page.getByRole("button", { name: "Manage dashboards" });
  const add = page.getByRole("menuitem", { name: "Add dashboard" });
  const rename = page.getByRole("menuitem", { name: "Rename dashboard" });
  const remove = page.getByRole("menuitem", { name: "Delete dashboard" });
  await expect(mainTile).toBeVisible();
  await expect(manage).toHaveCount(0);
  await page.getByRole("button", { name: "Edit grid" }).click();
  const small = await page.evaluate(
    () => matchMedia("(max-width: 599.95px)").matches,
  );
  const group = page.getByRole("group", { name: "Switch dashboard" });
  await expect(manage).toHaveText("");
  if (small) {
    await expect(group).toHaveCount(0);
  } else {
    await expect(group.getByRole("button", { name: "Main" })).toBeVisible();
    await expect(
      group.getByRole("button", { name: "Manage dashboards" }),
    ).toBeVisible();
  }
  await manage.click();
  await expect(rename).toBeDisabled();
  await expect(remove).toBeDisabled();
  await add.click();
  await expect(mainTile).toHaveCount(0);
  await manage.click();
  await add.click();
  await manage.click();
  await expect(add).toBeDisabled();
  await rename.click();
  await page.getByRole("textbox", { name: "Dashboard name" }).fill("Training");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Done editing" }).click();
  if (small) {
    await page
      .getByRole("button", {
        name: "Switch dashboard, current dashboard: Training",
      })
      .click();
    await page.getByRole("menuitem", { name: "Dashboard 2" }).click();
  } else {
    await expect(
      page.getByRole("button", { name: "Training" }),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .getByRole("button", { name: "Dashboard 2", exact: true })
      .click();
  }
  await page.getByRole("button", { name: "Edit grid" }).click();
  await manage.click();
  await remove.click();
  await page
    .getByRole("dialog", { name: "Remove “Dashboard 2”?" })
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(mainTile).toBeVisible();
  await manage.click();
  await expect(add).toBeEnabled();
  await expect(remove).toBeDisabled();
});
