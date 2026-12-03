import { useEffect, useRef, useState } from "react";

export function useElementPicker(
	overlayRootRef: React.RefObject<HTMLDivElement | null>,
	onPick?: (element: Element) => boolean,
) {
	const [picking, setPicking] = useState(false);
	const [selected, setSelected] = useState<Element | null>(null);
	const highlightRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!picking) {
			if (highlightRef.current) highlightRef.current.style.display = "none";
			return;
		}

		const previousCursor = document.body.style.cursor;
		document.body.style.cursor = "crosshair";
		const isOverlay = (event: MouseEvent) => event.composedPath().some((node) =>
			node === overlayRootRef.current || (node instanceof Element && node.hasAttribute("data-lss-ui")));

		const handleMouseOver = (e: MouseEvent) => {
			const h = highlightRef.current;
			if (!h) return;
			if (isOverlay(e) || !(e.target instanceof Element)) {
				h.style.display = "none";
				return;
			}
			const rect = e.target.getBoundingClientRect();
			h.style.display = "block";
			h.style.top = rect.top + "px";
			h.style.left = rect.left + "px";
			h.style.width = rect.width + "px";
			h.style.height = rect.height + "px";
		};

		const handleClick = (e: MouseEvent) => {
			if (isOverlay(e) || !(e.target instanceof Element)) return;
			e.preventDefault();
			e.stopPropagation();
			if (!onPick?.(e.target)) setSelected(e.target);
			setPicking(false);
		};

		document.addEventListener("mouseover", handleMouseOver);
		document.addEventListener("click", handleClick, true);

		return () => {
			document.body.style.cursor = previousCursor;
			document.removeEventListener("mouseover", handleMouseOver);
			document.removeEventListener("click", handleClick, true);
		};
	}, [picking, overlayRootRef, onPick]);

	return { picking, setPicking, selected, setSelected, highlightRef };
}
