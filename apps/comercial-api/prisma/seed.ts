import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { type DealStage, PrismaClient } from "../generated/prisma/index.js";
import { DEFAULT_SERVICES } from "../src/modules/catalog/catalog.defaults.js";
import { computeAmount, parsePricing } from "../src/modules/catalog/pricing.js";
import { DEFAULT_PLAYBOOK } from "../src/modules/playbook/playbook.defaults.js";

/**
 * Seed do CRM comercial.
 *   npm run comercial:db:seed                                   → catálogo de serviços (não altera o que já existe)
 *   npm run comercial:db:seed -- --admin email@locx.com.br "Nome" → cria o primeiro acesso (senha temporária na tela)
 *   npm run comercial:db:seed -- --exemplos                      → empresas e negócios fictícios para testar (banco vazio)
 */

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const args = process.argv.slice(2);

async function seedCatalog() {
	let created = 0;
	for (const [index, service] of DEFAULT_SERVICES.entries()) {
		const exists = await prisma.service.findUnique({ where: { name: service.name } });
		if (exists) continue;
		await prisma.service.create({
			data: {
				name: service.name,
				line: service.line,
				pricingModel: service.pricingModel,
				defaultPricing: service.defaultPricing as object,
				description: service.description ?? null,
				sortOrder: index,
			},
		});
		created++;
	}
	console.info(`Catálogo: ${created} serviço(s) criado(s), ${DEFAULT_SERVICES.length - created} já existia(m).`);
}

async function seedAdmin() {
	const at = args.indexOf("--admin");
	if (at === -1) {
		if ((await prisma.user.count()) === 0)
			console.info('Nenhum usuário ainda. Crie o primeiro com: npm run comercial:db:seed -- --admin email "Nome"');
		return;
	}
	const email = args[at + 1]?.trim().toLowerCase();
	const name = args[at + 2]?.trim();
	if (!email || !name || !email.includes("@")) throw new Error('Use: --admin email@locx.com.br "Nome Sobrenome"');
	// SEED_PASSWORD (opcional) fixa a senha e dispensa a troca no primeiro acesso: usado só na versão de teste online
	const fixed = process.env.SEED_PASSWORD;
	const password = fixed || randomBytes(9).toString("base64url");
	await prisma.user.upsert({
		where: { email },
		create: {
			email,
			name,
			role: "ADMIN",
			color: "#0288D1",
			passwordHash: await bcrypt.hash(password, 10),
			mustChangePassword: !fixed,
		},
		update: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: !fixed, active: true },
	});
	console.info(
		fixed
			? `Acesso de ${email} pronto, com a senha definida em SEED_PASSWORD.`
			: `Acesso de ${email} pronto. Senha temporária (troque no primeiro login): ${password}`,
	);
}

/** Dados fictícios, só para testar o fluxo. Nenhum dado real de cliente entra aqui. */
async function seedExamples() {
	if (!args.includes("--exemplos")) return;
	if ((await prisma.deal.count()) > 0) {
		console.info("Exemplos ignorados: o banco já tem negócios.");
		return;
	}
	const owner = await prisma.user.findFirst({ where: { active: true }, orderBy: { createdAt: "asc" } });
	if (!owner) throw new Error("Crie um usuário antes (--admin) para receber os negócios de exemplo.");
	const services = await prisma.service.findMany();
	const byName = (name: string) => {
		const service = services.find((s) => s.name === name);
		if (!service) throw new Error(`Serviço ${name} não encontrado`);
		return service;
	};
	const now = Date.now();
	const month = (offset: number) => {
		const d = new Date();
		return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
	};
	const examples: {
		company: string;
		segment: string;
		cnpj: string | null;
		contact: { name: string; phone: string | null; birthday: Date | null };
		deals: { service: string; stage: DealStage; pricing: Record<string, unknown>; expected: number }[];
	}[] = [
		{
			company: "Rede Exemplo Varejo",
			segment: "Varejo",
			cnpj: "11222333000181",
			contact: { name: "Contato Exemplo 1", phone: "11900000001", birthday: new Date("1985-03-10") },
			deals: [
				{ service: "Renegociação", stage: "PROPOSAL", pricing: { baseValue: 800_000, feePercent: 20 }, expected: 0 },
				{ service: "Recovery Audit", stage: "PRESENTATION", pricing: { baseValue: 300_000 }, expected: 1 },
			],
		},
		{
			company: "Farmácias Fictícias",
			segment: "Farmácia",
			cnpj: null,
			contact: { name: "Contato Exemplo 2", phone: null, birthday: null },
			deals: [{ service: "Sistema LocX RE", stage: "PRE_SERVICE", pricing: {}, expected: 2 }],
		},
		{
			company: "Banco Demonstração",
			segment: "Bancos",
			cnpj: "11444777000161",
			contact: { name: "Contato Exemplo 3", phone: "11900000003", birthday: new Date("1979-11-02") },
			deals: [
				{
					service: "Avaliação Imobiliária",
					stage: "NEW_LEAD",
					pricing: { unitsQty: 12, unitPrice: 3_500 },
					expected: 1,
				},
			],
		},
	];
	for (const example of examples) {
		const company = await prisma.company.create({
			data: {
				name: example.company,
				segment: example.segment,
				cnpj: example.cnpj,
				ownerId: owner.id,
				contacts: { create: { ...example.contact, isPrimary: true } },
			},
			include: { contacts: true },
		});
		for (const deal of example.deals) {
			const service = byName(deal.service);
			const pricing = parsePricing(service.pricingModel, { ...(service.defaultPricing as object), ...deal.pricing });
			await prisma.deal.create({
				data: {
					companyId: company.id,
					serviceId: service.id,
					contactId: company.contacts[0]?.id,
					ownerId: owner.id,
					stage: deal.stage,
					temperature: "WARM",
					expectedMonth: month(deal.expected),
					pricing,
					amount: computeAmount(service.pricingModel, pricing),
					stageChangedAt: new Date(now - 5 * DAY),
					createdAt: new Date(now - 20 * DAY),
					stageEvents: {
						create: [
							{ toStage: "NEW_LEAD", toStatus: "OPEN", userId: owner.id, createdAt: new Date(now - 20 * DAY) },
							...(deal.stage !== "NEW_LEAD"
								? [
										{
											toStage: deal.stage,
											toStatus: "OPEN" as const,
											userId: owner.id,
											createdAt: new Date(now - 5 * DAY),
										},
									]
								: []),
						],
					},
				},
			});
		}
	}
	console.info(`Exemplos: ${examples.length} empresas fictícias criadas.`);
}

async function seedPlaybook() {
	let created = 0;
	for (const [index, item] of DEFAULT_PLAYBOOK.entries()) {
		const exists = await prisma.playbookItem.findFirst({ where: { title: item.title } });
		if (exists) continue;
		await prisma.playbookItem.create({
			data: {
				kind: item.kind,
				title: item.title,
				body: item.body,
				line: item.line ?? null,
				stage: item.stage ?? null,
				sortOrder: index,
			},
		});
		created++;
	}
	console.info(`Playbook: ${created} item(ns) criado(s).`);
}

async function main() {
	await seedCatalog();
	await seedPlaybook();
	await seedAdmin();
	await seedExamples();
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
