import { touchLabel } from "../inbound/tracking.js";

type TouchLike = { source: string | null; medium: string | null; campaign: string | null };
type DealLike = { status: string; amount: unknown; touches: TouchLike[] };

export type AttributionRow = {
	label: string;
	firstCreated: number;
	firstWon: number;
	firstWonAmount: number;
	lastCreated: number;
	lastWon: number;
};

/**
 * Origem por campanha: primeiro toque (quem trouxe o lead) e último toque (o que fez voltar antes de fechar).
 * Negócios sem ponto de contato entram como "Sem origem".
 */
export function campaignAttribution(deals: DealLike[]): AttributionRow[] {
	const rows = new Map<string, AttributionRow>();
	const row = (label: string) => {
		let current = rows.get(label);
		if (!current) {
			current = { label, firstCreated: 0, firstWon: 0, firstWonAmount: 0, lastCreated: 0, lastWon: 0 };
			rows.set(label, current);
		}
		return current;
	};
	for (const deal of deals) {
		const won = deal.status === "WON";
		const first = row(touchLabel(deal.touches[0]));
		first.firstCreated++;
		if (won) {
			first.firstWon++;
			first.firstWonAmount += Number(deal.amount ?? 0);
		}
		const last = row(touchLabel(deal.touches.at(-1)));
		last.lastCreated++;
		if (won) last.lastWon++;
	}
	return [...rows.values()].sort((a, b) => b.firstCreated + b.lastCreated - (a.firstCreated + a.lastCreated));
}
