import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { VIDEO } from "./media";

const LINE_1 = "আজ আমরা Database Normalization নিয়ে আলোচনা করব।".normalize("NFC");
const LINE_2 = "First Normal Form মানে প্রতিটি column-এ একটি করে value থাকবে।".normalize("NFC");

async function add(page: Page, title: string, { course = "", keep = true } = {}) {
  await page.goto("/library");
  await page.getByLabel("Lecture file").setInputFiles(VIDEO);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Course (optional)").fill(course);
  if (!keep) await page.getByLabel(/Keep only the transcript/).check();
  await page.getByRole("button", { name: "Make captions" }).click();
  await expect(page.getByText(`“${title}” was added.`, { exact: false })).toBeVisible();
}

async function open(page: Page, title: string) {
  await page.getByRole("link", { name: title, exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

const row = (page: Page, title: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });

const time = (page: Page) => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime);

async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.impact} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
}

test("upload a lecture and watch it with synced captions", async ({ page }) => {
  await add(page, "Synced", { course: "Databases" });
  await expect(page.getByText("DEMO DATA")).toBeVisible();
  await expect(row(page, "Synced").getByText("Captions ready")).toBeVisible({ timeout: 20_000 });
  await open(page, "Synced");

  const captions = page.getByTestId("captions");
  await expect(captions).toHaveText("");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(captions).toContainText("Database Normalization");
  const shownAt = await time(page);
  expect(shownAt).toBeGreaterThan(0.75);
  expect(shownAt).toBeLessThan(1.5);
  const line = page.getByRole("listitem").filter({ hasText: LINE_1 });
  await expect(line).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "Pause" }).click();

  await page.getByRole("button", { name: LINE_2 }).click();
  expect(await time(page)).toBeCloseTo(4.8, 1);
  await expect(captions).toContainText("First Normal Form");

  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download SRT" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("Synced.srt");
});

test("the landing page works, and the theme is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lectures you can read.");
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await accessible(page);
    const extra = await page.evaluate(() => document.body.scrollWidth - innerWidth);
    expect(extra).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: "Yes, fix it" }).click();
  await expect(page.getByText("First version: “normal station”.")).toBeVisible();
  await page.getByRole("button", { name: "Dark theme" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await accessible(page);
  await page.getByRole("link", { name: "Add a lecture" }).first().click();
  await expect(page.getByLabel("Lecture file")).toBeVisible();
  for (const path of ["/privacy", "/terms", "/nothing-here"]) {
    await page.goto(path);
    await accessible(page);
  }
});

test("caption settings change the captions and are remembered", async ({ page }) => {
  await add(page, "Settings");
  await open(page, "Settings");
  const captions = page.getByTestId("captions");
  await expect(captions).toBeVisible({ timeout: 20_000 });
  const size = () => captions.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const before = await size();
  await page.getByText("Caption settings").click();
  await page.getByLabel("Extra large").check();
  await page.getByLabel("Yellow on black").check();
  await page.getByLabel("Wide").check();
  expect(await size()).toBeGreaterThan(before * 1.5);
  await page.reload();
  await expect(captions).toHaveCSS("color", "rgb(255, 230, 0)");
  expect(await size()).toBeGreaterThan(before * 1.5);
});

test("a failed lecture explains itself and can be retried", async ({ page }) => {
  await add(page, "Broken [fail]");
  await expect(row(page, "Broken [fail]").getByText("Captions failed")).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Rename Broken [fail]" }).click();
  await page.getByRole("dialog").getByLabel("Title").fill("Repaired");
  await page.getByRole("button", { name: "Save" }).click();
  await open(page, "Repaired");
  await expect(page.getByRole("main")).toContainText("Your file is still saved.");
  await accessible(page);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("button", { name: LINE_1 })).toBeVisible({ timeout: 20_000 });
});

test("keep only the transcript", async ({ page }) => {
  await add(page, "Text only", { keep: false });
  await open(page, "Text only");
  await expect(page.getByText(LINE_1)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.getByRole("button", { name: LINE_1 })).toHaveCount(0);
  await accessible(page);
});

test("a wrong file is refused with a reason", async ({ page }) => {
  await page.goto("/library");
  await page.getByLabel("Lecture file").setInputFiles({
    name: "lecture.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("not a video"),
  });
  await page.getByRole("button", { name: "Make captions" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not a video" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("lecture");
});

test("everything works with only a keyboard", async ({ page }) => {
  await add(page, "Keyboard");
  const link = page.getByRole("link", { name: "Keyboard", exact: true });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: LINE_1 })).toBeVisible({ timeout: 20_000 });

  // Tab reaches every control.
  const missing = new Set(["Play", "Position in the lecture", "Speed", "Volume", "Full screen"]);
  for (const name of [LINE_1, "Download SRT", "All lectures"]) missing.add(name);
  for (let i = 0; i < 40 && missing.size; i++) {
    await page.keyboard.press("Tab");
    const text = await page.evaluate(() => {
      const e = document.activeElement as HTMLInputElement;
      return `${e.ariaLabel ?? ""} ${e.innerText ?? ""} ${e.labels?.[0]?.innerText ?? ""}`;
    });
    for (const name of missing) if (text.includes(name)) missing.delete(name);
  }
  expect([...missing]).toEqual([]);

  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("ArrowRight");
  expect(await time(page)).toBeCloseTo(5, 1);
  await expect(page.getByTestId("captions")).toContainText("First Normal Form");
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.keyboard.press("k");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByTestId("captions")).toHaveCount(0);
  await page.keyboard.press("c");
  await page.keyboard.press("Shift+>");
  await expect(page.getByLabel("Speed")).toHaveValue("1.25");

  await page.getByRole("link", { name: "All lectures" }).press("Enter");
  await page.getByRole("button", { name: "Delete Keyboard" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete Keyboard" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Delete lecture" })).toBeFocused();
  await page.getByRole("button", { name: "Delete lecture" }).press("Enter");
  await expect(link).toHaveCount(0);
});

test("a quick click does not delete, holding does", async ({ page }) => {
  await add(page, "Hold");
  await page.getByRole("button", { name: "Delete Hold" }).click();
  const button = page.getByRole("button", { name: "Delete lecture" });
  await button.click();
  await page.waitForTimeout(1200);
  await expect(button).toBeVisible();
  await button.click({ delay: 1100 });
  await expect(page.getByRole("link", { name: "Hold", exact: true })).toHaveCount(0);
});

for (const scheme of ["light", "dark"] as const) {
  test(`no accessibility problems, ${scheme}, on a phone and a desktop`, async ({ page }) => {
    const title = `Scan ${scheme}`;
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await add(page, title, { course: "Operating Systems" });
    await page.getByLabel("Lecture file").setInputFiles(VIDEO);
    await accessible(page);
    await page.screenshot({ path: `test-results-media/library-${scheme}.png`, fullPage: true });
    await page.getByRole("button", { name: `Delete ${title}` }).click();
    await accessible(page);
    await page.keyboard.press("Escape");
    await open(page, title);
    await expect(page.getByRole("button", { name: LINE_2 })).toBeVisible({ timeout: 20_000 });
    await page.getByText("Caption settings").click();
    await page.getByText("Keyboard shortcuts").click();
    await page.getByRole("button", { name: LINE_2 }).click();
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await accessible(page);
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(extra).toBe(0);
      await page.screenshot({ path: `test-results-media/${scheme}-${width}.png`, fullPage: true });
    }
  });
}
