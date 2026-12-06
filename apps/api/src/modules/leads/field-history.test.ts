import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { describeChanges, diffLeadFields, isPostponement } from "./field-history.js";

const before = {
	plan: "Basic",
	estimatedValue: new Prisma.Decimal(490),
	temperature: "WARM",
	ownerId: "u1",
	tags: ["a", "b"],
	expectedCloseMonth: new Date("2026-12-01T00:00:00Z"),
	notes: null,
};

describe("diffLeadFields", () => {
	it("descreve só o que mudou, com rótulos e nomes", () => {
		const changes = diffLeadFields(
			before,
			{ plan: "Pro", estimatedValue: 490, temperature: "HOT", ownerId: "u2", tags: ["b", "a"] },
			{
				ownerId: new Map([
					["u1", "Cristian"],
					["u2", "Pedro"],
				]),
			},
		);
		expect(changes.map((c) => c.field)).toEqual(["ownerId", "temperature", "plan"]);
		expect(changes[0]).toMatchObject({ label: "Responsável", from: "Cristian", to: "Pedro" });
		expect(changes[1]).toMatchObject({ from: "Morno", to: "Quente" });
	});

	it("ignora campos que não vieram e trata vazio como vazio", () => {
		expect(diffLeadFields(before, { notes: "" })).toEqual([]);
		expect(diffLeadFields(before, {})).toEqual([]);
	});

	it("formata valor e mês", () => {
		const changes = diffLeadFields(before, {
			estimatedValue: 972,
			expectedCloseMonth: new Date("2027-01-01T00:00:00Z"),
		});
		expect(changes.find((c) => c.field === "estimatedValue")?.to).toContain("972");
		expect(changes.find((c) => c.field === "expectedCloseMonth")).toMatchObject({ from: "12/2026", to: "01/2027" });
	});
});

describe("describeChanges", () => {
	it("título curto e uma linha por campo", () => {
		const { title, body } = describeChanges([
			{ field: "plan", label: "Plano", from: "Basic", to: "Pro" },
			{ field: "temperature", label: "Temperatura", from: "vazio", to: "Quente" },
		]);
		expect(title).toBe("Alterou Plano, Temperatura");
		expect(body).toBe("Plano: Basic → Pro\nTemperatura: vazio → Quente");
	});

	it("resume quando há muitos campos", () => {
		const many = ["A", "B", "C", "D", "E"].map((l) => ({ field: l, label: l, from: "1", to: "2" }));
		expect(describeChanges(many).title).toBe("Alterou A, B, C e mais 2");
	});
});

describe("isPostponement", () => {
	const dec = new Date("2026-12-01T00:00:00Z");
	const jan = new Date("2027-01-01T00:00:00Z");
	it("conta só quando já havia mês e o novo é depois", () => {
		expect(isPostponement(dec, jan)).toBe(true);
		expect(isPostponement(jan, dec)).toBe(false);
		expect(isPostponement(null, jan)).toBe(false);
		expect(isPostponement(dec, undefined)).toBe(false);
	});
});
