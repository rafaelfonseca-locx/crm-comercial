import type { Prisma } from "../../lib/db.js";

const userSummary = { select: { id: true, name: true, color: true, email: true, role: true } } as const;

export const dealListInclude = {
	company: { select: { id: true, name: true, cnpj: true, segment: true, isFranchisee: true } },
	service: { select: { id: true, name: true, line: true, pricingModel: true } },
	contact: { select: { id: true, name: true, phone: true, email: true } },
	owner: userSummary,
	activities: {
		where: { completedAt: null, dueAt: { not: null } },
		orderBy: { dueAt: "asc" },
		take: 1,
		select: { id: true, type: true, title: true, dueAt: true },
	},
	_count: { select: { proposals: true } },
} satisfies Prisma.DealInclude;

export const dealDetailInclude = {
	company: { include: { contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }] } } },
	service: true,
	contact: true,
	owner: userSummary,
	proposals: {
		orderBy: { version: "desc" },
		omit: { data: true },
		include: { uploadedBy: { select: { id: true, name: true } } },
	},
	touches: { orderBy: { createdAt: "asc" } },
	handoff: true,
	_count: { select: { proposals: true } },
} satisfies Prisma.DealInclude;
