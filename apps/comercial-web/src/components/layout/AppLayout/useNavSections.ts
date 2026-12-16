import { useCallback, useState } from "react";
import { useLocation } from "react-router";

type Section = { title: string; collapsible?: boolean; items: { to: string }[] };

const STORAGE_KEY = "nav-sections-open";

function readStored(): Record<string, boolean> {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, boolean>;
	} catch {
		return {};
	}
}

/**
 * Seções recolhíveis do menu lateral. Começam fechadas, lembram a escolha da pessoa
 * e sempre abrem quando a página atual pertence a elas (a pessoa nunca perde onde está).
 */
export function useNavSections() {
	const { pathname } = useLocation();
	const [stored, setStored] = useState(readStored);

	const hasActive = useCallback(
		(section: Section) => section.items.some((i) => (i.to === "/" ? pathname === "/" : pathname.startsWith(i.to))),
		[pathname],
	);

	const isSectionOpen = useCallback(
		(section: Section) => !section.collapsible || hasActive(section) || stored[section.title] === true,
		[hasActive, stored],
	);

	const toggleSection = useCallback((title: string) => {
		setStored((prev) => {
			const next = { ...prev, [title]: !prev[title] };
			localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
			return next;
		});
	}, []);

	return { isSectionOpen, toggleSection };
}
