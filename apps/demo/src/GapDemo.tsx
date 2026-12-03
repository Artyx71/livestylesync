import { useState } from "react";
import "./GapDemo.css";

const demoVariant = import.meta.env.VITE_LSS_DEMO_VARIANT || "bug";
if (!["bug", "fixed", "almost"].includes(demoVariant)) {
	throw new Error(`Неизвестный вариант демо: ${demoVariant}`);
}

export function GapDemo() {
	const [open, setOpen] = useState(false);

	return (
		<main className="gap-demo" data-variant={demoVariant}>
			<h1>Настройки</h1>
			<button
				type="button"
				data-testid="open-settings"
				aria-controls="settings-panel"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				{open ? "Закрыть панель" : "Открыть панель"}
			</button>
			{open && (
				<section className="gap-demo-panel" id="settings-panel" data-testid="settings-panel" aria-label="Параметры профиля">
					<div className="gap-demo-card" data-testid="settings-first">Уведомления</div>
					<div className="gap-demo-card" data-testid="settings-second">Конфиденциальность</div>
				</section>
			)}
		</main>
	);
}
