import { Router } from "express";
import { z } from "zod";
import type { Prisma } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { requireManager } from "../../middlewares/auth.js";
import { isValidCnpj } from "../deals/stage-rules.js";

export const companiesRouter = Router();
export const contactsRouter = Router();

const optionalText = (max = 200) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => (v ? v : null));

const cnpjSchema = z
	.string()
	.trim()
	.nullish()
	.transform((v) => (v ? v.replace(/\D/g, "") : null))
	.refine((v) => v === null || isValidCnpj(v), "CNPJ inválido");

const companySchema = z.object({
	name: z.string({ required_error: "Nome da empresa é obrigatório" }).trim().min(1, "Nome da empresa é obrigatório"),
	legalName: optionalText(),
	cnpj: cnpjSchema,
	segment: optionalText(80),
	contractsQty: z.coerce.number().int().min(0).nullish(),
	isFranchisee: z.boolean().optional(),
	city: optionalText(80),
	state: optionalText(2),
	website: optionalText(),
	notes: optionalText(4000),
	ownerId: z.string().nullish(),
});

export const contactSchema = z.object({
	name: z.string({ required_error: "Nome do contato é obrigatório" }).trim().min(1, "Nome do contato é obrigatório"),
	jobTitle: optionalText(80),
	phone: optionalText(30),
	phone2: optionalText(30),
	phone3: optionalText(30),
	dataOrigin: optionalText(120),
	email: z
		.string()
		.trim()
		.toLowerCase()
		.email("E-mail inválido")
		.nullish()
		.or(z.literal("").transform(() => null)),
	birthday: z.coerce.date().nullish(),
	isPrimary: z.boolean().optional(),
});

companiesRouter.get("/", async (req, res) => {
	const search = String(req.query.search ?? "").trim();
	const digits = search.replace(/\D/g, "");
	const where: Prisma.CompanyWhereInput = search
		? {
				OR: [
					{ name: { contains: search, mode: "insensitive" } },
					{ legalName: { contains: search, mode: "insensitive" } },
					...(digits.length >= 3 ? [{ cnpj: { contains: digits } }] : []),
					{ contacts: { some: { name: { contains: search, mode: "insensitive" } } } },
				],
			}
		: {};
	if (req.query.ownerId) where.ownerId = String(req.query.ownerId);
	const companies = await prisma.company.findMany({
		where,
		orderBy: { name: "asc" },
		take: 500,
		include: {
			owner: { select: { id: true, name: true, color: true } },
			contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }], take: 1 },
			deals: { select: { status: true, amount: true } },
		},
	});
	return ok(
		res,
		companies.map(({ deals, contacts, ...c }) => ({
			...c,
			primaryContact: contacts[0] ?? null,
			openDeals: deals.filter((d) => d.status === "OPEN").length,
			wonDeals: deals.filter((d) => d.status === "WON").length,
			isCustomer: deals.some((d) => d.status === "WON"),
		})),
		companies.length,
	);
});

companiesRouter.get("/:id", async (req, res) => {
	const company = await prisma.company.findUnique({
		where: { id: Number(req.params.id) },
		include: {
			owner: { select: { id: true, name: true, color: true } },
			contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }] },
			deals: {
				orderBy: { createdAt: "desc" },
				include: {
					service: { select: { id: true, name: true, line: true } },
					owner: { select: { id: true, name: true, color: true } },
				},
			},
		},
	});
	if (!company) throw notFound("Empresa");
	return ok(res, company);
});

companiesRouter.post("/", async (req, res) => {
	const body = parse(companySchema.extend({ contact: contactSchema.optional() }), req.body);
	const { contact, ...data } = body;
	const company = await prisma.company.create({
		data: {
			...data,
			ownerId: data.ownerId ?? req.user.id,
			contacts: contact ? { create: { ...contact, isPrimary: true } } : undefined,
		},
		include: { contacts: true },
	});
	return ok(res, company, undefined, 201);
});

companiesRouter.patch("/:id", async (req, res) => {
	const data = parse(companySchema.partial(), req.body);
	const company = await prisma.company.update({ where: { id: Number(req.params.id) }, data });
	return ok(res, company);
});

companiesRouter.delete("/:id", requireManager, async (req, res) => {
	const id = Number(req.params.id);
	const deals = await prisma.deal.count({ where: { companyId: id } });
	if (deals > 0) throw new HttpError(409, "A empresa tem negócios. Exclua ou mova os negócios antes");
	await prisma.company.delete({ where: { id } });
	return ok(res, { ok: true });
});

/** Só um contato principal por empresa. */
async function clearPrimary(companyId: number, exceptId?: number) {
	await prisma.contact.updateMany({
		where: { companyId, isPrimary: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
		data: { isPrimary: false },
	});
}

companiesRouter.post("/:id/contacts", async (req, res) => {
	const companyId = Number(req.params.id);
	const data = parse(contactSchema, req.body);
	const hasContacts = await prisma.contact.count({ where: { companyId } });
	const isPrimary = data.isPrimary ?? hasContacts === 0;
	if (isPrimary) await clearPrimary(companyId);
	const contact = await prisma.contact.create({ data: { ...data, isPrimary, companyId } });
	return ok(res, contact, undefined, 201);
});

contactsRouter.patch("/:id", async (req, res) => {
	const data = parse(contactSchema.partial(), req.body);
	const id = Number(req.params.id);
	const current = await prisma.contact.findUnique({ where: { id } });
	if (!current) throw notFound("Contato");
	if (data.isPrimary) await clearPrimary(current.companyId, id);
	const contact = await prisma.contact.update({ where: { id }, data });
	return ok(res, contact);
});

contactsRouter.delete("/:id", async (req, res) => {
	await prisma.contact.delete({ where: { id: Number(req.params.id) } });
	return ok(res, { ok: true });
});
