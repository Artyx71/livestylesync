import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
	agentTask, locatorLabel, locatorProblem, measureGap, playwrightTest,
	suggestedLocator, TEST_FILE, TOLERANCE,
} from "../comparison";
import type { Condition, Measure, Pick } from "../comparison";

type Props = {
	active: boolean;
	portal: Element | DocumentFragment | null;
	startPick: (onPick: (element: Element) => void) => void;
};

const button: React.CSSProperties = {
	padding: "5px 8px", background: "#2d2d4e", color: "inherit", border: "1px solid #625a86",
	borderRadius: 4, font: "inherit",
};
const field: React.CSSProperties = { ...button, boxSizing: "border-box", width: "100%" };
const group: React.CSSProperties = { margin: "8px 0", padding: 8, minWidth: 0, border: "1px solid #625a86" };
const stack: React.CSSProperties = { display: "grid", gap: 6, overflowWrap: "anywhere" };
const note: React.CSSProperties = { color: "#c5bfe2", margin: "4px 0" };
const errorStyle: React.CSSProperties = { color: "#fca5a5" };

function usePng(file: File | null) {
	const [decoded, setDecoded] = useState<{ file: File; url: string; width: number; height: number } | null>(null);
	const [error, setError] = useState("");

	useEffect(() => {
		setError("");
		setDecoded(null);
		if (!file) return;
		const url = URL.createObjectURL(file);
		let cancelled = false;
		void (async () => {
			try {
				const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
				if (signature.join(",") !== "137,80,78,71,13,10,26,10") throw new Error();
				const image = new Image();
				image.src = url;
				await image.decode();
				if (!cancelled) setDecoded({ file, url, width: image.naturalWidth, height: image.naturalHeight });
			} catch {
				if (!cancelled) setError("Не удалось открыть PNG. Выберите локальный PNG с экспортом 1×.");
			}
		})();
		return () => {
			cancelled = true;
			URL.revokeObjectURL(url);
		};
	}, [file]);

	return { png: decoded?.file === file ? decoded : null, error };
}

function PickField({ label, pick, onChange, onPick }: {
	label: string;
	pick: Pick | null;
	onChange: (pick: Pick) => void;
	onPick: () => void;
}) {
	const problem = pick && locatorProblem(pick);
	return (
		<div style={stack}>
			<button type="button" style={button} onClick={onPick}>{label}</button>
			{pick && (
				<>
					{pick.locator && <code>{locatorLabel(pick.locator)}</code>}
					<label>
						Уточнить CSS — {label}
						<input style={field} type="text"
							placeholder="Например, #settings > .item"
							value={pick.locator?.kind === "css" ? pick.locator.value : ""}
							onChange={(event) => {
								const value = event.currentTarget.value;
								onChange({
									...pick,
									locator: value.trim() ? { kind: "css", value } : suggestedLocator(pick.element),
								});
							}}
						/>
					</label>
					{problem && <span role="alert" style={errorStyle}>{problem}</span>}
				</>
			)}
		</div>
	);
}

