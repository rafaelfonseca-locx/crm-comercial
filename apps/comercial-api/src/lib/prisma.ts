import { PrismaClient } from "../../generated/prisma/index.js";

type WhereArgs = { where?: Record<string, unknown> };

/**
 * Negócios arquivados somem de listas, contagens e painéis. Para vê-los, a consulta
 * precisa citar `archivedAt` no filtro (por exemplo `archivedAt: { not: null }`).
 */
function hideArchived<T extends WhereArgs>(args: T): T {
	if (args.where && "archivedAt" in args.where) return args;
	return { ...args, where: { ...(args.where ?? {}), archivedAt: null } };
}

export const prisma = new PrismaClient().$extends({
	query: {
		deal: {
			findMany: ({ args, query }) => query(hideArchived(args)),
			findFirst: ({ args, query }) => query(hideArchived(args)),
			count: ({ args, query }) => query(hideArchived(args)),
			aggregate: ({ args, query }) => query(hideArchived(args)),
			groupBy: ({ args, query }) => query(hideArchived(args as WhereArgs) as typeof args),
		},
	},
});
