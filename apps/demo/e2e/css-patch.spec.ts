import { test, expect } from "@playwright/test";
import { readFileSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { openOverlay, waitForConnected, selectElement } from "./helpers";
import type { Page } from "@playwright/test";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_CSS = join(__dirname, "../src/App.css");

async function browserFontSize(page: Page) {
	return page.evaluate(() => {
		const sheet = Array.from(document.styleSheets).find((candidate) =>
			candidate.ownerNode instanceof HTMLStyleElement &&
			candidate.ownerNode.getAttribute("data-vite-dev-id")?.endsWith("/App.css"));
		const rule = sheet && Array.from(sheet.cssRules).find(
			(candidate): candidate is CSSStyleRule => candidate instanceof CSSStyleRule && candidate.selectorText === ".btn-primary");
		return rule?.style.getPropertyValue("font-size").trim();
	});
}

async function openAndSelectCounter(page: Page) {
	await page.goto("/");
	const overlay = await openOverlay(page);
	await waitForConnected(page, overlay);
	await selectElement(page, overlay, "button.counter");
	await expect(overlay.locator("[data-prop='font-size']")).toHaveValue("var(--font-size-base)");
	return overlay;
}

test.describe("Запись CSS из ручного редактора", () => {
	let originalCss: string;

	test.beforeEach(() => {
		originalCss = readFileSync(APP_CSS, "utf-8");
	});

	test.afterEach(async ({ page }) => {
		if (readFileSync(APP_CSS, "utf-8") === originalCss) return;
		try {
			// Не перезаписываем фикстуру сразу после патча: Vite объединяет частые изменения файла.
			await expect(page.getByText("✓ Saved")).not.toBeVisible({ timeout: 5_000 });
		} finally {
			writeFileSync(APP_CSS, originalCss, "utf-8");
		}
		// Следующий тест должен получить восстановленные стили и с диска, и через Vite.
		await expect.poll(() => browserFontSize(page)).toBe("var(--font-size-base)");
	});

	test("записывает свойство CSS и показывает подтверждение", async ({ page }) => {
		const overlay = await openAndSelectCounter(page);

		const fontSizeInput = overlay.locator("[data-prop='font-size']");
		await fontSizeInput.fill("20px");
		await fontSizeInput.press("Enter");

		await overlay.getByRole("button", { name: /Apply.*change/ }).click();

		await expect(page.getByText("✓ Saved")).toBeVisible();

		expect(readFileSync(APP_CSS, "utf-8")).toContain("font-size: 20px");
		await expect.poll(() => browserFontSize(page)).toBe("20px");
	});

	test("отменяет изменение в файле и в браузере", async ({ page }) => {
		const overlay = await openAndSelectCounter(page);

		const fontSizeInput = overlay.locator("[data-prop='font-size']");
		await fontSizeInput.fill("20px");
		await fontSizeInput.press("Enter");
		await overlay.getByRole("button", { name: /Apply.*change/ }).click();
		await expect(page.getByText("✓ Saved")).toBeVisible();

		expect(readFileSync(APP_CSS, "utf-8")).toContain("font-size: 20px");
		await expect.poll(() => browserFontSize(page)).toBe("20px");

		// Ждём новый тост после отмены, а не оставшийся тост от записи.
		await expect(page.getByText("✓ Saved")).not.toBeVisible({ timeout: 5_000 });
		await overlay.getByRole("button", { name: /Undo last apply/ }).click();
		await expect(page.getByText("✓ Saved")).toBeVisible({ timeout: 8_000 });
		expect(readFileSync(APP_CSS, "utf-8")).toBe(originalCss);
		await expect.poll(() => browserFontSize(page)).toBe("var(--font-size-base)");
	});

	test("применяет другое значение", async ({ page }) => {
		const overlay = await openAndSelectCounter(page);

		const fontSizeInput = overlay.locator("[data-prop='font-size']");
		await fontSizeInput.fill("18px");
		await fontSizeInput.press("Tab");

		await overlay.getByRole("button", { name: /Apply.*change/ }).click();
		await expect(page.getByText("✓ Saved")).toBeVisible();

		expect(readFileSync(APP_CSS, "utf-8")).toContain("font-size: 18px");
		await expect.poll(() => browserFontSize(page)).toBe("18px");
	});
});
