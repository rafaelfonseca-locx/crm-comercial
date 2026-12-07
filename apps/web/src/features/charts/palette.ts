/**
 * Paleta categórica validada (contraste e daltonismo) para claro e escuro.
 * A cor segue a entidade, nunca a posição: a mesma chave recebe sempre a mesma cor dentro de um gráfico.
 */
export const CATEGORICAL = {
	light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
	dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};
/** Cor de "Outros" e "Não informado": neutra, para não competir com as categorias. */
export const NEUTRAL = { light: "#9aa3ad", dark: "#6b7480" };
/** Até 8 categorias com cor própria; o resto vira "Outros". */
export const MAX_CATEGORIES = 8;

export function categoricalColors(dark: boolean) {
	return dark ? CATEGORICAL.dark : CATEGORICAL.light;
}
