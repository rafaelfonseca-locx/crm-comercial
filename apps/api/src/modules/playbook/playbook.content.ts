/**
 * Conteúdo inicial do Playbook do RE Patrimonial.
 *
 * Público: holdings patrimoniais e famílias que administram imóveis próprios de aluguel.
 * Planos: Basic, Pro, Premium e Enterprise (IA a partir do Pro). Trial de 5 a 7 dias.
 *
 * Princípios usados na escrita (métodos de prospecção, qualificação, objeções e copy):
 * - Falar do resultado do cliente (tempo, controle, previsibilidade), não da lista de funções.
 * - Uma mensagem, uma pergunta: o próximo passo tem que ser fácil de responder.
 * - Personalizar pela situação (como chegou, quem indicou, o que já conversamos).
 * - Prova social e reciprocidade com conteúdo útil, nunca urgência falsa.
 * - Objeção é pedido de informação: acolher, perguntar o porquê e responder com um próximo passo.
 * - Encerrar a cadência com uma mensagem de despedida que deixa a porta aberta.
 *
 * Variáveis das mensagens: {nome}, {empresa}, {vendedor} e {indicador}.
 * Este conteúdo só entra no banco quando as tabelas do playbook estão vazias; depois a gestão edita na página Playbook.
 */

export type StepChannel = "WHATSAPP" | "CALL" | "EMAIL";
export type CadenceStep = { day: number; channel: StepChannel; title: string; message: string };
export type CadenceAnchor = "start" | "meeting";
export type CadenceContent = {
	key: string;
	name: string;
	description: string;
	anchor: CadenceAnchor;
	steps: CadenceStep[];
};
export type ScriptItem = { id: string; text: string; hint?: string | null };
export type ScriptStage = "QUALIFICATION" | "MEETING" | "CLOSING";
export type ScriptContent = { stage: ScriptStage; title: string; items: ScriptItem[] };
export type ObjectionStage = "QUALIFICATION" | "MEETING" | "TRIAL" | "CLOSING" | null;
export type ObjectionContent = {
	key: string;
	stage: ObjectionStage;
	title: string;
	customerSays: string;
	response: string;
	feature?: string;
};

/** Chaves das situações que o CRM reconhece para sugerir a cadência. */
export const CADENCE_KEYS = {
	DEMO_SCHEDULED: "DEMO_SCHEDULED",
	NO_SHOW: "NO_SHOW",
	INBOUND: "INBOUND",
	REFERRAL: "REFERRAL",
	REACTIVATION: "REACTIVATION",
	COLD_BASE: "COLD_BASE",
	RETOMADA: "RETOMADA",
} as const;
export type CadenceKey = (typeof CADENCE_KEYS)[keyof typeof CADENCE_KEYS];

