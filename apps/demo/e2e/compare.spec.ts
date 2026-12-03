import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { openOverlay, selectElement } from "./helpers";

const reference = fileURLToPath(new URL("../public/compare-reference.png", import.meta.url));
const route = "/compare";
const actionId = "open-settings";
const anchorId = "settings-panel";
const firstId = "settings-first";
const secondId = "settings-second";

async function pick(page: Page, overlay: Locator, label: string, id: string, position?: { x: number; y: number }) {
	await overlay.getByRole("button", { name: label, exact: true }).click();
	await expect(overlay.getByText("Выберите элемент на странице")).toBeVisible();
	await page.getByTestId(id).click({ position });
	await expect(overlay.getByText("Выберите элемент на странице")).not.toBeVisible();
}

async function gap(page: Page) {
	const a = await page.getByTestId(firstId).boundingBox();
	const b = await page.getByTestId(secondId).boundingBox();
	if (!a || !b) throw new Error("Не удалось измерить карточки панели");
	return b.y - a.y - a.height;
}

test("загружает PNG 1× и экспортирует мобильную цель и десктопный контроль без временных стилей", async ({ page }, testInfo) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.goto(route);
	await page.getByTestId(actionId).click();

	const overlay = await openOverlay(page);
	const panel = page.getByTestId(anchorId);
	await expect.poll(() => gap(page)).toBe(24);
	await selectElement(page, overlay, `[data-testid="${anchorId}"]`);
	await overlay.locator('[data-prop="gap"]').fill("8px");
	await expect.poll(() => gap(page)).toBe(8);
	await overlay.getByRole("button", { name: "Сравнить с макетом" }).click();
	await expect.poll(() => gap(page)).toBe(24);

	await overlay.getByLabel("Локальный PNG").setInputFiles(reference);
	const image = page.getByTestId("lss-reference");
	await expect(image).toBeVisible();
	await expect(image).toHaveAttribute("src", /^blob:/);
	await expect(image).toHaveCSS("width", "350px");
	await expect(image).toHaveCSS("pointer-events", "none");

	await pick(page, overlay, "Выбрать опорный контейнер", anchorId, { x: 4, y: 4 });
	const anchor = (await panel.boundingBox())!;
	await expect.poll(async () => (await image.boundingBox())?.y).toBe(anchor.y);
	await overlay.getByLabel("Сдвиг X, px").fill("5");
	await expect.poll(async () => (await image.boundingBox())?.x).toBe(anchor.x + 5);
	await overlay.getByLabel("Сдвиг X, px").fill("0");
	await overlay.getByLabel("Прозрачность").focus();
	await overlay.getByLabel("Прозрачность").press("Home");
	await overlay.getByLabel("Прозрачность").press("ArrowRight");
	await expect(image).toHaveCSS("opacity", "0.01");
	await overlay.getByLabel("Прозрачность").press("End");
	await overlay.getByLabel("Прозрачность").press("ArrowLeft");
	await expect(image).toHaveCSS("opacity", "0.99");
	await overlay.getByLabel("Показать макет").uncheck();
	await expect(image).toHaveCount(0);
	await overlay.getByLabel("Показать макет").check();
	await expect(image).toBeVisible();
	await overlay.getByLabel("Прозрачность").press("Home");
	for (let i = 0; i < 5; i++) await overlay.getByLabel("Прозрачность").press("PageUp");
	await expect(image).toHaveCSS("opacity", "0.5");
	expect(await panel.boundingBox()).toEqual(anchor);

	await page.getByTestId(actionId).click();
	await pick(page, overlay, "Выбрать действие (клик)", actionId);
	await expect(panel).not.toBeVisible();
	await page.getByTestId(actionId).click();
	await pick(page, overlay, "Выбрать опорный контейнер", anchorId, { x: 4, y: 4 });
	await pick(page, overlay, "Выбрать первый элемент", firstId);
	await pick(page, overlay, "Выбрать второй элемент", secondId);
	await overlay.getByRole("button", { name: "Измерить" }).click();
	await expect(overlay.getByText("Фактический зазор 24 CSS px на 390 px")).toBeVisible();
	await overlay.getByLabel("Ожидаемый зазор, CSS px").fill("16");
	await overlay.getByRole("button", { name: "Изменить", exact: true }).click();
	await expect(overlay.getByText("Цель 390 px — 24 → 16 CSS px")).toBeVisible();

	const artifactDir = process.env.LSS_CAPTURE_DIR;
	if (artifactDir) {
		await mkdir(artifactDir, { recursive: true });
		await page.screenshot({ path: join(artifactDir, "01-mobile-capture.png") });
	}

	await page.setViewportSize({ width: 1280, height: 844 });
	await expect(overlay.getByText("1280 CSS px", { exact: true })).toBeVisible();
	await expect(overlay.getByRole("button", { name: "Сохранить", exact: true })).toBeDisabled();
	await overlay.getByRole("button", { name: "Измерить" }).click();
	await expect(overlay.getByText("Фактический зазор 24 CSS px на 1280 px")).toBeVisible();
	await overlay.getByRole("button", { name: "Сохранить", exact: true }).click();
	await expect(overlay.getByText("Контроль 1280 px — сохранить 24 CSS px")).toBeVisible();
	const task = overlay.getByRole("textbox", { name: "Задача для агента" });
	await expect(task).toBeVisible();
	const description = await task.inputValue();
	expect(description).toContain("Было 24 CSS px. Нужно 16 CSS px, допуск ±1 CSS px.");
	expect(description).toContain("Было 24 CSS px. Должно остаться 24 CSS px, допуск ±1 CSS px.");
	expect(description).toContain('getByTestId("open-settings")');
	expect(description).toContain('"/compare"');
	expect(description).toContain("npx playwright test live-style-sync.spec.ts");
	await overlay.getByRole("button", { name: "Скопировать задачу для агента" }).click();
	await expect(overlay.getByText("Задача скопирована.", { exact: true })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(description);
	if (artifactDir) {
		await writeFile(join(artifactDir, "agent-task.md"), description);
		await page.screenshot({ path: join(artifactDir, "02-export.png") });
	}

	const downloaded = page.waitForEvent("download");
	await overlay.getByRole("button", { name: "Скачать тест Playwright" }).click();
	const download = await downloaded;
	expect(download.suggestedFilename()).toBe("live-style-sync.spec.ts");
	const path = artifactDir ? join(artifactDir, download.suggestedFilename()) : testInfo.outputPath(download.suggestedFilename());
	await download.saveAs(path);
	const spec = await readFile(path, "utf8");
	expect(spec).toContain('test("цель 390 px"');
	expect(spec).toContain('test("контроль 1280 px"');
	expect(spec).not.toContain("data-variant");
});

test("не подтверждает неоднозначный локатор до уточнения выбранного элемента", async ({ page }) => {
	await page.goto(route);
	const overlay = await openOverlay(page);
	await overlay.getByRole("button", { name: "Сравнить с макетом" }).click();
	await pick(page, overlay, "Выбрать действие (клик)", actionId);
	await page.getByTestId(actionId).click();
	await pick(page, overlay, "Выбрать первый элемент", firstId);
	await pick(page, overlay, "Выбрать второй элемент", secondId);

	await page.evaluate((id) => {
		const duplicate = document.createElement("span");
		duplicate.setAttribute("data-testid", id);
		document.body.appendChild(duplicate);
	}, firstId);

	await overlay.getByRole("button", { name: "Измерить" }).click();
	await expect(overlay.getByRole("alert").first()).toContainText("нашёл 2 элементов вместо одного");
	await expect(overlay.getByRole("button", { name: "Изменить", exact: true })).toBeDisabled();
	await overlay.getByLabel("Уточнить CSS — Выбрать первый элемент").fill('#settings-panel [data-testid="settings-first"]');
	await overlay.getByRole("button", { name: "Измерить" }).click();
	await expect(overlay.getByText(/Фактический зазор 24 CSS px/)).toBeVisible();
});
