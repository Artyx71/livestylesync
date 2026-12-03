import { findSourceLocation } from "./hooks/useSourceLocation";

export type Locator = { kind: "testId" | "css"; value: string };
export type Pick = { element: Element; locator: Locator | null };
export type Measure = {
	route: string;
	width: number;
	height: number;
	action: Locator;
	first: Locator;
	second: Locator;
	before: number;
	sources: string[];
};
export type Condition = Measure & { expected: number; tolerance: number };
export type Task = { target: Condition; control: Condition };

export const TEST_FILE = "live-style-sync.spec.ts";
export const TOLERANCE = 1;

function selector(locator: Locator): string {
	return locator.kind === "testId" ? `[data-testid=${CSS.escape(locator.value)}]` : locator.value;
}

export function locatorLabel(locator: Locator): string {
	return locator.kind === "testId"
		? `getByTestId(${JSON.stringify(locator.value)})`
		: `locator(${JSON.stringify(`css:light=${locator.value}`)})`;
}

export function suggestedLocator(element: Element): Locator | null {
	const id = element.id;
	const testId = element.getAttribute("data-testid");
	const idLocator = id ? { kind: "css" as const, value: `#${CSS.escape(id)}` } : null;
	const testIdLocator = testId ? { kind: "testId" as const, value: testId } : null;
	if (testIdLocator && document.querySelectorAll(selector(testIdLocator)).length === 1) return testIdLocator;
	if (idLocator && document.querySelectorAll(selector(idLocator)).length === 1) return idLocator;
	return testIdLocator ?? idLocator;
}

export function locatorProblem(pick: Pick): string | null {
	if (!pick.element.isConnected) return "Элемент больше не на странице. Выберите его заново.";
	if (!pick.locator?.value) return "Нет локатора. Введите уникальный CSS-селектор или выберите другой элемент.";
	try {
		const matches = document.querySelectorAll(selector(pick.locator));
		if (matches.length !== 1) return `Локатор нашёл ${matches.length} элементов вместо одного. Уточните CSS-селектор.`;
		if (matches[0] !== pick.element) return "Локатор указывает на другой элемент. Уточните CSS-селектор.";
	} catch {
		return "Неверный CSS-селектор.";
	}
	return null;
}

export function measureGap(action: Pick, first: Pick, second: Pick): Measure {
	if (first.element === second.element) throw new Error("Выберите два разных элемента.");
	for (const [label, pick] of [["Действие", action], ["Первый элемент", first], ["Второй элемент", second]] as const) {
		const problem = locatorProblem(pick);
		if (problem) throw new Error(`${label}. ${problem}`);
	}
	const firstRect = first.element.getBoundingClientRect();
	const secondRect = second.element.getBoundingClientRect();
	if (!firstRect.width || !firstRect.height || !first.element.checkVisibility({ visibilityProperty: true }) ||
		!secondRect.width || !secondRect.height || !second.element.checkVisibility({ visibilityProperty: true })) {
		throw new Error("Оба элемента должны быть видны. Выполните действие на странице и повторите замер.");
	}
	const route = location.pathname + location.search + location.hash;
	if (new URL(route, location.origin).origin !== location.origin) {
		throw new Error("Не удалось сохранить маршрут как путь внутри приложения.");
	}
	return {
		route,
		width: window.innerWidth,
		height: window.innerHeight,
		action: action.locator!,
		first: first.locator!,
		second: second.locator!,
		before: secondRect.top - firstRect.bottom,
		sources: [...new Set([first.element, second.element].flatMap((element) => {
			const source = findSourceLocation(element);
			// URL модуля под /src соответствует пути внутри типового проекта Vite.
			return source?.fileUrl.startsWith("/src/") ? [source.fileUrl.slice(1)] : [];
		}))],
	};
}

function scenarios(task: Task) {
	return [
		{ title: `цель ${task.target.width} px`, condition: task.target },
		{ title: `контроль ${task.control.width} px`, condition: task.control },
	];
}

export function agentTask(task: Task): string {
	const blocks = scenarios(task).map(({ title, condition }, index) => {
		const { route, width, height, action, first, second, before, expected, tolerance, sources } = condition;
		return [
			`## ${index === 0 ? "Изменить" : "Сохранить"} — ${title}`,
			`1. В чистом контексте Chromium установи viewport ${width} × ${height} CSS px и открой ${JSON.stringify(route)}.`,
			`2. Выполни один клик по ${locatorLabel(action)}.`,
			`3. Дождись ${locatorLabel(first)} и ${locatorLabel(second)}. Замерь верхнюю границу второго минус нижнюю границу первого.`,
			`Было ${before} CSS px. ${index === 0 ? "Нужно" : "Должно остаться"} ${expected} CSS px, допуск ±${tolerance} CSS px.`,
			...(sources.length ? [`Подсказка по исходникам: ${sources.join(", ")}.`] : []),
		].join("\n");
	});

	return [
		"# Вертикальный зазор",
		...blocks,
		"Не меняй контрольное ожидание после правки. Способ реализации зазора выбери по исходникам.",
		`Положи экспортированный ${TEST_FILE} в testDir своего Playwright-проекта, настрой use.baseURL на приложение и запусти npx playwright test ${TEST_FILE} в Chromium. LiveStyleSync для теста не нужен.`,
	].join("\n\n");
}

export function playwrightTest(task: Task): string {
	const cases = scenarios(task).map(({ title, condition: c }) => {
		const diagnostics = `Ожидалось ${c.expected} ±${c.tolerance} CSS px, получено `;
		return `test(${JSON.stringify(title)}, async ({ page }) => {
  await page.setViewportSize({ width: ${c.width}, height: ${c.height} });
  await page.goto(${JSON.stringify(c.route)});

  const action = page.${locatorLabel(c.action)};
  await expect(action).toHaveCount(1);
  await action.click();

  const first = page.${locatorLabel(c.first)};
  const second = page.${locatorLabel(c.second)};
  await expect(first).toHaveCount(1);
  await expect(second).toHaveCount(1);
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();

  const secondElement = await second.elementHandle();
  if (!secondElement) throw new Error("Второй элемент исчез до замера.");
  const actual = await first.evaluate(
    (a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().bottom,
    secondElement,
  ).finally(() => secondElement.dispose());
  expect(Math.abs(actual - ${c.expected}), ${JSON.stringify(diagnostics)} + actual + " CSS px").toBeLessThanOrEqual(${c.tolerance});
  console.log(${JSON.stringify(`${title} — зазор `)} + actual + " CSS px");
});`;
	});

	return `import { test, expect } from "@playwright/test";

test.use({ testIdAttribute: "data-testid" });

// Каждый сценарий использует свежий контекст Playwright и настроенный use.baseURL.
${cases.join("\n\n")}
`;
}
