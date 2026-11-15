import { PrismaClient } from "@prisma/client";
import { BLACK_FRIDAY_CAMPAIGN, planTagMigration } from "../src/modules/leads/tag-migration.js";

/**
 * Converte as tags do plano da reunião em campos próprios do lead:
 *   pedido:*         → Funcionalidades pedidas
 *   black-friday     → Campanha "Black Friday 2026"
 *   nutricao         → status Em nutrição
 *   indicacao-paulo  → Como chegou: indicação interna (Paulo)
 *
 *   npm run db:migrate-tags             → só mostra o que faria
 *   npm run db:migrate-tags -- --aplicar → grava no banco
 *
 * Rodar duas vezes não duplica: as tags convertidas são removidas.
 */

const prisma = new PrismaClient();

async function main() {
	const apply = process.argv.includes("--aplicar");
	console.info(apply ? "APLICANDO\n" : "SIMULAÇÃO (nada será gravado; use --aplicar)\n");

	const leads = await prisma.lead.findMany({
		where: { tags: { isEmpty: false } },
		select: {
			id: true,
			name: true,
			companyName: true,
			stage: true,
			status: true,
			tags: true,
			campaignId: true,
			requestedFeatures: true,
			howArrived: true,
		},
		orderBy: { id: "asc" },
	});

	let campaignId: number | null = null;
	let total = 0;
	for (const lead of leads) {
		const plan = planTagMigration(lead);
		if (!plan) continue;
		total++;
		console.info(`* #${lead.id} ${lead.companyName ?? lead.name}`);
		for (const c of plan.changes) console.info(`    ${c}`);
		if (!apply) continue;

		if (plan.setCampaign && campaignId === null) {
			const campaign = await prisma.campaign.upsert({
				where: { name: BLACK_FRIDAY_CAMPAIGN },
				create: { name: BLACK_FRIDAY_CAMPAIGN },
				update: {},
			});
			campaignId = campaign.id;
		}

		await prisma.$transaction(async (tx) => {
			await tx.lead.update({
				where: { id: lead.id },
				data: {
					tags: plan.tags,
					...(plan.requestedFeatures ? { requestedFeatures: plan.requestedFeatures } : {}),
					...(plan.setCampaign ? { campaignId } : {}),
					...(plan.internalReferral ?? {}),
					...(plan.toNurturing ? { status: "NURTURING", stageChangedAt: new Date() } : {}),
				},
			});
			if (plan.toNurturing) {
				await tx.stageEvent.create({
					data: {
						leadId: lead.id,
						fromStage: lead.stage,
						toStage: lead.stage,
						fromStatus: lead.status,
						toStatus: "NURTURING",
					},
				});
			}
			await tx.activity.create({
				data: { leadId: lead.id, type: "SYSTEM", title: `Tags convertidas em campos: ${plan.changes.join("; ")}` },
			});
		});
	}

	console.info(
		total === 0
			? "Nenhum lead com tags para converter."
			: apply
				? `\nPronto: ${total} lead(s) atualizados.`
				: `\n${total} lead(s) seriam atualizados. Confira e rode de novo com --aplicar.`,
	);
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
