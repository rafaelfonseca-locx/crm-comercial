/**
 * Histórico de alterações do lead: compara o que estava salvo com o que chegou na edição
 * e descreve cada campo alterado ("Plano: Basic → Pro"). Vira uma atividade no histórico do lead.
 */

export type FieldChange = { field: string; label: string; from: string; to: string };

/** Campos acompanhados, na ordem em que aparecem no histórico. */
export const TRACKED_FIELDS: Record<string, string> = {
	name: "Nome",
	email: "E-mail",
	phone: "Telefone",
	jobTitle: "Cargo",
	companyName: "Empresa",
	companySize: "Porte",
	segment: "Segmento",
	city: "Cidade",
	state: "UF",
	ownerId: "Responsável",
	temperature: "Temperatura",
	plan: "Plano",
	billingCycle: "Ciclo de cobrança",
	estimatedValue: "Valor estimado",
	expectedCloseMonth: "Mês previsto de fechamento",
	campaignId: "Campanha",
	channel: "Canal",
	source: "Origem",
	howArrived: "Como chegou",
	howArrivedDetail: "Detalhe de como chegou",
	referredById: "Parceiro que indicou",
	internalReferrerId: "Indicação interna",
	businessType: "Perfil do negócio",
	managementRole: "Papel na gestão",
	contractsRange: "Contratos",
	currentTool: "Como gerencia hoje",
	startTimeline: "Quando pretende começar",
	requestedFeatures: "Funcionalidades pedidas",
	tags: "Tags",
	notes: "Observações",
};

const VALUE_LABELS: Record<string, Record<string, string>> = {
	temperature: { COLD: "Frio", WARM: "Morno", HOT: "Quente" },
	billingCycle: { MONTHLY: "Mensal", ANNUAL: "Anual" },
	channel: { DEMO: "Agendou demonstração", WHATSAPP: "WhatsApp", SITE: "Site", MANUAL: "Manual" },
	howArrived: {
		SITE_GOOGLE: "Site/Google",
		INSTAGRAM: "Instagram",
		WORKSHOP: "Workshop",
		PARTNER_REFERRAL: "Indicação de parceiro",
		INTERNAL_REFERRAL: "Indicação interna",
		EVENT: "Evento",
		AI_CHAT: "ChatGPT/IA",
		COLD_BASE: "Base fria",
		OTHER: "Outro",
	},
};

const EMPTY = "vazio";

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Mês (primeiro dia, em UTC, como o Postgres devolve um campo DATE) em "mm/aaaa". */
export const formatMonth = (date: Date) =>
	`${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;

/** Valor comparável: datas viram ISO, decimais viram número, listas ficam ordenadas. */
function normalize(value: unknown): unknown {
	if (value === undefined || value === null || value === "") return null;
	if (value instanceof Date) return value.toISOString();
	if (Array.isArray(value)) return value.length === 0 ? null : [...value].map(String).sort();
	if (typeof value === "object" && "toNumber" in (value as object)) return Number(value);
	return value;
}

export type NameLookup = Partial<Record<string, Map<string, string>>>;

function display(field: string, value: unknown, names: NameLookup): string {
	if (value === null || value === undefined || value === "") return EMPTY;
	if (Array.isArray(value)) return value.length === 0 ? EMPTY : value.join(", ");
	if (field === "estimatedValue") return brl(Number(value));
	if (field === "expectedCloseMonth" && value instanceof Date) return formatMonth(value);
	const named = names[field]?.get(String(value));
	if (named) return named;
	const label = VALUE_LABELS[field]?.[String(value)];
	if (label) return label;
	if (field === "notes") {
		const text = String(value);
		return text.length > 80 ? `${text.slice(0, 80)}…` : text;
	}
	return String(value);
}

/**
 * Campos que mudaram. `before` é o lead salvo; `data` é o que a edição enviou
 * (campos ausentes ficam como estão). `names` traduz ids (responsável, campanha, parceiro) em nomes.
 */
export function diffLeadFields(
	before: Record<string, unknown>,
	data: Record<string, unknown>,
	names: NameLookup = {},
): FieldChange[] {
	const changes: FieldChange[] = [];
	for (const [field, label] of Object.entries(TRACKED_FIELDS)) {
		if (!(field in data) || data[field] === undefined) continue;
		const oldValue = before[field];
		const newValue = data[field];
		if (JSON.stringify(normalize(oldValue)) === JSON.stringify(normalize(newValue))) continue;
		changes.push({
			field,
			label,
			from: display(field, oldValue instanceof Object && "toNumber" in oldValue ? Number(oldValue) : oldValue, names),
			to: display(field, newValue, names),
		});
	}
	return changes;
}

/** Texto da atividade: título curto com os campos e uma linha por alteração. */
export function describeChanges(changes: FieldChange[]) {
	const labels = changes.map((c) => c.label);
	const title =
		labels.length <= 3
			? `Alterou ${labels.join(", ")}`
			: `Alterou ${labels.slice(0, 3).join(", ")} e mais ${labels.length - 3}`;
	const body = changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join("\n");
	return { title, body };
}

/** Adiou o fechamento: já havia mês previsto e o novo é posterior. */
export function isPostponement(before: Date | null, after: Date | null | undefined) {
	return Boolean(before && after && after.getTime() > before.getTime());
}
