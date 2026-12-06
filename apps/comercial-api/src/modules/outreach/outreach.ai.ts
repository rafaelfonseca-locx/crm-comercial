import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env } from "../../config/env.js";

/**
 * Pesquisa da empresa e primeira mensagem de WhatsApp com Claude.
 * Só vão para a IA dados da empresa (nome, site, cidade, segmento) e o primeiro nome do contato:
 * nada de telefone, e-mail, CPF ou dados pessoais.
 */

export const isAiOutreachEnabled = () => !!env.ANTHROPIC_API_KEY;

export type OutreachInput = {
	company: {
		name: string;
		website: string | null;
		city: string | null;
		state: string | null;
		segment: string | null;
		contractsQty: number | null;
	};
	firstName: string | null;
	senderName: string;
	service: { name: string; description: string | null } | null;
	catalog: { name: string; description: string | null }[];
	playbook: string[];
};

const resultSchema = z.object({
	research: z.string().min(1).max(2000),
	suggestedService: z.string().max(160),
	message: z.string().min(1).max(900),
});
export type OutreachResult = z.infer<typeof resultSchema> & { usedWeb: boolean };

const SYSTEM = `Você ajuda o time comercial da LocX, que vende serviços B2B para empresas com carteiras de imóveis e contratos de locação (renegociação de aluguéis, recovery audit, expansão, laudos e avaliações, broker, Sistema LocX RE, BI, BPO e professional services).
Sua tarefa tem duas partes, sempre em português do Brasil:
1. Pesquisa: use a busca na web e o site da empresa para levantar até 5 fatos públicos e verificáveis que importam para a LocX (quantas lojas ou unidades, expansão, imóveis alugados, notícias recentes, segmento). Cite a fonte (endereço) ao lado de cada fato. Se não achar nada confiável, diga "Sem dados públicos confiáveis" e não invente.
2. Mensagem: escreva a primeira mensagem de WhatsApp do vendedor para o contato, com no máximo 450 caracteres, tom cordial e direto, sem negrito, sem emoji em excesso e sem preço. Estrutura: cumprimento pelo primeiro nome (se houver), quem escreve e da LocX, um fato real da pesquisa, a solução LocX ligada a esse fato em uma frase, o marcador {{link}} sozinho (o sistema troca pelo link com UTM), e no fim pergunte se pode mandar conteúdos da LocX por aqui e diga que basta responder "sair" se não fizer sentido.
Escolha o serviço do catálogo que mais se encaixa. Quando terminar, chame a ferramenta salvar_resultado uma única vez.`;

const saveTool = {
	name: "salvar_resultado",
	description: "Grava a pesquisa da empresa, o serviço sugerido e a mensagem de WhatsApp. Chame uma vez, no fim.",
	strict: true,
	input_schema: {
		type: "object" as const,
		properties: {
			research: { type: "string", description: "Até 5 fatos públicos, um por linha, cada um com a fonte" },
			suggestedService: { type: "string", description: "Nome do serviço do catálogo que mais se encaixa" },
			message: { type: "string", description: "Mensagem de WhatsApp com o marcador {{link}}" },
		},
		required: ["research", "suggestedService", "message"],
		additionalProperties: false,
	},
};

function prompt(input: OutreachInput) {
	const c = input.company;
	return [
		`Empresa: ${c.name}`,
		c.website ? `Site: ${c.website}` : null,
		[c.city, c.state].filter(Boolean).length ? `Cidade: ${[c.city, c.state].filter(Boolean).join("/")}` : null,
		c.segment ? `Segmento: ${c.segment}` : null,
		c.contractsQty ? `Contratos de locação (informado): ${c.contractsQty}` : null,
		`Primeiro nome do contato: ${input.firstName ?? "(não informado)"}`,
		`Quem envia: ${input.senderName}, da LocX`,
		input.service
			? `Serviço em foco: ${input.service.name}${input.service.description ? ` (${input.service.description})` : ""}`
			: null,
		"",
		"Catálogo da LocX:",
		...input.catalog.map((s) => `- ${s.name}${s.description ? `: ${s.description}` : ""}`),
		...(input.playbook.length ? ["", "Do playbook (tom e argumentos):", ...input.playbook.map((p) => `- ${p}`)] : []),
	]
		.filter((line) => line !== null)
		.join("\n");
}

async function run(client: Anthropic, input: OutreachInput, withWeb: boolean) {
	const messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt(input) }];
	for (let turn = 0; turn < 5; turn++) {
		const response = await client.messages.create({
			model: "claude-opus-5-5",
			max_tokens: 8000,
			output_config: { effort: "medium" },
			system: SYSTEM,
			tools: withWeb
				? [
						{ type: "web_search_20260318", name: "web_search", max_uses: 4 },
						{ type: "web_fetch_20260318", name: "web_fetch", max_uses: 3 },
						saveTool,
					]
				: [saveTool],
			messages,
		});
		if (response.stop_reason === "refusal") return null;
		const call = response.content.find(
			(block): block is Anthropic.ToolUseBlock => block.type === "tool_use" && block.name === saveTool.name,
		);
		if (call) {
			if (response.stop_reason === "max_tokens") return null;
			const parsed = resultSchema.safeParse(call.input);
			return parsed.success ? parsed.data : null;
		}
		// Busca na web longa: o servidor pausa; devolve a resposta para continuar
		if (response.stop_reason === "pause_turn") {
			messages.push({ role: "assistant", content: response.content });
			continue;
		}
		// Terminou sem chamar a ferramenta: pede para gravar
		messages.push({ role: "assistant", content: response.content });
		messages.push({ role: "user", content: "Agora chame salvar_resultado com a pesquisa, o serviço e a mensagem." });
	}
	return null;
}

/** Devolve null se a chave não estiver configurada ou se a IA não conseguir. */
export async function researchAndWrite(input: OutreachInput): Promise<OutreachResult | null> {
	if (!env.ANTHROPIC_API_KEY) return null;
	const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
	try {
		const result = await run(client, input, true);
		return result ? { ...result, usedWeb: true } : null;
	} catch (error) {
		// Busca na web desligada na organização da API: tenta só com os dados do CRM
		if (error instanceof Anthropic.APIError && error.status === 400) {
			console.error("IA sem busca na web, tentando só com os dados do CRM:", error.message);
			const result = await run(client, input, false).catch(() => null);
			return result ? { ...result, usedWeb: false } : null;
		}
		if (error instanceof Anthropic.APIError) console.error(`Falha na IA (${error.status}):`, error.message);
		else console.error("Falha na IA:", error);
		return null;
	}
}