export const PLAYBOOK_CADENCES: CadenceContent[] = [
	{
		key: CADENCE_KEYS.DEMO_SCHEDULED,
		name: "Agendou demonstração (anti-falta)",
		description:
			"Do agendamento até a reunião: confirma, cria expectativa e lembra no dia. O primeiro toque é na hora; os demais contam a partir da data da reunião (-1 = véspera, 0 = duas horas antes).",
		anchor: "meeting",
		steps: [
			{
				day: -2,
				channel: "WHATSAPP",
				title: "Confirmação do agendamento",
				message:
					"Oi, {nome}! Aqui é {vendedor}, do RE Patrimonial. Vi que você agendou nossa conversa, obrigado! Para eu chegar com a demonstração montada para a {empresa}: hoje vocês controlam os aluguéis em planilha, com imobiliária ou em outro sistema? E são mais ou menos quantos imóveis?",
			},
			{
				day: -1,
				channel: "WHATSAPP",
				title: "Véspera: lembrete com a pauta",
				message:
					"{nome}, amanhã é a nossa conversa. Em 30 minutos vou te mostrar como ficam os contratos, os recebimentos do mês e o relatório por sócio da {empresa}, tudo num lugar só. Se alguém mais decide junto com você, vale chamar. Continua bom o horário?",
			},
			{
				day: 0,
				channel: "WHATSAPP",
				title: "Dia da reunião: link e confirmação",
				message:
					"Bom dia, {nome}! Daqui a pouco estou te esperando. O link está no convite da agenda; se preferir, te mando por aqui. Qualquer imprevisto me avisa que a gente remarca, sem problema.",
			},
		],
	},
	{
		key: CADENCE_KEYS.NO_SHOW,
		name: "Faltou à reunião (recuperação)",
		description:
			"Quando o lead não aparece: mensagem leve no mesmo dia, ligação no dia seguinte e duas tentativas de reagendar, sem cobrança.",
		anchor: "start",
		steps: [
			{
				day: 0,
				channel: "WHATSAPP",
				title: 'Mesmo dia: "aconteceu alguma coisa?"',
				message:
					"Oi, {nome}, tudo bem? Te esperei na nossa conversa de hoje, imagino que a agenda apertou. Quer remarcar? Tenho amanhã às 10h ou às 16h, qual fica melhor?",
			},
			{
				day: 1,
				channel: "CALL",
				title: "Ligação para reagendar",
				message:
					"Ligar uma vez. Se atender: pedir desculpas pelo horário, perguntar se ainda faz sentido organizar os aluguéis da {empresa} agora e já marcar na hora. Se não atender, não deixar recado longo.",
			},
			{
				day: 3,
				channel: "WHATSAPP",
				title: "Valor antes do pedido",
				message:
					"{nome}, para você ter uma ideia do que ia ver na demonstração: quem administra imóveis próprios costuma gastar algumas horas por mês só conferindo quem pagou, reajustando contrato e montando o repasse dos sócios. No RE Patrimonial isso sai num relatório. Faz sentido a gente ver isso em 30 minutos esta semana?",
			},
			{
				day: 6,
				channel: "WHATSAPP",
				title: "Último toque: deixar a porta aberta",
				message:
					"{nome}, não quero ficar insistindo. Vou encerrar o agendamento por aqui; quando organizar os aluguéis da {empresa} virar prioridade, é só me chamar que eu monto a demonstração com os seus números. Abraço, {vendedor}.",
			},
		],
	},
	{
		key: CADENCE_KEYS.INBOUND,
		name: "Entrou por WhatsApp ou site (contato rápido)",
		description:
			"Lead que acabou de pedir contato: responder em minutos, qualificar e agendar a demonstração. Velocidade importa mais que o texto perfeito.",
		anchor: "start",
		steps: [
			{
				day: 0,
				channel: "WHATSAPP",
				title: "Resposta imediata (até 5 minutos)",
				message:
					"Oi, {nome}! Aqui é {vendedor}, do RE Patrimonial. Recebi seu contato agora. Para te ajudar do jeito certo: você cuida dos imóveis de aluguel da família ou de uma holding? São mais ou menos quantos imóveis?",
			},
			{
				day: 0,
				channel: "CALL",
				title: "Ligação no mesmo dia, se não respondeu em 1 hora",
				message:
					"Ligar se a mensagem não foi respondida em 1 hora. Objetivo: entender como controlam hoje (planilha, imobiliária, outro sistema) e marcar a demonstração de 30 minutos.",
			},
			{
				day: 1,
				channel: "WHATSAPP",
				title: "Pergunta de sim ou não",
				message:
					"{nome}, ontem você pediu contato sobre o RE Patrimonial. Hoje o maior trabalho de vocês é saber quem pagou o aluguel, reajustar contratos ou fechar o repasse entre os sócios? Me diz qual que eu te mostro exatamente essa parte.",
			},
			{
				day: 3,
				channel: "EMAIL",
				title: "E-mail com convite para a demonstração",
				message:
					"Assunto: Os aluguéis da {empresa} num lugar só\n\nOi, {nome},\n\nVocê pediu contato e ainda não conseguimos conversar. Em 30 minutos eu te mostro contratos, vencimentos, recebimentos e o relatório por sócio funcionando com um exemplo parecido com o seu.\n\nQual horário fica bom para você esta semana?\n\n{vendedor}\nRE Patrimonial",
			},
			{
				day: 7,
				channel: "WHATSAPP",
				title: "Despedida com porta aberta",
				message:
					'{nome}, vou parar de te mandar mensagem para não atrapalhar. Se ainda quiser organizar a gestão dos imóveis, é só responder aqui com "quero ver" que eu marco a demonstração. Abraço!',
			},
		],
	},
	{
		key: CADENCE_KEYS.REFERRAL,
		name: "Indicação de parceiro ou interna (mais suave)",
		description:
			"Lead que veio por indicação: o primeiro contato cita quem indicou e o ritmo é mais espaçado, para preservar a relação com o parceiro.",
		anchor: "start",
		steps: [
			{
				day: 0,
				channel: "WHATSAPP",
				title: "Apresentação citando quem indicou",
				message:
					"Oi, {nome}, tudo bem? Aqui é {vendedor}, do RE Patrimonial. {indicador} comentou que talvez a gente possa ajudar a {empresa} a organizar a gestão dos imóveis de aluguel. Posso te fazer duas perguntas rápidas para ver se faz sentido?",
			},
			{
				day: 3,
				channel: "WHATSAPP",
				title: "Retomar com algo útil",
				message:
					"{nome}, separei uma coisa que costuma ajudar quem administra imóveis próprios: um resumo de como controlar vencimentos, reajustes e repasses sem planilha. Quer que eu te mostre em 20 minutos, no horário que for melhor para você?",
			},
			{
				day: 7,
				channel: "CALL",
				title: "Ligação curta",
				message:
					"Ligar uma vez, citando {indicador}. Perguntar se é um bom momento para olhar a gestão dos aluguéis e oferecer a demonstração. Se não for o momento, perguntar quando retomar.",
			},
			{
				day: 14,
				channel: "WHATSAPP",
				title: "Encerrar sem pressão",
				message:
					"{nome}, não quero tomar seu tempo. Fico à disposição; quando quiser ver o RE Patrimonial, me chama por aqui. E obrigado ao {indicador} pela ponte!",
			},
		],
	},
	{
		key: CADENCE_KEYS.REACTIVATION,
		name: "Perdido reaberto ou saindo da nutrição (reativação)",
		description:
			"Lead que já conversou com a gente e esfriou: retomar pelo motivo da pausa, com novidade ou condição concreta, sem repetir a apresentação.",
		anchor: "start",
		steps: [
			{
				day: 0,
				channel: "WHATSAPP",
				title: "Retomar pelo motivo da pausa",
				message:
					"Oi, {nome}, aqui é {vendedor}, do RE Patrimonial. Da última vez a gente parou porque não era o momento para a {empresa}. Mudou alguma coisa na gestão dos aluguéis de lá para cá?",
			},
			{
				day: 4,
				channel: "WHATSAPP",
				title: "Novidade ou condição concreta",
				message:
					"{nome}, desde a nossa conversa o RE Patrimonial ganhou melhorias que resolvem pontos que muita gente pedia. Se quiser, eu reabro um trial de alguns dias já com a implantação da sua base feita por nós, para você não ter trabalho de cadastro. Topa?",
			},
			{
				day: 10,
				channel: "CALL",
				title: "Ligação de reativação",
				message:
					"Ligar uma vez. Relembrar o que a {empresa} buscava, perguntar o que pesou na decisão e se ainda é um problema. Se for, marcar a demonstração atualizada.",
			},
			{
				day: 20,
				channel: "WHATSAPP",
				title: "Última tentativa",
				message:
					"{nome}, vou deixar você em paz por um tempo. Se a gestão dos imóveis voltar para a lista de prioridades, me chama aqui que retomo de onde paramos, sem começar do zero.",
			},
		],
	},
	{
		key: CADENCE_KEYS.COLD_BASE,
		name: "Base fria (prospecção)",
		description:
			"Contato que não pediu nada: abrir com relevância e uma pergunta simples, mostrar valor em cada toque e terminar com despedida.",
		anchor: "start",
		steps: [
			{
				day: 0,
				channel: "WHATSAPP",
				title: "Abertura com pergunta simples",
				message:
					"Oi, {nome}! Aqui é {vendedor}, do RE Patrimonial. A gente ajuda famílias e holdings que têm imóveis de aluguel a controlar contratos, recebimentos e repasses sem planilha. Hoje isso é um assunto aí na {empresa}?",
			},
			{
				day: 2,
				channel: "WHATSAPP",
				title: "Dor comum do perfil",
				message:
					"{nome}, uma coisa que ouço muito de quem administra imóveis próprios: no fim do mês alguém perde horas conferindo extrato para saber quem pagou e quanto vai para cada sócio. Acontece aí também?",
			},
			{
				day: 5,
				channel: "CALL",
				title: "Ligação de conexão",
				message:
					"Ligar uma vez. Apresentar-se em uma frase, perguntar como controlam os aluguéis hoje e, se houver dor, oferecer a demonstração de 30 minutos.",
			},
			{
				day: 9,
				channel: "EMAIL",
				title: "E-mail com prova social",
				message:
					"Assunto: Como outras famílias organizam os aluguéis\n\nOi, {nome},\n\nHoldings e famílias que administram os próprios imóveis usam o RE Patrimonial para ver num só lugar contratos, vencimentos, inadimplência e o relatório de cada sócio.\n\nSe fizer sentido para a {empresa}, te mostro em 30 minutos. Qual o melhor dia?\n\n{vendedor}\nRE Patrimonial",
			},
			{
				day: 14,
				channel: "WHATSAPP",
				title: "Despedida (break-up)",
				message:
					"{nome}, imagino que não seja prioridade agora, então paro por aqui. Se um dia quiser tirar a gestão dos aluguéis da planilha, é só responder esta mensagem. Abraço, {vendedor}.",
			},
		],
	},
	{
		key: CADENCE_KEYS.RETOMADA,
		name: "Retomada D0/D2/D5/D10",
		description:
			"Lead em andamento que parou de responder (depois da demonstração, do trial ou da proposta). Sem resposta depois do D10, o CRM sugere marcar como perdido.",
		anchor: "start",
		steps: [
			{
				day: 0,
				channel: "WHATSAPP",
				title: "Primeiro contato de retomada",
				message:
					"Oi, {nome}, tudo bem? Aqui é {vendedor}, do RE Patrimonial. Fiquei de te dar um retorno sobre a gestão dos imóveis da {empresa}. Ainda faz sentido a gente seguir?",
			},
			{
				day: 2,
				channel: "CALL",
				title: "Novo contato por ligação",
				message:
					"Ligar uma vez. Relembrar o ponto em que paramos (demonstração, trial ou proposta) e perguntar qual é a dúvida que ficou.",
			},
			{
				day: 5,
				channel: "WHATSAPP",
				title: "Novo contato com valor",
				message:
					"{nome}, uma dúvida que costuma travar a decisão é o trabalho de cadastrar os imóveis. Se for isso, a gente faz a implantação da base para você. Quer que eu te explique como funciona?",
			},
			{
				day: 10,
				channel: "WHATSAPP",
				title: "Último contato",
				message:
					"{nome}, como não consegui falar com você, vou encerrar por aqui para não incomodar. Quando quiser retomar, me chama que seguimos de onde paramos. Abraço, {vendedor}.",
			},
		],
	},
];

