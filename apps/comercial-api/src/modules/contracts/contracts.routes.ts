import express, { Router } from "express";
import { z } from "zod";
import type { ContractStage, DocumentKind, Prisma } from "../../lib/db.js";
import { HttpError, notFound, ok, parse } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { MAX_UPLOAD_BYTES, readUpload } from "../../lib/upload.js";
import { isManager } from "../../middlewares/auth.js";
import { CONTRACT_STAGE_ORDER, DOCUMENT_TYPES, SIGNATURE_PLATFORMS } from "./contracts.rules.js";
import { contractInclude, draftRequirements, requestDraft, updateContract, withFarol } from "./contracts.service.js";

export const contractsRouter = Router();

const stageEnum = z.enum(CONTRACT_STAGE_ORDER as [ContractStage, ...ContractStage[]]);
const text = (max: number) =>
	z
		.string()
		.trim()
		.max(max)
		.nullish()
		.transform((v) => v || null);

contractsRouter.get("/contracts/options", (_req, res) =>
	ok(res, { platforms: SIGNATURE_PLATFORMS, documentTypes: DOCUMENT_TYPES }),
);

contractsRouter.get("/contracts", async (req, res) => {
	const where: Prisma.ContractWhereInput = {};
	if (req.query.stage) where.stage = String(req.query.stage) as ContractStage;
	if (req.query.ownerId) where.ownerId = String(req.query.ownerId);
	if (req.query.mine === "true") where.OR = [{ ownerId: req.user.id }, { legalId: req.user.id }];
	if (req.query.registered === "false") where.registeredInLocxRe = false;
	const search = String(req.query.search ?? "").trim();
	if (search)
		where.company = {
			OR: [
				{ name: { contains: search, mode: "insensitive" } },
				{ cnpj: { contains: search.replace(/\D/g, "") || search } },
			],
		};
	const rows = await prisma.contract.findMany({ where, include: contractInclude, orderBy: { stageChangedAt: "asc" } });
	const data = await withFarol(rows);
	return ok(res, data, data.length);
});

contractsRouter.get("/contracts/:id", async (req, res) => {
	const contract = await prisma.contract.findUnique({
		where: { id: Number(req.params.id) },
		include: {
			...contractInclude,
			events: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } },
		},
	});
	if (!contract) throw notFound("Contrato");
	const [data] = await withFarol([contract]);
	return ok(res, data);
});

contractsRouter.post("/contracts", async (req, res) => {
	const body = parse(
		z.object({
			companyId: z.coerce.number().int().positive("Escolha a empresa"),
			dealId: z.coerce.number().int().positive().nullish(),
			documentType: z.string().trim().min(1).max(60).default("Contrato"),
			solution: text(120),
			platform: text(60),
			ownerId: z.string().nullish(),
			legalId: z.string().nullish(),
			notes: text(4000),
		}),
		req.body,
	);
	if (body.dealId) {
		const existing = await prisma.contract.findUnique({ where: { dealId: body.dealId }, select: { id: true } });
		if (existing) throw new HttpError(409, "Este negócio já tem um contrato na esteira");
	}
	const contract = await prisma.contract.create({
		data: {
			...body,
			ownerId: body.ownerId ?? req.user.id,
			events: { create: { toStage: "INITIAL_REVIEW", note: "Contrato criado", userId: req.user.id } },
		},
	});
	return ok(res, contract, undefined, 201);
});

contractsRouter.patch("/contracts/:id", async (req, res) => {
	const body = parse(
		z.object({
			stage: stageEnum.optional(),
			statusDetail: text(200),
			platform: text(60),
			documentType: z.string().trim().min(1).max(60).optional(),
			solution: text(120),
			ownerId: z.string().nullish(),
			legalId: z.string().nullish(),
			notes: text(4000),
			registeredInLocxRe: z.boolean().optional(),
			signedAt: z.coerce.date().nullish(),
			note: text(1000),
		}),
		req.body,
	);
	// Campos não enviados ficam como estão
	const patch = Object.fromEntries(Object.entries(body).filter(([key]) => key in req.body));
	const contract = await updateContract(Number(req.params.id), patch, req.user);
	return ok(res, contract);
});

