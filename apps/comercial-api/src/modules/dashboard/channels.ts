/**
 * Canal de chegada do lead, juntando a origem digitada no negócio, o primeiro ponto de contato (UTMs do site,
 * RD Station, WhatsApp/OpenBot) e as ferramentas de contato do próprio CRM (prospecção do SDR, base fria,
 * feiras e parceiros). Serve ao gráfico de chegadas.
 */
const RULES: [RegExp, string][] = [
	[/feira|evento/, "Feiras e eventos"],
	[/parceir/, "Parceiros"],
	[/indica/, "Indicação"],
	[/whats|openbot|wpp/, "WhatsApp"],
	[/base fria/, "Base fria"],
	[/prospec|sdr|outbound/, "Prospecção SDR"],
	[/linkedin/, "LinkedIn"],
	[/instagram|facebook|meta/, "Instagram e Facebook"],
	[/google|cpc|adwords/, "Google"],
	[/\brd\b|rd[- ]?station|rd-email|e-?mail|newsletter/, "RD Station e e-mail"],
	[/site|inbound|organico|orgânico|formul|landing/, "Site"],
];

/** Canais conhecidos (os mesmos nomes valem para lançar investimentos por canal). */
export const KNOWN_CHANNELS = [...new Set(RULES.map(([, name]) => name))];

function classify(text: string | null | undefined) {
	const value = text?.trim().toLowerCase();
	if (!value) return null;
	return RULES.find(([re]) => re.test(value))?.[1] ?? null;
}

export function leadChannel(deal: {
	source: string | null;
	eventId?: number | null;
	partnerId?: number | null;
	touch?: { source: string | null; medium: string | null } | null;
}) {
	if (deal.eventId) return "Feiras e eventos";
	if (deal.partnerId) return "Parceiros";
	const touch = deal.touch;
	return (
		classify(touch?.source) ??
		classify(touch?.medium) ??
		classify(deal.source) ??
		deal.source?.trim() ??
		touch?.source?.trim() ??
		"Não informado"
	);
}
