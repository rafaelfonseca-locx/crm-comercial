import { PrismaClient } from "@prisma/client";

type Where = Record<string, unknown> | undefined;

/**
 * Leads arquivados somem de listas, contagens e painéis.
 * - Lead: toda busca de vários (findMany, findFirst, count, groupBy, aggregate) ganha `archivedAt: null`,
 *   a menos que a própria busca fale de `archivedAt` (ex.: a aba "Arquivados").
 * - Atividades e trials: buscas que não são de um lead específico (agenda, lembretes, resumo diário)
 *   ignoram os de leads arquivados.
 * findUnique continua achando o lead arquivado, para abrir a página dele e restaurar.
 */
export function withoutArchivedLeads(where: Where): Where {
	if (where && "archivedAt" in where) return where;
	return { ...(where ?? {}), archivedAt: null };
}

export function withoutArchivedLeadRelations(where: Where): Where {
	if (where && ("leadId" in where || "id" in where)) return where;
	const notArchived = { lead: { archivedAt: null } };
	return where && Object.keys(where).length > 0 ? { AND: [where, notArchived] } : notArchived;
}

function createClient() {
	return new PrismaClient().$extends({
		name: "lead-arquivado",
		query: {
			lead: {
				async findMany({ args, query }) {
					args.where = withoutArchivedLeads(args.where) as typeof args.where;
					return query(args);
				},
				async findFirst({ args, query }) {
					args.where = withoutArchivedLeads(args.where) as typeof args.where;
					return query(args);
				},
				async count({ args, query }) {
					args.where = withoutArchivedLeads(args.where) as typeof args.where;
					return query(args);
				},
				async aggregate({ args, query }) {
					args.where = withoutArchivedLeads(args.where) as typeof args.where;
					return query(args);
				},
				async groupBy({ args, query }) {
					args.where = withoutArchivedLeads(args.where) as typeof args.where;
					return query(args);
				},
			},
			activity: {
				async findMany({ args, query }) {
					args.where = withoutArchivedLeadRelations(args.where) as typeof args.where;
					return query(args);
				},
				async count({ args, query }) {
					args.where = withoutArchivedLeadRelations(args.where) as typeof args.where;
					return query(args);
				},
			},
			trial: {
				async findMany({ args, query }) {
					args.where = withoutArchivedLeadRelations(args.where) as typeof args.where;
					return query(args);
				},
				async count({ args, query }) {
					args.where = withoutArchivedLeadRelations(args.where) as typeof args.where;
					return query(args);
				},
			},
		},
	});
}

// O filtro não muda o formato dos resultados: manter o tipo do PrismaClient deixa `tx` e
// `Prisma.TransactionClient` compatíveis em todo o código.
export const prisma = createClient() as unknown as PrismaClient;