export const PLAYBOOK_SCRIPTS: ScriptContent[] = [
	{
		stage: "QUALIFICATION",
		title: "Qualificação (pré-atendimento)",
		items: [
			{
				id: "q-perfil",
				text: "Perfil: holding patrimonial, família ou investidor pessoa física?",
				hint: '"Os imóveis estão numa holding ou no nome das pessoas da família?"',
			},
			{
				id: "q-papel",
				text: "Papel na gestão: decide, opera no dia a dia ou os dois?",
				hint: '"Quem cuida dos aluguéis no dia a dia e quem aprova uma ferramenta nova?"',
			},
			{
				id: "q-volume",
				text: "Quantos imóveis e contratos de aluguel administra",
				hint: "Define o plano: carteira pequena tende ao Basic; com IA e mais sócios, Pro ou Premium; grupos grandes, Enterprise.",
			},
			{
				id: "q-hoje",
				text: "Como controla hoje: planilha, imobiliária, outro sistema",
				hint: '"Me conta como é o fim do mês: como vocês sabem quem pagou e quanto vai para cada sócio?"',
			},
			{
				id: "q-dor",
				text: "Dor principal e impacto (tempo, inadimplência, erro no repasse, IR)",
				hint: 'Pergunte o efeito: "E o que acontece quando isso atrasa ou sai errado?"',
			},
			{
				id: "q-decisao",
				text: "Quem mais participa da decisão (sócios, contador, família)",
				hint: 'Convide os decisores para a demonstração: evita o "vou falar com os sócios" no fim.',
			},
			{
				id: "q-prazo",
				text: "Quando pretende começar e o que motiva agora",
				hint: "Um gatilho real (virada de ano, IR, novo imóvel, saída da imobiliária) ajuda a manter o ritmo.",
			},
			{ id: "q-chegou", text: "Como chegou até nós", hint: 'Preencha o campo "Como chegou" na qualificação.' },
			{
				id: "q-proximo",
				text: "Demonstração agendada com data e participantes",
				hint: "Saia da conversa com o convite enviado; sem data marcada, o lead esfria.",
			},
		],
	},
	{
		stage: "MEETING",
		title: "Roteiro da demonstração",
		items: [
			{
				id: "m-abertura",
				text: "Abertura: confirmar tempo, objetivo e quem está na sala",
				hint: '"Temos 30 minutos. A ideia é ver se o RE Patrimonial resolve X para vocês; no fim a gente decide junto o próximo passo."',
			},
			{
				id: "m-recap",
				text: "Recapitular a dor levantada na qualificação e confirmar se mudou algo",
			},
			{
				id: "m-contratos",
				text: "Mostrar contratos, vencimentos e reajustes ligados à rotina do cliente",
				hint: 'Mostre o resultado ("você não perde mais um reajuste"), não o menu.',
			},
			{
				id: "m-recebimentos",
				text: "Mostrar recebimentos, inadimplência e o relatório por sócio",
			},
			{
				id: "m-ia",
				text: "Mostrar a IA (disponível a partir do Pro) quando fizer sentido para o cliente",
			},
			{
				id: "m-prova",
				text: "Prova social: exemplo de família ou holding parecida",
			},
			{
				id: "m-check",
				text: 'Pergunta de checagem: "Isso resolve o que você me contou?"',
				hint: 'Se a resposta for "mais ou menos", descubra o que falta antes de seguir.',
			},
			{
				id: "m-objecoes",
				text: "Tratar objeções e registrar no lead",
			},
			{
				id: "m-trial",
				text: "Combinar o trial (5 a 7 dias): demo com dados de exemplo ou com os dados do cliente",
				hint: "Ofereça a implantação da base feita por nós para quem acha o cadastro trabalhoso.",
			},
			{
				id: "m-checkin",
				text: "Marcar o check-in do trial e definir quem decide no fim",
			},
		],
	},
	{
		stage: "CLOSING",
		title: "Fechamento",
		items: [
			{
				id: "c-resultado",
				text: "Recapitular o que o cliente conseguiu no trial (com as palavras dele)",
			},
			{
				id: "c-plano",
				text: "Recomendar o plano: Basic, Pro, Premium ou Enterprise",
				hint: "Recomende um plano só, explicando o porquê. IA só existe a partir do Pro.",
			},
			{
				id: "c-preco",
				text: "Apresentar o investimento comparando com o custo de hoje (horas, erros, inadimplência)",
				hint: "Mostre o anual e o mensal; o anual como recomendação.",
			},
			{
				id: "c-decisor",
				text: "Confirmar decisores e se os sócios já viram",
				hint: "Se os sócios não viram, ofereça uma conversa curta com eles.",
			},
			{
				id: "c-pendencias",
				text: "Resolver pendências: nota fiscal, segurança dos dados, implantação",
			},
			{
				id: "c-proposta",
				text: "Enviar a proposta e combinar a data da resposta",
			},
			{
				id: "c-inicio",
				text: "Definir data de início e onboarding (implantação da base, se contratada)",
			},
			{
				id: "c-indicacao",
				text: "Pedir indicação de outra família ou holding",
			},
		],
	},
];

