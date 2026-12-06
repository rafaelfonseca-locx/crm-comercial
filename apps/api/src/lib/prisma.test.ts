import { describe, expect, it } from "vitest";
import { withoutArchivedLeadRelations, withoutArchivedLeads } from "./prisma.js";

describe("filtro de leads arquivados", () => {
	it("esconde arquivados por padrão", () => {
		expect(withoutArchivedLeads(undefined)).toEqual({ archivedAt: null });
		expect(withoutArchivedLeads({ status: "OPEN" })).toEqual({ status: "OPEN", archivedAt: null });
	});

	it("respeita quem pede arquivados ou todos", () => {
		expect(withoutArchivedLeads({ archivedAt: { not: null } })).toEqual({ archivedAt: { not: null } });
		expect(withoutArchivedLeads({ archivedAt: undefined })).toEqual({ archivedAt: undefined });
	});

	it("atividades de um lead específico não são filtradas; as da agenda sim", () => {
		expect(withoutArchivedLeadRelations({ leadId: 1 })).toEqual({ leadId: 1 });
		expect(withoutArchivedLeadRelations({ type: "TASK" })).toEqual({
			AND: [{ type: "TASK" }, { lead: { archivedAt: null } }],
		});
		expect(withoutArchivedLeadRelations(undefined)).toEqual({ lead: { archivedAt: null } });
	});
});
