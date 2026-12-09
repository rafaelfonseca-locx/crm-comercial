import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type {
	DealStage,
	DeclineReason,
	MeetingChannel,
	PricingModel,
	PrismaClient,
	Temperature,
} from "../generated/prisma/index.js";
import { PRICING_MODELS, type PricingFieldKey, computeAmount, parsePricing } from "../src/modules/catalog/pricing.js";

/**
 * Histórico fictício de dois anos para a versão de teste: executivos, empresas de vários segmentos, negócios
 * ganhos, perdidos e em andamento, com passagem por etapas, reuniões, canais de chegada e metas.
 * Todos os nomes são inventados. Roda uma vez só (marca os negócios com `importRef` "demo-").
 */

const DAY = 24 * 60 * 60 * 1000;
const STAGES: DealStage[] = ["NEW_LEAD", "PRE_SERVICE", "PRESENTATION", "PROPOSAL", "CONTRACT"];
// Chance de avançar para a próxima etapa (a última é a chance de ganhar no Contrato)
const ADVANCE = [0.82, 0.72, 0.62, 0.58, 0.85];
// Dias típicos em cada etapa (mínimo, máximo)
const STAGE_DAYS: [number, number][] = [
	[1, 6],
	[3, 14],
	[5, 21],
	[7, 35],
	[4, 20],
];
const SEGMENTS = [
	"Varejo",
	"Supermercados",
	"Farmácia",
	"Bancos",
	"Shopping centers",
	"Academias",
	"Alimentação",
	"Saúde",
	"Educação",
	"Logística",
];
const CHANNELS: { source: string; touch?: { source: string; medium: string }; weight: number }[] = [
	{ source: "Site", touch: { source: "google", medium: "organico" }, weight: 14 },
	{ source: "RD Station", touch: { source: "rd-email", medium: "email" }, weight: 12 },
	{ source: "Site", touch: { source: "google", medium: "cpc" }, weight: 10 },
	{ source: "WhatsApp", touch: { source: "whatsapp", medium: "prospeccao" }, weight: 10 },
	{ source: "Prospecção SDR", weight: 14 },
	{ source: "Base fria", weight: 6 },
	{ source: "Indicação", weight: 10 },
	{ source: "LinkedIn", touch: { source: "linkedin", medium: "social" }, weight: 8 },
	{ source: "Feira do Varejo", weight: 5 },
	{ source: "Parceiro", weight: 5 },
];
const REASONS: DeclineReason[] = [
	"PRICE",
	"NO_BUDGET",
	"COMPETITOR",
	"NO_RESPONSE",
	"TIMING",
	"NOT_FIT",
	"INTERNAL_SOLUTION",
];
const PEOPLE = [
	{ name: "Ana Exemplo", color: "#7B1FA2", speed: 0.8, skill: 1.15 },
	{ name: "Bruno Fictício", color: "#2E7D32", speed: 1.0, skill: 1.0 },
	{ name: "Carla Demonstração", color: "#EF6C00", speed: 1.25, skill: 0.9 },
	{ name: "Diego Teste", color: "#C62828", speed: 1.1, skill: 1.05 },
];
const COMPANY_WORDS = ["Grupo", "Rede", "Companhia", "Holding", "Comércio", "Empreendimentos", "Indústrias"];
const COMPANY_NAMES = [
	"Aurora",
	"Boreal",
	"Cedro",
	"Delta",
	"Estrela",
	"Faro",
	"Gaia",
	"Horizonte",
	"Ipê",
	"Jade",
	"Kappa",
	"Lumen",
	"Mirante",
	"Nascente",
	"Orla",
	"Prisma",
	"Quartzo",
	"Rumo",
	"Sol",
	"Trilha",
	"Umbral",
	"Vértice",
	"Zênite",
	"Âmbar",
	"Brisa",
	"Cobalto",
	"Duna",
	"Eixo",
	"Fênix",
	"Granito",
	"Hera",
	"Ícone",
	"Jasmim",
	"Lótus",
	"Marfim",
	"Nobre",
	"Ônix",
	"Pétala",
	"Rubi",
	"Safira",
];

