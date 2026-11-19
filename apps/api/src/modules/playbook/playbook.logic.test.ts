import { describe, expect, it } from "vitest";
import { cadenceProgress } from "../leads/cadence.js";
import { CADENCE_KEYS, PLAYBOOK_CADENCES, PLAYBOOK_OBJECTIONS, PLAYBOOK_SCRIPTS } from "./playbook.content.js";
import { buildHandoffSummary, fillTemplate, planCadence, suggestCadence, templateVars } from "./playbook.logic.js";
import { cadenceStepsSchema, scriptItemsSchema } from "./playbook.schemas.js";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const now = new Date("2026-11-19T12:00:00Z");
const plus = (ms: number) => new Date(now.getTime() + ms);

describe("mensagens", () => {
	it("preenche nome, empresa, vendedor e indicador com o primeiro nome", () => {
		const vars = templateVars({
			name: "Júlio Andrade",
			companyName: "F4 Holding",
			sellerName: "Douglas Souza",
			referrerName: "Paulo",
		});
		expect(fillTemplate("Oi, {nome}! {vendedor} aqui, da {empresa}. {indicador} indicou. {outro}", vars)).toBe(
			"Oi, Júlio! Douglas aqui, da F4 Holding. Paulo indicou. {outro}",
		);
	});

	it("usa textos neutros quando faltam dados", () => {
		const vars = templateVars({ name: "Ana", companyName: null, sellerName: null });
		expect(vars).toMatchObject({ empresa: "sua empresa", vendedor: "equipe do RE Patrimonial" });
	});
});

describe("planCadence", () => {
	const retomada = PLAYBOOK_CADENCES.find((c) => c.key === CADENCE_KEYS.RETOMADA);
	const demo = PLAYBOOK_CADENCES.find((c) => c.key === CADENCE_KEYS.DEMO_SCHEDULED);

	it("a retomada mantém os toques D0, D2, D5 e D10", () => {
		const touches = planCadence(retomada ?? { anchor: "start", steps: [] }, now);
		expect(touches.map((t) => t.cadenceDay)).toEqual([0, 2, 5, 10]);
		expect(touches[1]?.dueAt).toEqual(plus(2 * DAY));
	});

	it("anti-falta: confirma na hora e conta os demais a partir da reunião", () => {
		const meeting = plus(3 * DAY);
		const touches = planCadence(demo ?? { anchor: "meeting", steps: [] }, now, meeting);
		expect(touches.map((t) => t.dueAt)).toEqual([now, plus(2 * DAY), new Date(meeting.getTime() - 2 * HOUR)]);
	});

	it("anti-falta com reunião amanhã descarta o toque que cairia no passado", () => {
		const meeting = plus(20 * HOUR);
		const touches = planCadence(demo ?? { anchor: "meeting", steps: [] }, now, meeting);
		expect(touches).toHaveLength(2);
		expect(touches[0]?.dueAt).toEqual(now);
	});

	it("anti-falta sem reunião não pode ser planejada", () => {
		expect(() => planCadence(demo ?? { anchor: "meeting", steps: [] }, now, null)).toThrow();
	});
});

describe("suggestCadence", () => {
	const base = {
		stage: "NEW",
		channel: "MANUAL",
		source: "Manual",
		howArrived: null,
		referred: false,
		createdAt: plus(-DAY),
		nextMeetingAt: null,
		missedMeetingAt: null,
		reopenedAt: null,
		now,
	};

	it("demonstração agendada vence as demais situações", () => {
		expect(suggestCadence({ ...base, channel: "WHATSAPP", nextMeetingAt: plus(DAY) }).key).toBe("DEMO_SCHEDULED");
	});

	it("reunião que passou sem acontecer vira recuperação", () => {
		expect(suggestCadence({ ...base, stage: "MEETING", missedMeetingAt: plus(-DAY) }).key).toBe("NO_SHOW");
	});

	it("lead reaberto ou saindo da nutrição vira reativação", () => {
		expect(suggestCadence({ ...base, stage: "TRIAL", reopenedAt: plus(-2 * DAY) }).key).toBe("REACTIVATION");
	});

	it("indicação, base fria e inbound no começo do funil", () => {
		expect(suggestCadence({ ...base, referred: true }).key).toBe("REFERRAL");
		expect(suggestCadence({ ...base, howArrived: "INTERNAL_REFERRAL" }).key).toBe("REFERRAL");
		expect(suggestCadence({ ...base, source: "Base fria: Localiza" }).key).toBe("COLD_BASE");
		expect(suggestCadence({ ...base, channel: "WHATSAPP" }).key).toBe("INBOUND");
		expect(suggestCadence({ ...base, channel: "SITE" }).key).toBe("INBOUND");
	});

	it("lead antigo ou em etapa avançada usa a retomada", () => {
		expect(suggestCadence({ ...base, channel: "WHATSAPP", createdAt: plus(-30 * DAY) }).key).toBe("RETOMADA");
		expect(suggestCadence({ ...base, stage: "CLOSING", referred: true }).key).toBe("RETOMADA");
	});
});

