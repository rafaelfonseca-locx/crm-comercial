import type { DealStage, PlaybookKind } from "../../lib/db.js";

export type PlaybookDefault = { kind: PlaybookKind; title: string; body: string; line?: string; stage?: DealStage };

/**
 * Conteúdo inicial do playbook (o seed só cria o que ainda não existe, pelo título).
 * Os gestores revisam e completam em Gestão › Playbook.
 */
export const DEFAULT_PLAYBOOK: PlaybookDefault[] = [
	{
		kind: "SCRIPT",
		stage: "PRE_SERVICE",
		title: "Primeiro contato: qualificar em 5 perguntas",
		body: "1. Quantos imóveis/contratos de locação a empresa tem?\n2. Quem cuida hoje dos contratos e reajustes?\n3. Qual a maior dor: custo, controle ou prazos?\n4. Quem decide e quem mais participa?\n5. Existe um prazo (renovação, orçamento, expansão)?",
	},
	{
		kind: "CHECKLIST",
		stage: "PRESENTATION",
		title: "Antes da apresentação",
		body: 'Pesquisar a empresa (número de lojas, segmento, notícias), separar 1 caso parecido, confirmar participantes e duração, e levar a pergunta de fechamento: "o que precisa acontecer para seguirmos?".',
	},
	{
		kind: "TIP",
		stage: "PROPOSAL",
		title: "Enviou a proposta? Marque a próxima conversa",
		body: "Nunca envie a proposta sem data marcada para conversar sobre ela. Inicie a cadência pós-proposta (D0, D2, D5, D10).",
	},
	{
		kind: "OBJECTION",
		title: '"Está caro"',
		body: "Volte ao valor: quanto a empresa perde hoje (reajustes acima do índice, multas, aluguel acima do mercado)? Na Renegociação e no Recovery o fee é sobre o benefício: sem economia, não há cobrança.",
	},
	{
		kind: "OBJECTION",
		title: '"Já temos alguém que cuida disso"',
		body: "Ótimo, quem cuida ganha um apoio. Pergunte como acompanham vencimentos, reajustes e benchmark de mercado, e ofereça um diagnóstico de poucos contratos para comparar.",
	},
	{
		kind: "OBJECTION",
		title: '"Não é o momento"',
		body: "Entenda o que muda e quando. Combine uma data concreta de retomada, coloque em stand by com essa data e inicie a cadência de retomada.",
	},
	{
		kind: "OBJECTION",
		title: '"Preciso falar com o jurídico/diretoria"',
		body: "Ofereça participar da conversa ou enviar um resumo de uma página com benefícios, escopo e remuneração. Pergunte quais dúvidas eles costumam ter.",
	},
	{
		kind: "OBJECTION",
		line: "Renegociação",
		title: '"Não queremos desgastar a relação com o locador"',
		body: "A abordagem da LocX é amigável e construtiva, com dados de mercado, preservando a relação. Muitos locadores preferem negociar com quem traz números.",
	},
	{
		kind: "SCRIPT",
		line: "Sistema",
		title: "Trial do Sistema LocX RE",
		body: "D0: enviar acesso e cadastrar juntos o primeiro imóvel. D1: confirmar acesso. D2: roteiro guiado com os dados do cliente. Véspera do fim: conversa de fechamento.",
	},
	{
		kind: "OBJECTION",
		line: "Sistema",
		title: '"Uma planilha resolve"',
		body: "Pergunte quantos vencimentos e reajustes já passaram sem aviso. O sistema avisa prazos, guarda documentos e mostra o custo de ocupação por loja em um painel.",
	},
];