/** Gerador pseudoaleatório com semente fixa: o histórico sai igual em toda máquina. */
function random(seed: number) {
	let s = seed;
	return () => {
		s = (s * 1664525 + 1013904223) % 4294967296;
		return s / 4294967296;
	};
}

export async function seedDemoHistory(prisma: PrismaClient) {
	if (await prisma.deal.findFirst({ where: { importRef: { startsWith: "demo-" } } })) {
		console.info("Histórico fictício já existe.");
		await seedServiceGoals(prisma);
		return;
	}
	const rnd = random(20261209);
	const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)];
	const between = (min: number, max: number) => min + rnd() * (max - min);
	const weighted = <T extends { weight: number }>(list: T[]) => {
		let r = rnd() * list.reduce((a, i) => a + i.weight, 0);
		for (const item of list) {
			r -= item.weight;
			if (r <= 0) return item;
		}
		return list[0];
	};
	const now = Date.now();

	// Executivos fictícios (não fazem login: senha aleatória que ninguém conhece)
	const users = [];
	for (const [i, p] of PEOPLE.entries()) {
		const email = `executivo${i + 1}@exemplo.com`;
		const user = await prisma.user.upsert({
			where: { email },
			create: {
				email,
				name: p.name,
				color: p.color,
				role: "EXECUTIVE",
				passwordHash: await bcrypt.hash(randomBytes(12).toString("base64url"), 10),
				mustChangePassword: true,
				emailOnAssigned: false,
			},
			update: {},
		});
		users.push({ ...p, id: user.id });
	}

	const services = await prisma.service.findMany();
	// Cada serviço com seu ritmo (vendas mais longas ou mais curtas) e seus segmentos mais fortes
	const serviceSpeed = new Map(services.map((s, i) => [s.id, 0.7 + ((i * 37) % 10) / 10]));
	const serviceSegments = new Map(services.map((s, i) => [s.id, [SEGMENTS[i % 10], SEGMENTS[(i * 3 + 1) % 10]]]));

	const fieldValue = (key: PricingFieldKey): number | string | undefined => {
		const ranges: Partial<Record<PricingFieldKey, [number, number]>> = {
			baseValue: [150_000, 2_500_000],
			feePercent: [8, 25],
			contractsQty: [1, 40],
			minimumValue: [20_000, 90_000],
			monthlyValue: [3_000, 22_000],
			setupValue: [5_000, 35_000],
			months: [6, 24],
			unitsQty: [2, 50],
			unitPrice: [1_200, 5_000],
			fixedValue: [25_000, 140_000],
		};
		if (key === "scenario") return "Cenário padrão";
		if (key === "tier") return "Faixa 1";
		const range = ranges[key];
		if (!range) return undefined;
		const v = between(range[0], range[1]);
		return ["contractsQty", "months", "unitsQty", "feePercent"].includes(key)
			? Math.round(v)
			: Math.round(v / 100) * 100;
	};
	const pricingFor = (model: PricingModel, defaults: unknown) => {
		const raw: Record<string, unknown> = { ...((defaults as object) ?? {}) };
		for (const key of PRICING_MODELS[model].fields) if (raw[key] === undefined) raw[key] = fieldValue(key);
		return parsePricing(model, raw);
	};

	// Empresas fictícias
	const companies = [];
	for (const [i, name] of COMPANY_NAMES.entries()) {
		const company = await prisma.company.create({
			data: {
				name: `${COMPANY_WORDS[i % COMPANY_WORDS.length]} ${name} (exemplo)`,
				segment: SEGMENTS[i % SEGMENTS.length],
				ownerId: users[i % users.length].id,
				contacts: { create: { name: `Contato ${name}`, phone: `1190000${String(1000 + i)}`, isPrimary: true } },
			},
			include: { contacts: true },
		});
		companies.push(company);
	}

	let created = 0;
	const firstWin = new Map<number, Date>();
	const total = 380;
	for (let i = 0; i < total; i++) {
		// Mais negócios no ano corrente do que no anterior (crescimento de ~30%)
		const age = 730 * rnd() ** 1.25;
		const createdAt = new Date(now - Math.max(2, age) * DAY);
		const service = pick(services);
		const strong = serviceSegments.get(service.id) ?? [];
		const pool = companies.filter((c) => strong.includes(c.segment ?? ""));
		const company = rnd() < 0.6 && pool.length ? pick(pool) : pick(companies);
		const owner = pick(users);
		const channel = weighted(CHANNELS);
		const pricing = pricingFor(service.pricingModel, service.defaultPricing);
		const amount = computeAmount(service.pricingModel, pricing);
		const speed = (serviceSpeed.get(service.id) ?? 1) * owner.speed;
		const segmentBoost = strong.includes(company.segment ?? "") ? 1.08 : 0.95;

		// Caminha pelas etapas até ganhar, perder ou chegar a hoje
		let t = createdAt.getTime();
		const events: { toStage: DealStage; toStatus: "OPEN" | "WON" | "DECLINED"; createdAt: Date }[] = [
			{ toStage: "NEW_LEAD", toStatus: "OPEN", createdAt },
		];
		let stage = 0;
		let status: "OPEN" | "WON" | "DECLINED" | "STAND_BY" = "OPEN";
		let endAt: Date | null = null;
		let meetingAt: Date | null = null;
		while (true) {
			const [min, max] = STAGE_DAYS[stage];
			const next = t + between(min, max) * speed * DAY;
			if (next > now) break;
			t = next;
			const advance = Math.min(0.95, ADVANCE[stage] * owner.skill * segmentBoost);
			if (rnd() > advance) {
				status = "DECLINED";
				endAt = new Date(t);
				events.push({ toStage: STAGES[stage], toStatus: "DECLINED", createdAt: endAt });
				break;
			}
			if (stage === STAGES.length - 1) {
				status = "WON";
				endAt = new Date(t);
				events.push({ toStage: STAGES[stage], toStatus: "WON", createdAt: endAt });
				break;
			}
			stage++;
			events.push({ toStage: STAGES[stage], toStatus: "OPEN", createdAt: new Date(t) });
			if (STAGES[stage] === "PRESENTATION") meetingAt = new Date(t + DAY);
		}
		if (status === "OPEN" && rnd() < 0.06) status = "STAND_BY";
		const stageEntered = [...events].reverse().find((e) => e.toStatus === "OPEN")?.createdAt ?? createdAt;
		const expected = new Date();
		expected.setUTCDate(1);
		expected.setUTCMonth(expected.getUTCMonth() + Math.floor(rnd() * 4));
		const meetingChannel: MeetingChannel | null = rnd() < 0.62 ? "ONLINE" : rnd() < 0.9 ? "IN_PERSON" : null;
		const meetingHeld = meetingAt && meetingAt.getTime() < now && rnd() < 0.86;

		const deal = await prisma.deal.create({
			data: {
				importRef: `demo-${i}`,
				companyId: company.id,
				serviceId: service.id,
				contactId: company.contacts[0]?.id,
				ownerId: owner.id,
				stage: STAGES[stage],
				status,
				temperature: pick<Temperature>(["HOT", "WARM", "WARM", "COLD"]),
				source: channel.source,
				pricing,
				amount,
				createdAt,
				stageChangedAt: stageEntered,
				lastStatusAt: endAt ?? stageEntered,
				lastContactAt: new Date(Math.min(now, (endAt ?? new Date(now)).getTime() - between(0, 9) * DAY)),
				wonAt: status === "WON" ? endAt : null,
				closedAt: endAt,
				meetingAt,
				declineReason: status === "DECLINED" ? pick(REASONS) : null,
				expectedMonth: status === "OPEN" || status === "STAND_BY" ? expected : null,
				stageEvents: { create: events.map((e) => ({ ...e, userId: owner.id })) },
				...(channel.touch && {
					touches: { create: { companyId: company.id, ...channel.touch, campaign: "exemplo", createdAt } },
				}),
				activities: {
					create: [
						...(meetingAt
							? [
									{
										type: "MEETING" as const,
										title: "Apresentação",
										dueAt: meetingAt,
										completedAt: meetingHeld ? meetingAt : null,
										meetingChannel,
										meetingKind: "PRESENTATION" as const,
										// Cerca de 1 em 7 reuniões teve a data trocada (sem mexer na sequência aleatória)
										rescheduledCount: Math.floor(meetingAt.getTime() / 3_600_000) % 7 === 0 ? 1 : 0,
										durationMin: 60,
										authorId: owner.id,
										assigneeId: owner.id,
										createdAt: new Date(meetingAt.getTime() - 3 * DAY),
									},
								]
							: []),
						...(status === "OPEN"
							? [
									{
										type: "TASK" as const,
										title: "Retomar contato",
										dueAt: new Date(now + between(-3, 7) * DAY),
										authorId: owner.id,
										assigneeId: owner.id,
									},
								]
							: []),
					],
				},
			},
		});
		if (status === "WON" && endAt) {
			const prev = firstWin.get(company.id);
			if (!prev || endAt < prev) firstWin.set(company.id, endAt);
		}
		created += deal ? 1 : 0;
	}

	// Clientes: empresas com ganho viram carteira, com saúde variada
	const healths = ["HEALTHY", "HEALTHY", "ADEQUATE_USE", "ATTENTION", "AT_RISK"] as const;
	for (const [companyId, since] of firstWin) {
		await prisma.company.update({
			where: { id: companyId },
			data: { customerSince: since, health: pick([...healths]), healthUpdatedAt: new Date(now - between(1, 40) * DAY) },
		});
	}

	// Metas: equipe e executivos, em R$ e em quantidade, para o ano anterior, o atual e o próximo
	const won = await prisma.deal.findMany({
		where: { importRef: { startsWith: "demo-" }, status: "WON" },
		select: { amount: true },
	});
	const avgTicket = won.length ? won.reduce((a, d) => a + Number(d.amount), 0) / won.length : 80_000;
	const year = new Date().getUTCFullYear();
	for (const y of [year - 1, year, year + 1]) {
		for (let m = 0; m < 12; m++) {
			const month = new Date(Date.UTC(y, m, 1));
			const count = (y === year - 1 ? 4 : 6) + (m % 3);
			const items = [
				{ userId: "", count, amount: Math.round((count * avgTicket) / 1000) * 1000 },
				...users.map((u) => ({
					userId: u.id,
					count: Math.max(1, Math.round(count / users.length)),
					amount: Math.round((count * avgTicket) / users.length / 1000) * 1000,
				})),
			];
			for (const item of items)
				await prisma.goal.upsert({
					where: { month_line_userId_serviceId: { month, line: "", userId: item.userId, serviceId: 0 } },
					create: { month, line: "", ...item },
					update: {},
				});
		}
	}
	await seedServiceGoals(prisma);
	console.info(`Histórico fictício: ${created} negócios em ${companies.length} empresas, ${users.length} executivos.`);
}