describe("cadenceProgress com dias do modelo", () => {
	it("usa o último toque do modelo para saber quando terminou", () => {
		const days = [0, 1, 3, 7];
		expect(cadenceProgress(now, plus(4 * DAY), days)).toMatchObject({ step: 3, lastStep: 7, finished: false });
		expect(cadenceProgress(now, plus(8 * DAY), days)?.finished).toBe(true);
	});
});

describe("passagem de bastão", () => {
	it("resume qualificação, lacunas, notas, objeções e reunião", () => {
		const text = buildHandoffSummary({
			fromName: "Fabrício",
			toName: "Douglas",
			lead: {
				name: "Júlio",
				companyName: "F4 Holding",
				stage: "MEETING",
				channel: "WHATSAPP",
				source: "RD Station",
				businessType: "Holding patrimonial",
				managementRole: null,
				contractsRange: "11 a 30",
				currentTool: "Planilha",
				startTimeline: null,
				howArrived: "PARTNER_REFERRAL",
				howArrivedDetail: "Contador",
				plan: null,
				estimatedValue: 390,
				requestedFeatures: ["Nota fiscal"],
			},
			notes: [{ body: "Quer ver o relatório por sócio", createdAt: now }],
			meetingSummary: "Cliente tem 18 imóveis e dois sócios.",
			objections: ["Preço: quer o Basic com IA"],
		});
		expect(text).toContain("Passagem de bastão: Fabrício → Douglas");
		expect(text).toContain("- Perfil: Holding patrimonial");
		expect(text).toContain("- Como chegou: Indicação de parceiro (Contador)");
		expect(text).toContain("Falta perguntar: papel na gestão, quando pretende começar, plano");
		expect(text).toContain("Quer ver o relatório por sócio");
		expect(text).toContain("Cliente tem 18 imóveis");
		expect(text).toContain("Objeções: Preço: quer o Basic com IA");
	});
});

describe("conteúdo inicial", () => {
	it("tem uma cadência para cada situação, com toques válidos", () => {
		expect(PLAYBOOK_CADENCES.map((c) => c.key).sort()).toEqual(Object.values(CADENCE_KEYS).sort());
		for (const cadence of PLAYBOOK_CADENCES) {
			expect(cadenceStepsSchema.safeParse(cadence.steps).success).toBe(true);
			for (const step of cadence.steps) expect(step.message).not.toMatch(/\{(?!nome|empresa|vendedor|indicador\})/);
		}
	});

	it("roteiros de qualificação, reunião e fechamento com ids únicos", () => {
		expect(PLAYBOOK_SCRIPTS.map((s) => s.stage)).toEqual(["QUALIFICATION", "MEETING", "CLOSING"]);
		const ids = PLAYBOOK_SCRIPTS.flatMap((s) => s.items.map((i) => i.id));
		expect(new Set(ids).size).toBe(ids.length);
		for (const script of PLAYBOOK_SCRIPTS) expect(scriptItemsSchema.safeParse(script.items).success).toBe(true);
	});

	it("inclui as objeções reais já registradas", () => {
		const keys = PLAYBOOK_OBJECTIONS.map((o) => o.key);
		for (const key of [
			"preco-ia-basic",
			"cadastro-trabalhoso",
			"sem-tempo-trial",
			"nunca-acessou-trial",
			"nota-fiscal",
			"integracao-whatsapp",
			"gestao-obras",
			"falar-com-socios",
			"prefiro-planilha",
			"seguranca-dados",
		]) {
			expect(keys).toContain(key);
		}
		expect(new Set(keys).size).toBe(keys.length);
	});
});
