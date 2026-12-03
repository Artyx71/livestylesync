import { useEffect, useRef, useState } from "react";
import { findAllSourceStyles, groupKey } from "../css";
import type { RuleGroup } from "../types";

export function useStyleEditor(selected: Element | null, send: (data: object) => void) {
	const [ruleGroups, setRuleGroups] = useState<RuleGroup[]>([]);
	const [activeIdx, setActiveIdx] = useState(0);
	const [groupStyles, setGroupStyles] = useState<Record<string, Record<string, string>>>({});
	const [allPending, setAllPending] = useState<Record<string, Record<string, string>>>({});
	const [newProp, setNewProp] = useState("");
	const [newValue, setNewValue] = useState("");
	const [serverError, setServerError] = useState<string | null>(null);
	const preview = useRef<{ element: Element; original: string | null } | null>(null);

	const clearPreview = () => {
		const saved = preview.current;
		if (!saved) return;
		if (saved.original === null) saved.element.removeAttribute("style");
		else saved.element.setAttribute("style", saved.original);
		preview.current = null;
	};

	const previewChange = (prop: string, value: string) => {
		if (!(selected instanceof HTMLElement || selected instanceof SVGElement)) return;
		preview.current ??= { element: selected, original: selected.getAttribute("style") };
		selected.style.setProperty(prop, value);
	};

	useEffect(() => {
		if (!selected) return;
		const groups = findAllSourceStyles(selected);
		setRuleGroups(groups);
		setActiveIdx(0);
		setGroupStyles(Object.fromEntries(groups.map((g) => [groupKey(g), g.styles])));
		setAllPending({});
		setNewProp("");
		setNewValue("");
		setServerError(null);
		return clearPreview;
	}, [selected]);

	const activeGroup = ruleGroups[activeIdx] ?? null;
	const activeStyles = activeGroup ? (groupStyles[groupKey(activeGroup)] ?? {}) : {};
	const activePending = activeGroup ? (allPending[groupKey(activeGroup)] ?? {}) : {};

	const handleChange = (prop: string, value: string) => {
		if (!activeGroup) return;
		const key = groupKey(activeGroup);
		previewChange(prop, value);
		setGroupStyles((prev) => ({ ...prev, [key]: { ...prev[key], [prop]: value } }));
		setAllPending((prev) => ({ ...prev, [key]: { ...prev[key], [prop]: value } }));
	};

	const handleAdd = () => {
		const prop = newProp.trim();
		const value = newValue.trim();
		if (!prop || !value || !activeGroup) return;
		const key = groupKey(activeGroup);
		previewChange(prop, value);
		setGroupStyles((prev) => ({ ...prev, [key]: { ...prev[key], [prop]: value } }));
		setAllPending((prev) => ({ ...prev, [key]: { ...prev[key], [prop]: value } }));
		setNewProp("");
		setNewValue("");
	};

	const applyToFile = () => {
		setServerError(null);

		Object.entries(allPending).forEach(([key, changes]) => {
			const group = ruleGroups.find((g) => groupKey(g) === key);
			if (!group) return;
			Object.entries(changes).forEach(([prop, value]) => {
				send({ fileUrl: group.fileUrl, selector: group.selector, prop, value, mediaQuery: group.mediaQuery });
			});
		});
		clearPreview();

		setGroupStyles((prev) => {
			const next = { ...prev };
			Object.entries(allPending).forEach(([key, changes]) => {
				next[key] = { ...next[key], ...changes };
			});
			return next;
		});
		setAllPending({});
	};

	const refresh = () => {
		clearPreview();
		if (!selected) return;
		const groups = findAllSourceStyles(selected);
		setRuleGroups(groups);
		setActiveIdx((prev) => (prev < groups.length ? prev : 0));
		setGroupStyles(Object.fromEntries(groups.map((g) => [groupKey(g), g.styles])));
		setAllPending({});
	};

	const totalPending = Object.values(allPending).reduce((sum, g) => sum + Object.keys(g).length, 0);

	return {
		ruleGroups,
		activeIdx,
		setActiveIdx,
		activeGroup,
		activeStyles,
		activePending,
		allPending,
		groupStyles,
		newProp,
		setNewProp,
		newValue,
		setNewValue,
		serverError,
		setServerError,
		handleChange,
		handleAdd,
		applyToFile,
		totalPending,
		refresh,
	};
}
