import { useEffect, useState } from "react";

/** Estado lembrado no navegador (preferência de visualização). Funciona mesmo sem localStorage. */
export function usePersistentState<T>(key: string, initial: T) {
	const [value, setValue] = useState<T>(() => {
		try {
			const raw = localStorage.getItem(key);
			if (!raw) return initial;
			const stored = JSON.parse(raw);
			// Objetos ganham as chaves novas do padrão; números, textos e listas voltam como foram guardados
			const isObject = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
			return isObject(initial) && isObject(stored) ? { ...initial, ...stored } : (stored as T);
		} catch {
			return initial;
		}
	});
	useEffect(() => {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch {
			// sem armazenamento disponível
		}
	}, [key, value]);
	return [value, setValue] as const;
}
