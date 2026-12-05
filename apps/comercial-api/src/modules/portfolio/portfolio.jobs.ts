import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { zonedParts } from "../../lib/time.js";
import { notify } from "../notifications/notifications.service.js";

const DAY = 24 * 60 * 60 * 1000;

/** Mês e dia (no fuso do time) daqui a `offset` dias. */
function monthDay(now: Date, offset: number) {
	const p = zonedParts(new Date(now.getTime() + offset * DAY), env.APP_TIMEZONE);
	return { month: p.month, day: p.day, year: p.year };
}

/**
 * Gatilhos por data (T28), uma vez por dia a partir das 8h:
 * - aniversário do contato (no dia e 3 dias antes) para o responsável pela empresa e pelos negócios em aberto;
 * - aniversário de parceria (data de assinatura do contrato) para o executivo do contrato e da carteira;
 * - próximo passo da carteira vencendo hoje.
 */
export async function dateTriggersJob(now = new Date()) {
	const local = zonedParts(now, env.APP_TIMEZONE);
	if (local.hour < 8) return;
	const today = monthDay(now, 0);
	const soon = monthDay(now, 3);

	// Aniversários de contato: a data de nascimento é só data (UTC)
	const contacts = await prisma.$queryRaw<
		{ id: number; name: string; companyId: number; month: number; day: number }[]
	>`
		SELECT "id", "name", "companyId",
			EXTRACT(MONTH FROM "birthday")::int AS "month", EXTRACT(DAY FROM "birthday")::int AS "day"
		FROM "Contact"
		WHERE "birthday" IS NOT NULL AND (
			(EXTRACT(MONTH FROM "birthday") = ${today.month} AND EXTRACT(DAY FROM "birthday") = ${today.day}) OR
			(EXTRACT(MONTH FROM "birthday") = ${soon.month} AND EXTRACT(DAY FROM "birthday") = ${soon.day})
		)`;
	for (const contact of contacts) {
		const isToday = contact.month === today.month && contact.day === today.day;
		const company = await prisma.company.findUnique({
			where: { id: contact.companyId },
			select: { name: true, ownerId: true, deals: { where: { status: "OPEN" }, select: { id: true, ownerId: true } } },
		});
		if (!company) continue;
		await notify([company.ownerId, ...company.deals.map((d) => d.ownerId)], {
			type: "BIRTHDAY",
			title: isToday
				? `Hoje é aniversário de ${contact.name} (${company.name})`
				: `Aniversário de ${contact.name} (${company.name}) em 3 dias`,
			body: "Boa hora para um contato de relacionamento.",
			dealId: company.deals[0]?.id ?? null,
			link: `/empresas/${contact.companyId}`,
			dedupeKey: `birthday:${contact.id}:${today.year}:${isToday ? "day" : "soon"}`,
		});
	}

	// Aniversário de parceria pela data de assinatura
	const contracts = await prisma.$queryRaw<{ id: number; companyId: number; ownerId: string | null; years: number }[]>`
		SELECT "id", "companyId", "ownerId", (${today.year} - EXTRACT(YEAR FROM "signedAt"))::int AS "years"
		FROM "Contract"
		WHERE "stage" = 'SIGNED' AND "signedAt" IS NOT NULL
			AND EXTRACT(MONTH FROM ("signedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${env.APP_TIMEZONE})) = ${today.month}
			AND EXTRACT(DAY FROM ("signedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${env.APP_TIMEZONE})) = ${today.day}
			AND EXTRACT(YEAR FROM "signedAt") < ${today.year}`;
	for (const contract of contracts) {
		const company = await prisma.company.findUnique({
			where: { id: contract.companyId },
			select: { name: true, ownerId: true },
		});
		if (!company) continue;
		await notify([contract.ownerId, company.ownerId], {
			type: "PARTNERSHIP_ANNIVERSARY",
			title: `${contract.years} ano(s) de parceria com ${company.name}`,
			body: "Data de assinatura do contrato. Ótimo momento para campanha, renovação ou novo serviço.",
			link: `/empresas/${contract.companyId}`,
			dedupeKey: `partnership:${contract.id}:${today.year}`,
		});
	}

	// Próximo passo da carteira para hoje
	const start = new Date(now.getTime() - DAY);
	const steps = await prisma.company.findMany({
		where: { nextStepAt: { gte: start, lte: now }, ownerId: { not: null } },
		select: { id: true, name: true, ownerId: true, nextStep: true, nextStepAt: true },
	});
	for (const company of steps) {
		await notify([company.ownerId], {
			type: "PORTFOLIO_NEXT_STEP",
			title: `Próximo passo da carteira: ${company.name}`,
			body: company.nextStep,
			link: `/carteira?empresa=${company.id}`,
			dedupeKey: `next-step:${company.id}:${company.nextStepAt?.toISOString()}`,
		});
	}
}