export function ComparePanel({ active, portal, startPick }: Props) {
	const [file, setFile] = useState<File | null>(null);
	const { png, error: pngError } = usePng(file);
	const [shown, setShown] = useState(true);
	const [opacity, setOpacity] = useState(55);
	const [x, setX] = useState("0");
	const [y, setY] = useState("0");
	const [anchor, setAnchor] = useState<Element | null>(null);
	const imageRef = useRef<HTMLImageElement>(null);
	const [width, setWidth] = useState(window.innerWidth);
	const [action, setAction] = useState<Pick | null>(null);
	const [first, setFirst] = useState<Pick | null>(null);
	const [second, setSecond] = useState<Pick | null>(null);
	const [sample, setSample] = useState<Measure | null>(null);
	const [expected, setExpected] = useState("");
	const [target, setTarget] = useState<Condition | null>(null);
	const [control, setControl] = useState<Condition | null>(null);
	const [error, setError] = useState("");
	const [copyStatus, setCopyStatus] = useState("");
	const task = target && control ? { target, control } : null;
	const text = task && agentTask(task);
	const renderPng = active && shown ? png : null;

	useEffect(() => {
		const resized = () => {
			setWidth(window.innerWidth);
			setSample(null);
		};
		window.addEventListener("resize", resized);
		return () => window.removeEventListener("resize", resized);
	}, []);

	useEffect(() => {
		if (!renderPng || !portal) return;
		let frame: number;
		const position = () => {
			const image = imageRef.current;
			if (image) {
				const rect = anchor?.getBoundingClientRect();
				image.style.visibility = anchor && (!anchor.isConnected || !rect?.width || !rect.height) ? "hidden" : "visible";
				image.style.left = `${(rect?.left ?? 0) + (Number(x) || 0)}px`;
				image.style.top = `${(rect?.top ?? 0) + (Number(y) || 0)}px`;
			}
			frame = requestAnimationFrame(position);
		};
		position();
		return () => cancelAnimationFrame(frame);
	}, [anchor, portal, renderPng, x, y]);

	const replacePick = (setter: (pick: Pick) => void) => (pick: Pick) => {
		setter(pick);
		setSample(null);
		setError("");
	};

	const pickElement = (setter: (pick: Pick) => void, isAction = false) => () => {
		startPick((clicked) => {
			const element = isAction ? clicked.closest("button, a[href], [role=button]") ?? clicked : clicked;
			replacePick(setter)({ element, locator: suggestedLocator(element) });
		});
	};

	const read = () => {
		if (!action || !first || !second) throw new Error("Выберите действие и оба элемента.");
		return measureGap(action, first, second);
	};

	const measure = () => {
		try {
			setSample(read());
			setError("");
		} catch (cause) {
			setSample(null);
			setError((cause as Error).message);
		}
	};

	const confirm = (kind: "target" | "control") => {
		try {
			if (kind === "target" ? target : control) return;
			const current = read();
			if (!sample || JSON.stringify(current) !== JSON.stringify(sample)) {
				setSample(null);
				throw new Error("Страница изменилась. Выполните замер заново.");
			}
			const value = kind === "control" ? current.before : Number(expected);
			if (kind === "target" && (!expected.trim() || !Number.isFinite(value))) {
				throw new Error("Введите ожидаемый зазор в CSS px.");
			}
			const condition = { ...sample, expected: value, tolerance: TOLERANCE };
			if (kind === "target") setTarget(condition);
			else setControl(condition);
			setError("");
		} catch (cause) {
			setError((cause as Error).message);
		}
	};

	const download = () => {
		if (!task) return;
		const url = URL.createObjectURL(new Blob([playwrightTest(task)], { type: "text/plain;charset=utf-8" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = TEST_FILE;
		link.click();
		// Chromium начинает скачивание после обработки клика.
		setTimeout(() => URL.revokeObjectURL(url), 1_000);
	};

	const copy = async () => {
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			setCopyStatus("Задача скопирована.");
		} catch {
			setCopyStatus("Не удалось скопировать. Выделите текст задачи и скопируйте вручную.");
		}
	};

	return (
		<>
			{renderPng && portal && createPortal(
				<img ref={imageRef} src={renderPng.url} alt="" aria-hidden="true" data-testid="lss-reference"
					style={{
						position: "fixed", zIndex: 9997, pointerEvents: "none", visibility: "hidden",
						width: renderPng.width, height: renderPng.height, maxWidth: "none", opacity: opacity / 100,
					}}
				/>, portal,
			)}
			<section aria-label="Сравнить с макетом" hidden={!active}>
				<p style={note}>Viewport браузера <strong>{width} CSS px</strong></p>
				<fieldset style={group}>
					<legend>Макет 1×</legend>
					<div style={stack}>
						<label>Локальный PNG <input style={field} type="file" accept="image/png,.png"
							onChange={(event) => { setFile(event.currentTarget.files?.[0] ?? null); setShown(true); }} />
						</label>
						{pngError && <span role="alert" style={errorStyle}>{pngError}</span>}
						{png && <span>{png.width} × {png.height} CSS px</span>}
						<label><input type="checkbox" checked={shown} onChange={(event) => setShown(event.currentTarget.checked)} /> Показать макет</label>
						<label>Прозрачность <input style={{ width: "100%" }} type="range" min="0" max="100"
							value={opacity} onChange={(event) => setOpacity(Number(event.currentTarget.value))} /></label>
						<button type="button" style={button} onClick={() => startPick(setAnchor)}>Выбрать опорный контейнер</button>
						<span>{anchor ? "От верхнего левого угла контейнера" : "От верхнего левого угла viewport"}</span>
						<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
							<label>Сдвиг X, px <input style={field} type="number" value={x} onChange={(event) => setX(event.currentTarget.value)} /></label>
							<label>Сдвиг Y, px <input style={field} type="number" value={y} onChange={(event) => setY(event.currentTarget.value)} /></label>
						</div>
					</div>
				</fieldset>
				<fieldset style={group}>
					<legend>Вертикальный зазор</legend>
					<div style={stack}>
						<p style={note}>Выберите один клик для воспроизведения. Затем выполните его на странице и выберите элементы сверху вниз.</p>
						<PickField label="Выбрать действие (клик)" pick={action} onPick={pickElement(setAction, true)} onChange={replacePick(setAction)} />
						<PickField label="Выбрать первый элемент" pick={first} onPick={pickElement(setFirst)} onChange={replacePick(setFirst)} />
						<PickField label="Выбрать второй элемент" pick={second} onPick={pickElement(setSecond)} onChange={replacePick(setSecond)} />
						<button type="button" style={button} onClick={measure}>Измерить</button>
						{sample && <output>Фактический зазор {sample.before} CSS px на {sample.width} px</output>}
						{error && <span role="alert" style={errorStyle}>{error}</span>}
						{!target && (
							<label>Ожидаемый зазор, CSS px
								<input style={field} type="number" step="any" value={expected} onChange={(event) => setExpected(event.currentTarget.value)} />
							</label>
						)}
						<span>Допуск ±{TOLERANCE} CSS px</span>
						{target
							? <span>Цель {target.width} px — {target.before} → {target.expected} CSS px</span>
							: <button type="button" style={button} disabled={!sample} onClick={() => confirm("target")}>Изменить</button>}
						{control
							? <span>Контроль {control.width} px — сохранить {control.expected} CSS px</span>
							: <button type="button" style={button} disabled={!sample} onClick={() => confirm("control")}>Сохранить</button>}
					</div>
				</fieldset>
				{task && (
					<fieldset style={group}>
						<legend>Экспорт</legend>
						<div style={stack}>
							<label>Задача для агента <textarea style={field} rows={8} readOnly value={text ?? ""} /></label>
							<button type="button" style={button} onClick={copy}>Скопировать задачу для агента</button>
							{copyStatus && <span role="status">{copyStatus}</span>}
							<button type="button" style={button} onClick={download}>Скачать тест Playwright</button>
						</div>
					</fieldset>
				)}
			</section>
		</>
	);
}