export const PLAYBOOK_OBJECTIONS: ObjectionContent[] = [
	{
		key: "preco-ia-basic",
		stage: "CLOSING",
		title: "Preço: quer o Basic com IA",
		customerSays: '"Achei caro. Não dá para ter a IA no Basic?"',
		response:
			'Acolha e separe as duas coisas. "Faz sentido querer a IA. Ela está a partir do Pro porque é onde entram os recursos que mais economizam tempo. Me ajuda a entender: o que você usaria da IA no dia a dia?" Se o uso for pontual, recomende o Basic agora e o upgrade quando a carteira crescer. Se for central, compare a diferença de preço com as horas que ele gasta hoje e mostre o Pro no anual.',
		feature: "Limite de IA por plano",
	},
	{
		key: "cadastro-trabalhoso",
		stage: null,
		title: "Cadastro inicial trabalhoso",
		customerSays: '"Cadastrar todos os imóveis e contratos é trabalho extra."',
		response:
			'Concorde que o começo dá trabalho e tire o peso dele: "A gente faz a implantação da sua base para você. Você manda a planilha ou os contratos e recebe o sistema pronto." Depois mostre que o trabalho é feito uma vez, enquanto a conferência manual de todo mês para de existir.',
	},
	{
		key: "sem-tempo-trial",
		stage: "TRIAL",
		title: "Sem tempo para usar o trial",
		customerSays: '"Essa semana está corrida, não consegui mexer."',
		response:
			'Não cobre, facilite. "Que tal 20 minutos comigo, de tela compartilhada, e a gente faz junto o que você faria sozinho?" Proponha estender o trial pelos dias que faltaram e montar a demo com os dados dele para ele só conferir.',
	},
	{
		key: "nunca-acessou-trial",
		stage: "TRIAL",
		title: "Nunca acessou o trial",
		customerSays: "(Sem resposta, trial sem acesso)",
		response:
			'Confirme primeiro se o acesso chegou: "Recebeu o e-mail de acesso? Às vezes cai no spam." Reenvie o link e ofereça fazer o primeiro acesso junto, por vídeo, em 15 minutos. Se continuar sem acesso, reinicie o trial quando ele tiver agenda, em vez de deixar expirar.',
	},
	{
		key: "nota-fiscal",
		stage: null,
		title: "Falta nota fiscal ou compliance fiscal",
		customerSays: '"Preciso emitir nota fiscal e ficar em dia com o fiscal."',
		response:
			"Seja transparente sobre o que existe hoje e registre o pedido. Pergunte como fazem hoje (contador, prefeitura, outro sistema) e mostre o que o RE Patrimonial entrega para facilitar esse trabalho (relatórios de recebimento e do IR para o contador). Combine retorno quando houver novidade.",
		feature: "Nota fiscal",
	},
	{
		key: "integracao-whatsapp",
		stage: null,
		title: "Quer integração com WhatsApp",
		customerSays: '"Seria ótimo cobrar e avisar os inquilinos pelo WhatsApp."',
		response:
			"Entenda o uso: cobrança, lembrete de vencimento ou recibo? Registre o pedido e mostre como o sistema já ajuda no controle de vencimentos e inadimplência, para ele saber exatamente quem precisa receber a mensagem. Não prometa data.",
		feature: "Integração com WhatsApp",
	},
	{
		key: "gestao-obras",
		stage: "QUALIFICATION",
		title: "Fora do escopo: gestão de obras",
		customerSays: '"Preciso controlar obras e reformas."',
		response:
			"Seja honesto: o foco do RE Patrimonial é a gestão do patrimônio de aluguel (contratos, recebimentos, repasses, IR). Pergunte se a obra é a dor principal ou um complemento. Se for a principal, registre o pedido e não force a venda; se for complemento, siga com o que resolvemos bem.",
		feature: "Gestão de obras",
	},
	{
		key: "falar-com-socios",
		stage: "CLOSING",
		title: '"Vou falar com os sócios"',
		customerSays: '"Preciso alinhar com meus sócios antes."',
		response:
			'Trate como parte do processo, não como recusa. "Claro. O que você acha que eles vão perguntar?" Ofereça uma conversa de 20 minutos com os sócios ou um resumo de uma página com resultado, plano e investimento. Saia com data marcada para a resposta.',
	},
	{
		key: "prefiro-planilha",
		stage: "QUALIFICATION",
		title: '"Prefiro planilha"',
		customerSays: '"A planilha já resolve."',
		response:
			"Não ataque a planilha. Pergunte quanto tempo ela consome e o que acontece quando alguém erra uma fórmula ou esquece um reajuste. Mostre que dá para importar a planilha atual e continuar exportando relatórios. O ganho é parar de conferir à mão, não abandonar o controle.",
	},
	{
		key: "seguranca-dados",
		stage: null,
		title: "Desconfiança de enviar os dados",
		customerSays: '"Não me sinto seguro em colocar os dados dos imóveis num sistema."',
		response:
			"Valide a preocupação e explique com calma como os dados são protegidos e quem tem acesso. Sugira começar o trial com dados de exemplo e só depois subir a base real. Se ajudar, ofereça uma conversa com o contador ou com quem cuida de TI na família.",
	},
	{
		key: "imobiliaria",
		stage: "QUALIFICATION",
		title: "Já tenho imobiliária que administra",
		customerSays: '"A imobiliária já cuida de tudo."',
		response:
			"Pergunte como ele acompanha o que a imobiliária faz: repasses, taxas, reajustes. O RE Patrimonial dá ao dono a visão consolidada de todos os imóveis, inclusive dos que estão com mais de uma imobiliária ou administrados direto pela família.",
	},
	{
		key: "manda-por-email",
		stage: "MEETING",
		title: '"Me manda por e-mail que eu vejo"',
		customerSays: '"Me manda um material que depois eu olho."',
		response:
			'Mande, mas com um próximo passo: "Envio sim. Para não ficar genérico, posso te mandar um resumo com os pontos da sua operação e marcar 15 minutos para tirar dúvidas?" Deixe o horário sugerido na própria mensagem.',
	},
	{
		key: "nao-e-o-momento",
		stage: null,
		title: '"Agora não é o momento"',
		customerSays: '"Vamos deixar para mais para frente."',
		response:
			"Pergunte o que precisa acontecer para virar o momento (fechar o ano, IR, novo imóvel). Combine uma data concreta para retomar e mova o lead para nutrição com a data, em vez de deixá-lo parado no pipeline.",
	},
];
