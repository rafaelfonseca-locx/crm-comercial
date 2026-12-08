import { describe, expect, it } from "vitest";
import { normalizeProduct, productOf } from "./product.js";

describe("produto do formulário", () => {
	it("entende os valores do campo", () => {
		expect(normalizeProduct("patrimonial")).toBe("patrimonial");
		expect(normalizeProduct("Holding")).toBe("patrimonial");
		expect(normalizeProduct("Corporativo")).toBe("corporativo");
		expect(normalizeProduct(["conteudo"])).toBe("conteudo");
		expect(normalizeProduct("")).toBeNull();
		expect(normalizeProduct("outro")).toBeNull();
	});

	it("vale o que veio na conversão, antes do campo do contato", () => {
		const raw = {
			custom_fields: { cf_produto: "patrimonial" },
			last_conversion: { content: { cf_produto: "corporativo" } },
		};
		expect(productOf(raw)).toBe("corporativo");
		expect(productOf({ custom_fields: { cf_produto: "patrimonial" } })).toBe("patrimonial");
		expect(productOf({ produto: "conteudo" })).toBe("conteudo");
		expect(productOf({ email: "a@b.com" })).toBeNull();
	});
});