/** Metas fictícias por serviço (R$ e quantidade), a partir do que cada serviço vendeu no histórico. */
async function seedServiceGoals(prisma: PrismaClient) {
	if (await prisma.goal.findFirst({ where: { serviceId: { gt: 0 } } })) return;
	const won = await prisma.deal.findMany({
		where: { importRef: { startsWith: "demo-" }, status: "WON" },
		select: { serviceId: true, amount: true },
	});
	const year = new Date().getUTCFullYear();
	let created = 0;
	for (const serviceId of new Set(won.map((d) => d.serviceId))) {
		const list = won.filter((d) => d.serviceId === serviceId);
		// O histórico cobre dois anos: meta mensal = média mensal vendida + 15%
		const monthlyAmount = Math.round(((list.reduce((a, d) => a + Number(d.amount), 0) / 24) * 1.15) / 1000) * 1000;
		const monthlyCount = list.length / 24;
		for (const y of [year - 1, year, year + 1])
			for (let m = 0; m < 12; m++) {
				const count = Math.round(monthlyCount * (m + 1)) - Math.round(monthlyCount * m);
				await prisma.goal.create({
					data: {
						month: new Date(Date.UTC(y, m, 1)),
						serviceId,
						amount: monthlyAmount,
						count: count || null,
					},
				});
				created++;
			}
	}
	console.info(`Metas fictícias por serviço: ${created}.`);
}
