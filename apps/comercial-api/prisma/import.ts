import "dotenv/config";
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { type Prisma, PrismaClient } from "../generated/prisma/index.js";
import { type Pricing, computeAmount } from "../src/modules/catalog/pricing.js";
import { stageFromSheet } from "../src/modules/contracts/contracts.rules.js";
import {
	OTHER_SERVICE,
	cellDate,
	cellNumber,
	cellText,
	columnIndex,
	findHeader,
	mapFarol,
	mapSaleStatus,
	mapService,
	matchUser,
	normalize,
	parseExpectedMonth,
} from "../src/modules/imports/sheet-mapping.js";

/**
 * Importa a planilha CONTROLE COMERCIAL (.xlsx) para o CRM comercial.
 *   npm run comercial:db:import -- planilha.xlsx                 → só mostra o que faria (nada é gravado)
 *   npm run comercial:db:import -- planilha.xlsx --aplicar       → grava
 *   --ano 2026                                                  → ano do "mês previsto" escrito por extenso (padrão: ano atual)
 *   --partes empresas,negocios,contratos,prospeccao,carteira,eventos → escolhe o que importar (padrão: tudo)
 *
 * Abas lidas: LEADS, CLIENTES e SDR (empresas e contatos; SDR também vira a fila de prospecção e
 * CLIENTES marca a carteira); FEIRAS E EVENTOS (agenda de eventos); RENEGOCIAÇÃO, RECOVERY, LAUDOS E BROKER, SISTEMA,
 * EXPANSÃO, B.I. + CUSTOMIZAÇÃO, GFI e OUTROS (negócios); ASSINATURA DE CONTRATOS (esteira de contratos).
 * A aba RE PATRIMONIAL fica de fora. Reimportar não duplica: cada linha ganha uma chave.
 * A planilha tem dados pessoais: guarde-a fora do repositório.
 */

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const file = args.find((a) => a.endsWith(".xlsx"));
const apply = args.includes("--aplicar");
const yearArg = args.indexOf("--ano");
const defaultYear = yearArg >= 0 ? Number(args[yearArg + 1]) : new Date().getFullYear();
const partsArg = args.indexOf("--partes");
const parts = new Set(
	partsArg >= 0
		? args[partsArg + 1].split(",")
		: ["empresas", "negocios", "contratos", "prospeccao", "carteira", "eventos"],
);

const COMPANY_TABS = ["LEADS", "CLIENTES", "SDR"];
const DEAL_TABS = [
	"RENEGOCIAÇÃO",
	"RECOVERY",
	"LAUDOS E BROKER",
	"SISTEMA",
	"EXPANSÃO",
	"B.I. + CUSTOMIZAÇÃO",
	"GFI - GOVERNANÇA FINANCEIRA IMO",
	"OUTROS",
];
const CONTRACT_TAB = "ASSINATURA DE CONTRATOS";

const report = {
	companiesCreated: 0,
	contactsCreated: 0,
	dealsCreated: 0,
	dealsUpdated: 0,
	contractsCreated: 0,
	contractsUpdated: 0,
	prospectsCreated: 0,
	prospectsUpdated: 0,
	customersMarked: 0,
	eventsCreated: 0,
	eventsUpdated: 0,
	skipped: 0,
	unknownUsers: new Map<string, number>(),
	otherServices: new Map<string, number>(),
};

const hash = (...parts: string[]) =>
	createHash("sha1").update(parts.map(normalize).join("|")).digest("hex").slice(0, 20);

function sheetRows(ws: ExcelJS.Worksheet) {
	const rows: unknown[][] = [];
	ws.eachRow({ includeEmpty: true }, (row, number) => {
		const values = Array.isArray(row.values) ? row.values.slice(1) : [];
		rows[number - 1] = Array.from(values, (v) => v);
	});
	return Array.from(rows, (r) => r ?? []);
}

function tab(wb: ExcelJS.Workbook, name: string) {
	return wb.worksheets.find((w) => normalize(w.name) === normalize(name)) ?? null;
}

