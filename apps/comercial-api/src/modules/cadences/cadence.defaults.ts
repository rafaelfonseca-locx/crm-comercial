/**
 * Cadências de follow-up. Cada toque conta a partir do toque anterior (não do início):
 * `afterDays` é o intervalo desde a conclusão do toque anterior (no primeiro, desde o início).
 * As mensagens são montadas na hora do toque, com os dados atuais do negócio, e podem ser editadas.
 * Campos: {{contato}}, {{empresa}}, {{servico}}, {{executivo}}, {{proposta_enviada}}.
 */
export type CadenceChannel = "CALL" | "WHATSAPP" | "EMAIL";
export type CadenceStep = { afterDays: number; channel: CadenceChannel; title: string; message: string };
export type CadenceDefinition = { key: string; name: string; description: string; steps: CadenceStep[] };

export const CADENCES: CadenceDefinition[] = [
	{
		key: "PROPOSAL",
		name: "Pós-proposta",
		description: "Depois de enviar a proposta: confirmar recebimento e acompanhar até a decisão (D0, D2, D5, D10).",
		steps: [
			{
				afterDays: 0,
				channel: "WHATSAPP",
				title: "Confirmar que recebeu a proposta",
				message:
					"Oi {{contato}}, tudo bem? Aqui é {{executivo}}, da LocX. Te enviei a proposta de {{servico}} para a {{empresa}}. Conseguiu receber? Fico à disposição para tirar dúvidas.",
			},
			{
				afterDays: 2,
				channel: "CALL",
				title: "Tirar dúvidas da proposta",
				message:
					"Ligar para {{contato}}: perguntar se já conseguiu analisar a proposta de {{servico}}, quais dúvidas surgiram e quem mais participa da decisão.",
			},
			{
				afterDays: 3,
				channel: "EMAIL",
				title: "Reforçar o benefício e propor próximo passo",
				message:
					"Olá {{contato}},\n\nRetomando a proposta de {{servico}} enviada em {{proposta_enviada}}: podemos agendar 20 minutos esta semana para alinhar os próximos passos?\n\nAbraço,\n{{executivo}}",
			},
			{
				afterDays: 5,
				channel: "WHATSAPP",
				title: "Último follow-up: seguir ou encerrar",
				message:
					"Oi {{contato}}! Como não consegui retorno, queria entender se faz sentido seguirmos com {{servico}} agora ou se prefere que eu volte a falar em outro momento.",
			},
		],
	},
	{
		key: "FIRST_CONTACT",
		name: "Primeiro contato",
		description: "Lead novo sem retorno: ligação, WhatsApp e e-mail alternados até conseguir falar.",
		steps: [
			{
				afterDays: 0,
				channel: "CALL",
				title: "Ligar para o lead",
				message: "Ligar para {{contato}} ({{empresa}}): apresentar a LocX e entender a necessidade de {{servico}}.",
			},
			{
				afterDays: 1,
				channel: "WHATSAPP",
				title: "WhatsApp de apresentação",
				message:
					"Oi {{contato}}, aqui é {{executivo}}, da LocX. Tentei te ligar sobre {{servico}} para a {{empresa}}. Qual o melhor horário para conversarmos?",
			},
			{
				afterDays: 2,
				channel: "EMAIL",
				title: "E-mail de apresentação",
				message:
					"Olá {{contato}},\n\nSou {{executivo}}, da LocX. Ajudamos empresas como a {{empresa}} com {{servico}}. Podemos marcar uma conversa rápida?\n\nAbraço,\n{{executivo}}",
			},
			{
				afterDays: 3,
				channel: "CALL",
				title: "Nova ligação",
				message: "Segunda tentativa por telefone com {{contato}}.",
			},
		],
	},
	{
		key: "NO_SHOW",
		name: "Faltou à reunião",
		description: "O cliente não apareceu: remarcar rápido, sem perder o lead.",
		steps: [
			{
				afterDays: 0,
				channel: "WHATSAPP",
				title: "Remarcar a reunião",
				message:
					"Oi {{contato}}, senti sua falta na nossa conversa sobre {{servico}}. Imagino que surgiu algo. Podemos remarcar? Me diga um horário bom para você.",
			},
			{
				afterDays: 2,
				channel: "CALL",
				title: "Ligar para remarcar",
				message: "Ligar para {{contato}} e propor dois horários para a reunião.",
			},
			{
				afterDays: 3,
				channel: "EMAIL",
				title: "E-mail com opções de horário",
				message:
					"Olá {{contato}},\n\nSeguem algumas opções para retomarmos a conversa sobre {{servico}}. Qual fica melhor?\n\nAbraço,\n{{executivo}}",
			},
		],
	},
	{
		key: "REACTIVATION",
		name: "Retomada (stand by)",
		description: "Negócio parado ou em stand by: retomar o contato com espaçamento maior.",
		steps: [
			{
				afterDays: 0,
				channel: "WHATSAPP",
				title: "Retomar contato",
				message:
					"Oi {{contato}}, tudo bem? Passando para saber se o momento da {{empresa}} mudou em relação a {{servico}}.",
			},
			{
				afterDays: 7,
				channel: "EMAIL",
				title: "Compartilhar novidade ou caso de sucesso",
				message:
					"Olá {{contato}},\n\nCompartilho um resultado recente de {{servico}} que pode interessar à {{empresa}}. Faz sentido retomarmos?\n\nAbraço,\n{{executivo}}",
			},
			{
				afterDays: 14,
				channel: "CALL",
				title: "Ligação de retomada",
				message: "Ligar para {{contato}} e checar se há janela para retomar.",
			},
		],
	},
];

export const cadenceByKey = (key: string) => CADENCES.find((c) => c.key === key) ?? null;

/** Troca os campos {{...}} pelos valores; campos sem valor ficam em branco. */
export function renderMessage(template: string, values: Record<string, string | null | undefined>) {
	return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_m, key: string) => values[key] ?? "").replace(/[ \t]+,/g, ",");
}
