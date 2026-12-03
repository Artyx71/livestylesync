export interface SourceLocation {
	fileUrl: string;
	line: number;
}

// Accept only app source files — reject anything from build tooling / node_modules
function isAppSource(path: string): boolean {
	return (
		/\.(tsx?|jsx?|vue|svelte)$/.test(path) &&
		!path.includes(".vite") &&
		!path.includes("node_modules") &&
		!path.includes("@react-refresh")
	);
}

function parseDebugStack(el: Element): SourceLocation | null {
	const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
	if (!key) return null;

	// Vite может добавлять к URL модуля параметр ?t=<timestamp>.
	const FRAME_RE = /\b(https?:\/\/[^\s)]+?):(\d+):\d+(?=[\s)]|$)/g;

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	let fiber = (el as any)[key];
	while (fiber) {
		const stack = fiber._debugStack;
		if (stack?.stack) {
			const frames = [...stack.stack.matchAll(FRAME_RE)];
			for (const m of frames) {
				const url = new URL(m[1]);
				if (url.origin !== location.origin || !isAppSource(url.pathname)) continue;
				return { fileUrl: url.pathname, line: parseInt(m[2]) };
			}
		}
		fiber = fiber.return;
	}
	return null;
}

export function findSourceLocation(element: Element): SourceLocation | null {
	try {
		return parseDebugStack(element);
	} catch {
		return null;
	}
}