let usersCache: { id: string; name: string }[] = [];
function owner(typed: string) {
	if (!typed) return null;
	const user = matchUser(typed, usersCache);
	const first = normalize(typed).split(/[\s/,(-]+/)[0];
	if (!user && first && !first.includes("@")) report.unknownUsers.set(first, (report.unknownUsers.get(first) ?? 0) + 1);
	return user?.id ?? null;
}

const companyCache = new Map<string, number>();
async function companyId(
	name: string,
	extra: { segment?: string; contractsQty?: number | null; isFranchisee?: boolean; ownerId?: string | null },
) {
	const key = normalize(name);
	const cached = companyCache.get(key);
	if (cached) return cached;
	const all = await prisma.company.findMany({ select: { id: true, name: true } });
	for (const c of all) companyCache.set(normalize(c.name), c.id);
	const found = companyCache.get(key);
	if (found) return found;
	report.companiesCreated++;
	if (!apply) {
		const fake = -companyCache.size - 1;
		companyCache.set(key, fake);
		return fake;
	}
	const created = await prisma.company.create({
		data: {
			name: name.trim(),
			segment: extra.segment || null,
			contractsQty: extra.contractsQty ? Math.round(extra.contractsQty) : null,
			isFranchisee: extra.isFranchisee ?? false,
			ownerId: extra.ownerId ?? null,
		},
	});
	companyCache.set(key, created.id);
	return created.id;
}

async function importCompanies(wb: ExcelJS.Workbook) {
	for (const name of COMPANY_TABS) {
		const ws = tab(wb, name);
		if (!ws) continue;
		const rows = sheetRows(ws).map((r) => r.map(cellText));
		const h = findHeader(rows, ["Responsável", "Segmento"]);
		if (h < 0) continue;
		const header = rows[h];
		const col = {
			owner: columnIndex(header, "Executivo responsável", "Responsável"),
			company: columnIndex(header, "Cliente", "Empresa"),
			segment: columnIndex(header, "Segmento"),
			qty: columnIndex(header, "Qtde"),
			contact: columnIndex(header, "Nome"),
			phone: columnIndex(header, "Telefone"),
			email: columnIndex(header, "E-mail"),
		};
		for (const row of rows.slice(h + 1)) {
			const companyName = row[col.company];
			if (!companyName) continue;
			const id = await companyId(companyName, {
				segment: row[col.segment],
				contractsQty: cellNumber(row[col.qty]),
				ownerId: owner(row[col.owner]),
			});
			const contactName = col.contact >= 0 ? row[col.contact] : "";
			if (!contactName || id < 0) {
				if (contactName) report.contactsCreated++;
				continue;
			}
			const exists = await prisma.contact.findFirst({
				where: { companyId: id, name: { equals: contactName, mode: "insensitive" } },
			});
			if (exists) continue;
			report.contactsCreated++;
			if (apply) {
				const count = await prisma.contact.count({ where: { companyId: id } });
				await prisma.contact.create({
					data: {
						companyId: id,
						name: contactName,
						phone: row[col.phone] || null,
						email: row[col.email]?.includes("@") ? row[col.email] : null,
						isPrimary: count === 0,
					},
				});
			}
		}
	}
}

function pricingFor(model: string, value: number | null, qty: number | null, pct: number | null): Pricing {
	const feePercent = pct === null ? undefined : pct <= 1 ? Math.round(pct * 10000) / 100 : pct;
	switch (model) {
		case "SUCCESS_FEE":
		case "TIERED_PERCENT":
			return { baseValue: value ?? undefined, feePercent, contractsQty: qty ?? undefined };
		case "MINIMUM_PLUS_FEE":
			return { baseValue: value ?? undefined, feePercent };
		case "MONTHLY_PLUS_FEE":
		case "MONTHLY_BY_SCENARIO":
			return { monthlyValue: value ?? undefined, months: 12 };
		case "SETUP_MONTHLY_TERM":
			return { monthlyValue: value ?? undefined, months: 12 };
		case "UNIT_PRICE":
			return qty && value
				? { unitsQty: qty, unitPrice: Math.round((value / qty) * 100) / 100 }
				: { unitsQty: 1, unitPrice: value ?? undefined };
		default:
			return { fixedValue: value ?? undefined };
	}
}

async function importDeals(wb: ExcelJS.Workbook) {
	const services = await prisma.service.findMany({
		select: { id: true, name: true, pricingModel: true, defaultPricing: true },
	});
	const byName = new Map(services.map((s) => [s.name, s]));
	for (const name of DEAL_TABS) {
		const ws = tab(wb, name);
		if (!ws) continue;
		const raw = sheetRows(ws);
		const rows = raw.map((r) => r.map(cellText));
		const h = findHeader(rows, ["Cliente", "Status da venda"]);
		if (h < 0) continue;
		const header = rows[h];
		const col = {
			month: columnIndex(header, "Mês previsto"),
			company: columnIndex(header, "Cliente"),
			segment: columnIndex(header, "Segmento"),
			owner: columnIndex(header, "Comercial responsável"),
			type: columnIndex(header, "Tipo de serviço"),
			value: columnIndex(header, "Valor"),
			qty: columnIndex(header, "Qtde", "Quantidade", "Volume"),
			pct: header.findIndex((c) => /%|fee|sf\b/i.test(c)),
			assumptions: columnIndex(header, "Premissas"),
			farol: columnIndex(header, "Farol"),
			status: columnIndex(header, "Status da venda"),
			notes: columnIndex(header, "Observações", "Panorama"),
			franchisee: columnIndex(header, "Franqueado"),
			meeting: columnIndex(header, "Data da reunião"),
			proposal: columnIndex(header, "Data do envio da proposta"),
			followUp: columnIndex(header, "Data do FUP"),
			base: columnIndex(header, "Data do recebimento"),
			kickoff: columnIndex(header, "Data do kickoff"),
			sale: columnIndex(header, "Data da venda"),
		};
		const seen = new Map<string, number>();
		for (const [i, row] of rows.slice(h + 1).entries()) {
			const companyName = row[col.company];
			const statusText = row[col.status];
			if (!companyName || !statusText) continue;
			const typed = row[col.type] ?? "";
			const serviceName = mapService(typed, name);
			if (serviceName === OTHER_SERVICE) report.otherServices.set(typed, (report.otherServices.get(typed) ?? 0) + 1);
			const service = byName.get(serviceName);
			if (!service) {
				report.skipped++;
				continue;
			}
			const rawRow = raw[h + 1 + i];
			const base = normalize(`${name}|${companyName}|${typed}`);
			const n = (seen.get(base) ?? 0) + 1;
			seen.set(base, n);
			const importRef = `planilha:${hash(base, String(n))}`;
			const { stage, status } = mapSaleStatus(statusText);
			const ownerId = owner(row[col.owner]);
			const yearInStatus = statusText.match(/20\d\d/);
			const expectedMonth =
				parseExpectedMonth(rawRow[col.month], defaultYear) ??
				(yearInStatus ? new Date(Date.UTC(Number(yearInStatus[0]), 11, 1)) : null);
			const value = cellNumber(rawRow[col.value]);
			const qty = col.qty >= 0 ? cellNumber(rawRow[col.qty]) : null;
			const pct = col.pct >= 0 && col.pct !== col.value ? cellNumber(rawRow[col.pct]) : null;
			// Campos que a planilha não traz ficam com os valores padrão do serviço (ex.: % de fee)
			const fromSheet = Object.fromEntries(
				Object.entries(pricingFor(service.pricingModel, value, qty, pct)).filter(([, v]) => v !== undefined),
			);
			const pricing = { ...(service.defaultPricing as Pricing), ...fromSheet } as Pricing;
			const date = (index: number) => (index >= 0 ? cellDate(rawRow[index]) : null);
			const assumptions = [
				row[col.assumptions],
				serviceName === OTHER_SERVICE || normalize(typed) !== normalize(serviceName)
					? `Tipo na planilha: ${typed}`
					: "",
				fromSheet.months === 12 ? "Vigência de 12 meses assumida na importação" : "",
			]
				.filter(Boolean)
				.join("\n");
			const now = new Date();
			const wonAt = status === "WON" ? (date(col.sale) ?? expectedMonth ?? now) : null;
			const data = {
				stage,
				status,
				temperature: mapFarol(row[col.farol]),
				expectedMonth,
				assumptions: assumptions || null,
				pricing: pricing as Prisma.InputJsonValue,
				amount: computeAmount(service.pricingModel, pricing),
				ownerId,
				declineReason: status === "DECLINED" ? ("OTHER" as const) : null,
				declineNote: status === "DECLINED" ? row[col.notes] || "Declinado (importado da planilha)" : null,
				meetingAt: date(col.meeting),
				proposalSentAt: date(col.proposal),
				lastFollowUpAt: date(col.followUp),
				baseReceivedAt: date(col.base),
				kickoffAt: date(col.kickoff),
				wonAt,
				closedAt: status === "WON" || status === "DECLINED" ? (wonAt ?? now) : null,
				source: `Planilha (${name})`,
			};
			const existing = await prisma.deal.findUnique({ where: { importRef }, select: { id: true } });
			if (existing) report.dealsUpdated++;
			else report.dealsCreated++;
			const cid = await companyId(companyName, {
				segment: row[col.segment],
				isFranchisee: normalize(row[col.franchisee]).startsWith("sim"),
				ownerId,
			});
			if (!apply) continue;
			if (existing) {
				await prisma.deal.update({ where: { id: existing.id }, data });
				continue;
			}
			await prisma.deal.create({
				data: {
					...data,
					importRef,
					companyId: cid,
					serviceId: service.id,
					stageEvents: { create: { toStage: stage, toStatus: status } },
					activities: {
						create: [
							{ type: "SYSTEM", title: `Importado da planilha (aba ${name})`, completedAt: now },
							...(row[col.notes]
								? [{ type: "NOTE" as const, title: "Observações da planilha", body: row[col.notes], completedAt: now }]
								: []),
						],
					},
				},
			});
		}
	}
}

function platformName(text: string) {
	const t = normalize(text);
	if (!t || t === "-" || t.startsWith("nao")) return null;
	if (t === "cliente") return "Plataforma do cliente";
	if (t === "locx") return "Plataforma da LocX";
	return text.trim();
}

async function importContracts(wb: ExcelJS.Workbook) {
	const ws = tab(wb, CONTRACT_TAB);
	if (!ws) return;
	const raw = sheetRows(ws);
	const rows = raw.map((r) => r.map(cellText));
	const h = findHeader(rows, ["Cliente", "Status", "Tipo do documento"]);
	if (h < 0) return;
	const header = rows[h];
	const col = {
		company: columnIndex(header, "Cliente"),
		segment: columnIndex(header, "Segmento"),
		docType: columnIndex(header, "Tipo do documento"),
		solution: columnIndex(header, "Tipo da solução"),
		owner: columnIndex(header, "Contato comercial"),
		status: header.findIndex((c) => normalize(c) === "status"),
		detail: columnIndex(header, "Status detalhado"),
		platform: columnIndex(header, "Plataforma"),
		included: columnIndex(header, "Data da inl", "Data da incl"),
		lastStatus: columnIndex(header, "Data do último status"),
		notes: columnIndex(header, "Observações"),
		registered: columnIndex(header, "Cadastrado no LocX"),
		subject: columnIndex(header, "Assunto do e"),
	};
	const seen = new Map<string, number>();
	for (const [i, row] of rows.slice(h + 1).entries()) {
		const companyName = row[col.company];
		const statusText = row[col.status];
		if (!companyName || !statusText) continue;
		const rawRow = raw[h + 1 + i];
		const stage = stageFromSheet(statusText, row[col.detail]) ?? "INITIAL_REVIEW";
		const base = normalize(`${companyName}|${row[col.docType]}|${row[col.solution]}`);
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		const externalRef = `planilha:${hash(base, String(n))}`;
		const included = cellDate(rawRow[col.included]);
		const lastStatus = cellDate(rawRow[col.lastStatus]) ?? included ?? new Date();
		const data = {
			documentType: row[col.docType] || "Contrato",
			solution: row[col.solution] || null,
			stage,
			statusDetail: row[col.detail] || null,
			platform: platformName(row[col.platform]),
			stageChangedAt: lastStatus,
			signedAt: stage === "SIGNED" ? lastStatus : null,
			registeredInLocxRe: normalize(row[col.registered]).startsWith("sim"),
			notes:
				[row[col.notes], col.subject >= 0 && row[col.subject] ? `Assunto do e-mail: ${row[col.subject]}` : ""]
					.filter(Boolean)
					.join("\n") || null,
			ownerId: owner(row[col.owner]),
		};
		const existing = await prisma.contract.findUnique({ where: { externalRef }, select: { id: true } });
		if (existing) report.contractsUpdated++;
		else report.contractsCreated++;
		const cid = await companyId(companyName, { segment: row[col.segment] });
		if (!apply) continue;
		if (existing) await prisma.contract.update({ where: { id: existing.id }, data });
		else
			await prisma.contract.create({
				data: {
					...data,
					externalRef,
					companyId: cid,
					createdAt: included ?? undefined,
					events: { create: { toStage: stage, note: "Importado da planilha de assinaturas", createdAt: lastStatus } },
				},
			});
	}
}

/** Aba SDR: cada linha vira um prospect da fila de prospecção. */
async function importProspects(wb: ExcelJS.Workbook) {
	const ws = tab(wb, "SDR");
	if (!ws) return;
	const rows = sheetRows(ws).map((r) => r.map(cellText));
	const h = findHeader(rows, ["Responsável", "Cliente"]);
	if (h < 0) return;
	const header = rows[h];
	const col = {
		owner: columnIndex(header, "Responsável"),
		executive: columnIndex(header, "Executivo responsável"),
		company: columnIndex(header, "Cliente", "Empresa"),
		segment: columnIndex(header, "Segmento"),
		qty: columnIndex(header, "Qtde"),
		contact: columnIndex(header, "Nome"),
		status: columnIndex(header, "Status"),
		category: columnIndex(header, "Categoria"),
		notes: columnIndex(header, "Obs"),
	};
	const seen = new Map<string, number>();
	for (const row of rows.slice(h + 1)) {
		const companyName = row[col.company];
		if (!companyName) continue;
		const base = hash("sdr", companyName, row[col.contact] ?? "");
		const n = (seen.get(base) ?? 0) + 1;
		seen.set(base, n);
		const importRef = `sdr:${base}:${n}`;
		const cid = await companyId(companyName, {
			segment: row[col.segment],
			contractsQty: cellNumber(row[col.qty]),
		});
		const statusText = normalize(row[col.status] ?? "");
		const status = statusText.includes("negocia")
			? "QUALIFIED"
			: statusText.includes("contato")
				? "CONTACTING"
				: statusText.includes("descart") || statusText.includes("sem interesse")
					? "DISCARDED"
					: "NEW";
		// A coluna "Categoria" da planilha costuma trazer o histórico de contatos: vai para as observações
		const category = row[col.category] && row[col.category].length <= 40 ? row[col.category] : null;
		const notes = [category ? "" : row[col.category], row[col.notes]].filter(Boolean).join("\n\n") || null;
		const exists = await prisma.prospect.findUnique({ where: { importRef }, select: { id: true } });
		if (exists) report.prospectsUpdated++;
		else report.prospectsCreated++;
		if (!apply || cid < 0) continue;
		const contact = row[col.contact]
			? await prisma.contact.findFirst({
					where: { companyId: cid, name: { equals: row[col.contact], mode: "insensitive" } },
					select: { id: true },
				})
			: null;
		const data = {
			companyId: cid,
			contactId: contact?.id ?? null,
			ownerId: owner(row[col.owner]),
			executiveId: owner(row[col.executive]),
			category,
			source: "Planilha SDR",
			status: status as "NEW" | "CONTACTING" | "QUALIFIED" | "DISCARDED",
			notes,
		};
		await prisma.prospect.upsert({ where: { importRef }, create: { ...data, importRef }, update: data });
	}
}

/** Aba CLIENTES: marca as empresas como clientes da carteira (Inativo vira "Cancelado"). */
async function importCustomers(wb: ExcelJS.Workbook) {
	const ws = tab(wb, "CLIENTES");
	if (!ws) return;
	const rows = sheetRows(ws).map((r) => r.map(cellText));
	const h = findHeader(rows, ["Responsável", "Empresa"]);
	if (h < 0) return;
	const header = rows[h];
	const col = {
		owner: columnIndex(header, "Responsável"),
		company: columnIndex(header, "Empresa", "Cliente"),
		segment: columnIndex(header, "Segmento"),
		status: columnIndex(header, "Status"),
		notes: columnIndex(header, "Observações", "Obs"),
	};
	const now = new Date();
	for (const row of rows.slice(h + 1)) {
		const companyName = row[col.company];
		if (!companyName) continue;
		const cid = await companyId(companyName, { segment: row[col.segment], ownerId: owner(row[col.owner]) });
		report.customersMarked++;
		if (!apply || cid < 0) continue;
		const company = await prisma.company.findUnique({
			where: { id: cid },
			select: { customerSince: true, health: true, healthAction: true, ownerId: true },
		});
		const inactive = normalize(row[col.status] ?? "").startsWith("inativ");
		await prisma.company.update({
			where: { id: cid },
			data: {
				customerSince: company?.customerSince ?? now,
				health: inactive ? "CANCELED" : (company?.health ?? "HEALTHY"),
				healthUpdatedAt: company?.health ? undefined : now,
				healthAction: company?.healthAction ?? (row[col.notes] || null),
				ownerId: company?.ownerId ?? owner(row[col.owner]),
			},
		});
	}
}

/** Aba FEIRAS E EVENTOS: agenda de eventos com custos (passagem e hotel). */
async function importEvents(wb: ExcelJS.Workbook) {
	const ws = tab(wb, "FEIRAS E EVENTOS");
	if (!ws) return;
	const raw = sheetRows(ws);
	const rows = raw.map((r) => r.map(cellText));
	const h = findHeader(rows, ["Data", "Estado"]);
	if (h < 0) return;
	const header = rows[h];
	const col = {
		date: columnIndex(header, "Data"),
		visit: columnIndex(header, "Visita"),
		name: columnIndex(header, "Feiras e eventos", "Evento"),
		state: columnIndex(header, "Estado"),
		kind: columnIndex(header, "Tipo"),
		segment: columnIndex(header, "Segmento"),
		site: columnIndex(header, "Site"),
		value: columnIndex(header, "Valor"),
		schedule: columnIndex(header, "Horário"),
		team: columnIndex(header, "Equipe"),
		travel: columnIndex(header, "Passagem"),
		hotel: columnIndex(header, "Hotel"),
		notes: columnIndex(header, "Observação"),
	};
	for (const [i, row] of rows.slice(h + 1).entries()) {
		const name = row[col.name];
		if (!name) continue;
		const startsAt = cellDate(raw[h + 1 + i][col.date]);
		const importRef = `evento:${hash(name, startsAt?.toISOString().slice(0, 10) ?? "")}`;
		const exists = await prisma.event.findUnique({ where: { importRef }, select: { id: true } });
		if (exists) report.eventsUpdated++;
		else report.eventsCreated++;
		if (!apply) continue;
		const data = {
			name: name.slice(0, 200),
			startsAt,
			state: row[col.state]?.slice(0, 2) || null,
			kind: row[col.kind] || null,
			segment: row[col.segment] || null,
			site: row[col.site] || null,
			ticketInfo: row[col.value] || null,
			schedule: row[col.schedule] || null,
			team: row[col.team] || null,
			attending: normalize(row[col.visit] ?? "").startsWith("sim"),
			travelCost: cellNumber(row[col.travel]) ?? 0,
			hotelCost: cellNumber(row[col.hotel]) ?? 0,
			ticketCost: cellNumber(row[col.value]) ?? 0,
			notes: row[col.notes] || null,
		};
		await prisma.event.upsert({ where: { importRef }, create: { ...data, importRef }, update: data });
	}
}

async function main() {
	if (!file) {
		console.error("Informe o arquivo: npm run comercial:db:import -- planilha.xlsx [--aplicar] [--ano 2026]");
		process.exit(1);
	}
	const wb = new ExcelJS.Workbook();
	await wb.xlsx.readFile(file);
	usersCache = await prisma.user.findMany({ where: { active: true }, select: { id: true, name: true } });
	if (parts.has("empresas")) await importCompanies(wb);
	if (parts.has("negocios")) await importDeals(wb);
	if (parts.has("contratos")) await importContracts(wb);
	if (parts.has("prospeccao")) await importProspects(wb);
	if (parts.has("carteira")) await importCustomers(wb);
	if (parts.has("eventos")) await importEvents(wb);

	console.info(apply ? "\nImportação gravada:" : "\nSimulação (nada foi gravado; use --aplicar para gravar):");
	console.info(`  Empresas novas: ${report.companiesCreated}`);
	console.info(`  Contatos novos: ${report.contactsCreated}`);
	console.info(`  Negócios: ${report.dealsCreated} novos, ${report.dealsUpdated} atualizados`);
	console.info(`  Contratos: ${report.contractsCreated} novos, ${report.contractsUpdated} atualizados`);
	console.info(`  Prospecção (SDR): ${report.prospectsCreated} novos, ${report.prospectsUpdated} atualizados`);
	console.info(`  Clientes da carteira marcados: ${report.customersMarked}`);
	console.info(`  Feiras e eventos: ${report.eventsCreated} novos, ${report.eventsUpdated} atualizados`);
	if (report.skipped) console.info(`  Linhas ignoradas: ${report.skipped}`);
	if (report.otherServices.size)
		console.info(
			`  Tipos de serviço que foram para "${OTHER_SERVICE}": ${[...report.otherServices.keys()].map((k) => k.slice(0, 40)).join("; ")}`,
		);
	if (report.unknownUsers.size) {
		console.info(
			"  Responsáveis sem usuário no CRM, pelo primeiro nome (ficaram sem responsável; cadastre em Equipe e rode de novo):",
		);
		const list = [...report.unknownUsers].sort((a, b) => b[1] - a[1]);
		console.info(`    ${list.map(([name, count]) => `${name} (${count})`).join(", ")}`);
	}
}

main()
	.catch((error) => {
		console.error(error);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
