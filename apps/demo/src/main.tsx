import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { GapDemo } from "./GapDemo.tsx";

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		{location.pathname === "/compare" ? <GapDemo /> : <App />}
	</StrictMode>,
);

if (import.meta.env.DEV && import.meta.env.VITE_LSS_DEMO_OVERLAY !== "0") {
	void import("livestylesync-overlay").then(({ mount }) => mount());
}