contractsRouter.delete("/contracts/:id", async (req, res) => {
	if (!isManager(req.user)) throw new HttpError(403, "Só gestores podem excluir contratos");
	await prisma.contract.delete({ where: { id: Number(req.params.id) } });
	return ok(res, { id: Number(req.params.id) });
});

// Pedido de minuta (T18)
contractsRouter.get("/deals/:id/draft-request", async (req, res) => {
	const dealId = Number(req.params.id);
	const [missing, contract] = await Promise.all([
		draftRequirements(dealId),
		prisma.contract.findUnique({ where: { dealId }, include: contractInclude }),
	]);
	return ok(res, { missing, contract: contract ? (await withFarol([contract]))[0] : null });
});

contractsRouter.post("/deals/:id/draft-request", async (req, res) => {
	const { note } = parse(z.object({ note: text(2000) }), req.body ?? {});
	const result = await requestDraft(Number(req.params.id), note, req.user);
	return ok(res, result, undefined, 201);
});

// Documentos: contrato social (empresa), minuta e contrato assinado (contrato)
const documentSelect = { id: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true } as const;
const kindEnum = z.enum(["SOCIAL_CONTRACT", "DRAFT", "SIGNED_CONTRACT", "OTHER"]);

contractsRouter.get("/companies/:id/documents", async (req, res) => {
	const documents = await prisma.document.findMany({
		where: { companyId: Number(req.params.id), contractId: null },
		select: documentSelect,
		orderBy: { createdAt: "desc" },
	});
	return ok(res, documents);
});

contractsRouter.post(
	"/companies/:id/documents",
	express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES }),
	async (req, res) => {
		const companyId = Number(req.params.id);
		const kind = parse(kindEnum, req.headers["x-document-kind"] ?? "SOCIAL_CONTRACT") as DocumentKind;
		const file = readUpload(req, "contrato-social.pdf");
		if (!(await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })))
			throw notFound("Empresa");
		const document = await prisma.document.create({
			data: { ...file, kind, companyId, uploadedById: req.user.id },
			select: documentSelect,
		});
		return ok(res, document, undefined, 201);
	},
);

contractsRouter.post(
	"/contracts/:id/documents",
	express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES }),
	async (req, res) => {
		const contractId = Number(req.params.id);
		const kind = parse(kindEnum, req.headers["x-document-kind"] ?? "SIGNED_CONTRACT") as DocumentKind;
		const file = readUpload(req, "contrato.pdf");
		const contract = await prisma.contract.findUnique({
			where: { id: contractId },
			select: { companyId: true, dealId: true },
		});
		if (!contract) throw notFound("Contrato");
		const document = await prisma.document.create({
			data: { ...file, kind, contractId, companyId: contract.companyId, uploadedById: req.user.id },
			select: documentSelect,
		});
		if (contract.dealId)
			await prisma.activity.create({
				data: {
					dealId: contract.dealId,
					type: "SYSTEM",
					title: kind === "SIGNED_CONTRACT" ? "Contrato assinado anexado" : "Documento do contrato anexado",
					body: file.fileName,
					authorId: req.user.id,
					completedAt: new Date(),
				},
			});
		return ok(res, document, undefined, 201);
	},
);

contractsRouter.get("/documents/:id/file", async (req, res) => {
	const document = await prisma.document.findUnique({ where: { id: req.params.id } });
	if (!document) throw notFound("Documento");
	res.setHeader("content-type", document.mimeType);
	res.setHeader("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`);
	return res.send(Buffer.from(document.data));
});

contractsRouter.delete("/documents/:id", async (req, res) => {
	const document = await prisma.document.findUnique({ where: { id: req.params.id }, select: { uploadedById: true } });
	if (!document) throw notFound("Documento");
	if (document.uploadedById !== req.user.id && !isManager(req.user))
		throw new HttpError(403, "Só quem anexou ou um gestor pode excluir");
	await prisma.document.delete({ where: { id: req.params.id } });
	return ok(res, { id: req.params.id });
});
