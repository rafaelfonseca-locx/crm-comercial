import { FEATURE_SUGGESTIONS } from "./leads.options.js";

/** Campanha que substitui a tag `black-friday`. */
export const BLACK_FRIDAY_CAMPAIGN = "Black Friday 2026";

const normalize = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();

/** `pedido:nota-fiscal` → "Nota fiscal"; nomes fora da lista viram texto legível. */
export function featureFromTag(tag: string) {
	const slug = normalize(tag.slice("pedido:".length)).replace(/[-_]+/g, " ").trim();
	if (!slug) return null;
	if (/\bnota\b|\bnf\b|nfe|fiscal/.test(slug)) return FEATURE_SUGGESTIONS[0];
	if (/whats|zap/.test(slug)) return FEATURE_SUGGESTIONS[1];
	if (/obra/.test(slug)) return FEATURE_SUGGESTIONS[2];
	if (/\bia\b|\bai\b|inteligencia/.test(slug)) return FEATURE_SUGGESTIONS[3];
	return slug.charAt(0).toUpperCase() + slug.slice(1);
}

type LeadTags = {
	tags: string[];
	status: string;
	campaignId: number | null;
	requestedFeatures: string[];
	howArrived: string | null;
};

export type TagMigration = {
	tags: string[];
	requestedFeatures?: string[];
	setCampaign?: true;
	toNurturing?: true;
	internalReferral?: { howArrived: "INTERNAL_REFERRAL"; howArrivedDetail: string };
	changes: string[];
};

/**
 * Converte as tags aplicadas no plano da reunião em campos próprios:
 * `pedido:*` → funcionalidades pedidas, `black-friday` → campanha, `nutricao` → status Em nutrição,
 * `indicacao-paulo` → como chegou: indicação interna (Paulo). Devolve null se não há o que mudar.
 */
export function planTagMigration(lead: LeadTags): TagMigration | null {
	const keep: string[] = [];
	const features = [...lead.requestedFeatures];
	const result: TagMigration = { tags: keep, changes: [] };
	let touched = false;

	for (const tag of lead.tags) {
		const lower = normalize(tag);
		if (lower.startsWith("pedido:")) {
			touched = true;
			const feature = featureFromTag(lower);
			if (feature && !features.includes(feature)) {
				features.push(feature);
				result.changes.push(`funcionalidade pedida: ${feature}`);
			}
		} else if (lower === "black-friday") {
			touched = true;
			if (lead.campaignId === null) {
				result.setCampaign = true;
				result.changes.push(`campanha: ${BLACK_FRIDAY_CAMPAIGN}`);
			}
		} else if (lower === "nutricao") {
			touched = true;
			if (lead.status === "OPEN") {
				result.toNurturing = true;
				result.changes.push("status: Em nutrição");
			}
		} else if (lower === "indicacao-paulo") {
			touched = true;
			if (!lead.howArrived) {
				result.internalReferral = { howArrived: "INTERNAL_REFERRAL", howArrivedDetail: "Paulo" };
				result.changes.push("como chegou: indicação interna (Paulo)");
			}
		} else {
			keep.push(tag);
		}
	}
	if (!touched) return null;
	if (features.length !== lead.requestedFeatures.length) result.requestedFeatures = features;
	result.changes.push(`tags removidas: ${lead.tags.filter((t) => !keep.includes(t)).join(", ")}`);
	return result;
}
