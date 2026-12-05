import { env } from "../../config/env.js";
import { webUrl } from "../../config/env.js";
import { renderEmail, sendEmail } from "../../lib/mailer.js";
import { prisma } from "../../lib/prisma.js";
import { getMarker, getSettings, setMarker } from "../../lib/settings.js";
import { localWeekKey, zonedParts } from "../../lib/time.js";
import { MANAGER_ROLES } from "../../middlewares/auth.js";
import {
	AWAITING_SIGNATURE,
	CLOSED_CONTRACT_STAGES,
	CONTRACT_STAGE_LABELS,
	daysIn,
} from "../contracts/contracts.rules.js";
import { NO_CONTACT_DAYS } from "../dashboard/metrics.js";
import { notify } from "../notifications/notifications.service.js";

const DAY = 24 * 60 * 60 * 1000;
const money = (value: number) =>
	value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

type Item = { label: string; detail?: string; href?: string };
export type ReportSection = { title: string; items: Item[]; empty: string };
export type WeeklyReport = { userId: string; name: string; email: string; title: string; sections: ReportSection[] };

/**
 * Relatório semanal por responsável (T21). Gestores, diretoria e jurídico veem os contratos de todos
 * (ex.: pendentes de assinatura para o Marcos); executivos veem a própria carteira.
 */
export async function buildWeeklyReport(userId: string, now = new Date()): Promise<WeeklyReport> {
	const user = await prisma.user.findUniqueOrThrow({
		where: { id: userId },
		select: { id: true, name: true, email: true, role: true },
	});
	const seesAll = MANAGER_ROLES.includes(user.role) || user.role === "LEGAL";
	const weekAgo = new Date(now.getTime() - 7 * DAY);
	const settings = await getSettings();

	const [signature, stalledContracts, overdue, sentProposals, idleDeals, wonWeek, createdWeek] = await Promise.all([
		prisma.contract.findMany({
			where: { stage: { in: AWAITING_SIGNATURE }, ...(seesAll ? {} : { ownerId: user.id }) },
			select: {
				id: true,
				stage: true,
				stageChangedAt: true,
				company: { select: { name: true } },
				owner: { select: { name: true } },
			},
			orderBy: { stageChangedAt: "asc" },
		}),
		prisma.contract.findMany({
			where: {
				stage: { notIn: [...CLOSED_CONTRACT_STAGES, ...AWAITING_SIGNATURE] },
				stageChangedAt: { lt: new Date(now.getTime() - settings.contractAttentionDays * DAY) },
				...(seesAll ? {} : { OR: [{ ownerId: user.id }, { legalId: user.id }] }),
			},
			select: { id: true, stage: true, stageChangedAt: true, company: { select: { name: true } } },
			orderBy: { stageChangedAt: "asc" },
		}),
		prisma.activity.findMany({
			where: { assigneeId: user.id, completedAt: null, dueAt: { lt: now } },
			select: { title: true, dueAt: true, dealId: true, deal: { select: { company: { select: { name: true } } } } },
			orderBy: { dueAt: "asc" },
			take: 20,
		}),
		prisma.proposal.findMany({
			where: {
				status: "SENT",
				sentAt: { lt: new Date(now.getTime() - settings.proposalNoResponseDays * DAY) },
				deal: { status: "OPEN", ownerId: user.id },
			},
			select: {
				version: true,
				sentAt: true,
				validUntil: true,
				dealId: true,
				deal: { select: { company: { select: { name: true } }, service: { select: { name: true } } } },
			},
			orderBy: { sentAt: "asc" },
		}),
		prisma.deal.findMany({
			where: {
				status: "OPEN",
				ownerId: user.id,
				OR: [
					{ lastContactAt: { lt: new Date(now.getTime() - NO_CONTACT_DAYS * DAY) } },
					{ lastContactAt: null, createdAt: { lt: new Date(now.getTime() - NO_CONTACT_DAYS * DAY) } },
				],
			},
			select: {
				id: true,
				lastContactAt: true,
				createdAt: true,
				company: { select: { name: true } },
				service: { select: { name: true } },
			},
			take: 20,
		}),
		prisma.deal.findMany({
			where: { status: "WON", wonAt: { gte: weekAgo, lt: now }, ...(seesAll ? {} : { ownerId: user.id }) },
			select: { amount: true },
		}),
		prisma.deal.count({ where: { createdAt: { gte: weekAgo, lt: now }, ...(seesAll ? {} : { ownerId: user.id }) } }),
	]);

	const contractLink = (id: number) => webUrl(`/contratos?id=${id}`);
	const dealLink = (id: number) => webUrl(`/negocios/${id}`);
	const sections: ReportSection[] = [
		{
			title: "Resumo da semana",
			empty: "",
			items: [
				{
					label: "Negócios ganhos",
					detail: `${wonWeek.length} · ${money(wonWeek.reduce((a, d) => a + Number(d.amount), 0))}`,
				},
				{ label: "Negócios criados", detail: String(createdWeek) },
			],
		},
		{
			title: `Contratos pendentes de assinatura (${signature.length})`,
			empty: "Nenhum contrato aguardando assinatura.",
			items: signature.map((c) => ({
				label: c.company.name,
				detail: `${CONTRACT_STAGE_LABELS[c.stage]} há ${daysIn(c.stageChangedAt, now)} dias${seesAll && c.owner ? ` · ${c.owner.name}` : ""}`,
				href: contractLink(c.id),
			})),
		},
		{
			title: `Contratos parados (${stalledContracts.length})`,
			empty: "Nenhum contrato parado.",
			items: stalledContracts.map((c) => ({
				label: c.company.name,
				detail: `${CONTRACT_STAGE_LABELS[c.stage]} há ${daysIn(c.stageChangedAt, now)} dias`,
				href: contractLink(c.id),
			})),
		},
		{
			title: `Propostas sem resposta (${sentProposals.length})`,
			empty: "Nenhuma proposta esperando resposta.",
			items: sentProposals.map((p) => ({
				label: `${p.deal.company.name} · ${p.deal.service.name}`,
				detail: `v${p.version} enviada há ${p.sentAt ? daysIn(p.sentAt, now) : "?"} dias`,
				href: dealLink(p.dealId),
			})),
		},
		{
			title: `Tarefas atrasadas (${overdue.length})`,
			empty: "Nenhuma tarefa atrasada.",
			items: overdue.map((t) => ({
				label: t.title ?? "Tarefa",
				detail: `${t.deal.company.name}${t.dueAt ? ` · venceu há ${daysIn(t.dueAt, now)} dias` : ""}`,
				href: dealLink(t.dealId),
			})),
		},
		{
			title: `Negócios sem contato há ${NO_CONTACT_DAYS}+ dias (${idleDeals.length})`,
			empty: "Toda a carteira com contato recente.",
			items: idleDeals.map((d) => ({
				label: `${d.company.name} · ${d.service.name}`,
				detail: `${daysIn(d.lastContactAt ?? d.createdAt, now)} dias`,
				href: dealLink(d.id),
			})),
		},
	];
	return {
		userId: user.id,
		name: user.name,
		email: user.email,
		title: `Relatório semanal de ${user.name.split(" ")[0]}`,
		sections,
	};
}

export function renderWeeklyReport(report: WeeklyReport) {
	return renderEmail({
		title: report.title,
		paragraphs: ["Resumo da sua carteira para começar a semana."],
		items: report.sections.flatMap((section) => [
			{ label: section.title },
			...(section.items.length ? section.items : section.empty ? [{ label: section.empty }] : []),
		]),
		cta: { label: "Abrir o CRM", href: webUrl("/") },
	});
}

export async function sendWeeklyReports(now = new Date()) {
	const users = await prisma.user.findMany({ where: { active: true }, select: { id: true } });
	let sent = 0;
	for (const { id } of users) {
		const report = await buildWeeklyReport(id, now);
		const delivered = await sendEmail(report.email, report.title, renderWeeklyReport(report));
		if (delivered) sent++;
		await notify([id], {
			type: "WEEKLY_REPORT",
			title: report.title,
			body: "Veja o resumo em Início › Relatório semanal",
			link: "/relatorio",
		});
	}
	return { users: users.length, emailed: sent };
}

/** Roda a cada minuto; envia na segunda-feira a partir das 00h01 (fuso do time), uma vez por semana. */
export async function weeklyReportJob(now = new Date()) {
	const settings = await getSettings();
	if (!settings.weeklyReportEnabled) return;
	const p = zonedParts(now, env.APP_TIMEZONE);
	if (p.weekday !== 1 || (p.hour === 0 && p.minute < 1)) return;
	const week = localWeekKey(now, env.APP_TIMEZONE);
	if ((await getMarker("weeklyReport:lastWeek")) === week) return;
	await setMarker("weeklyReport:lastWeek", week);
	await sendWeeklyReports(now);
}
