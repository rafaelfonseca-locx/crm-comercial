import type { LucideIcon } from "lucide-react";
import {
	CalendarClock,
	ChartColumn,
	FileSignature,
	Gauge,
	HeartPulse,
	KanbanSquare,
	MousePointerClick,
	PlusCircle,
	Rows3,
	Target,
	Telescope,
} from "lucide-react";
import shots from "./tour-shots.json";

export type ShotId = keyof typeof shots;

export type TourStep = {
	id: string;
	/** Nome curto, usado na barra de progresso */
	label: string;
	title: string;
	body: string;
	tips?: string[];
	icon: LucideIcon;
	/** Print da tela (public/tour/<shot>.jpg), gerado por scripts/tour-screenshots.mjs */
	shot?: ShotId;
	/** Tela que o botão "Abrir esta tela" leva */
	to?: string;
	managerOnly?: boolean;
};

/**
 * Passos do tour de primeiro acesso. Para trocar os prints, rode scripts/tour-screenshots.mjs
 * (ele também recalcula a posição dos destaques em tour-shots.json).
 */
export const TOUR_STEPS: TourStep[] = [
	{
		id: "boas-vindas",
		label: "Boas-vindas",
		title: "Bem-vindo ao CRM comercial da LocX",
		body: "Aqui fica todo o ciclo de venda dos serviços B2B: do primeiro contato ao contrato assinado e à carteira de clientes. São 2 minutos para conhecer o essencial.",
		tips: [
			"Um card = um negócio (empresa + serviço)",
			"Tarefas e lembretes não deixam nenhum cliente esfriar",
			"Você pode rever este tour quando quiser, no menu do seu nome",
		],
		icon: MousePointerClick,
	},
	{
		id: "inicio",
		label: "Início",
		title: "Seu painel do dia",
		body: "Ao entrar, você vê o seu dia: reuniões de hoje, follow-ups vencidos, negócios sem próximo passo e os parados além do prazo. Logo abaixo, a sua performance contra a meta.",
		tips: ["Negócio sem tarefa ou reunião futura aparece em Sem próximo passo: agende o próximo passo"],
		icon: Gauge,
		shot: "inicio",
		to: "/",
	},
	{
		id: "novo-negocio",
		label: "Novo negócio",
		title: "Cadastre um negócio em segundos",
		body: "O botão amarelo no topo do menu abre o cadastro de qualquer tela. Escolha a empresa (ou crie na hora) e o serviço. O resto pode ser preenchido depois.",
		tips: ["Os valores sugeridos do serviço já entram no negócio e podem ser ajustados no card"],
		icon: PlusCircle,
		shot: "novo-negocio",
	},
	{
		id: "funil",
		label: "Funil",
		title: "Arraste o card para avançar",
		body: "O funil tem cinco etapas: Novo lead, Pré-atendimento, Apresentação, Envio de proposta e Contrato. Arraste o card para a próxima coluna quando o negócio avançar.",
		tips: [
			"Se faltar um campo obrigatório para a etapa, o CRM avisa o que preencher",
			"O card mostra só o que pede ação: próximo passo, atraso e negócios parados ou quentes",
		],
		icon: KanbanSquare,
		shot: "funil",
		to: "/funil",
	},
	{
		id: "negocio",
		label: "O negócio",
		title: "Tudo do negócio em uma tela",
		body: "Registre ligações, e-mails, WhatsApp e reuniões, agende o próximo passo e acompanhe o histórico. À direita ficam o valor, a cadência de follow-up e a proposta.",
		tips: ["Marque “Agendar para depois” para criar uma tarefa em vez de um registro"],
		icon: MousePointerClick,
		shot: "negocio",
		to: "/funil",
	},
	{
		id: "agenda",
		label: "Agenda",
		title: "Nada fica para trás",
		body: "A agenda junta as tarefas, retornos e reuniões de todos os seus negócios: atrasadas primeiro, depois as dos próximos dias. O número vermelho no menu mostra quantas pedem atenção hoje.",
		icon: CalendarClock,
		shot: "agenda",
		to: "/agenda",
	},
	{
		id: "negocios",
		label: "Negócios",
		title: "A lista completa, com ações em lote",
		body: "Filtre por responsável, serviço, temperatura ou situação. Marque vários negócios para transferir de dono, colocar em stand by ou mudar o mês previsto de uma vez.",
		icon: Rows3,
		shot: "negocios",
		to: "/negocios",
	},
	{
		id: "prospeccao",
		label: "Prospecção",
		title: "A fila do SDR",
		body: "Cada empresa da lista recebe as tentativas de contato. Quando houver interesse, passe o bastão ao executivo: o negócio nasce no pré-atendimento com o resumo da conversa.",
		icon: Telescope,
		shot: "prospeccao",
		to: "/prospeccao",
	},
	{
		id: "contratos",
		label: "Contratos",
		title: "Do pedido de minuta à assinatura",
		body: "Peça a minuta ao jurídico direto do negócio e acompanhe a esteira. A cor de cada contrato mostra se está no prazo ou parado há tempo demais.",
		icon: FileSignature,
		shot: "contratos",
		to: "/contratos",
	},
	{
		id: "carteira",
		label: "Carteira",
		title: "Clientes ativos sempre saudáveis",
		body: "Quem fechou vira cliente na carteira, com saúde (saudável, atenção, em risco), plano de ação e próximo passo. É daqui que saem as novas vendas para a mesma empresa.",
		icon: HeartPulse,
		shot: "carteira",
		to: "/carteira",
	},
	{
		id: "visoes",
		label: "Visões",
		title: "Monte seus próprios gráficos",
		body: "Escolha o assunto, a medida e como agrupar (serviço, etapa, responsável, mês…). Salve a visão e compartilhe com o time.",
		icon: ChartColumn,
		shot: "visoes",
		to: "/visoes",
	},
	{
		id: "metas",
		label: "Metas",
		title: "Metas por linha e por executivo",
		body: "Como gestor, você define a meta de cada mês por linha de serviço e por executivo. Os painéis comparam o ganho com a meta e mostram a previsão.",
		icon: Target,
		shot: "metas",
		to: "/metas",
		managerOnly: true,
	},
	{
		id: "pronto",
		label: "Pronto",
		title: "Tudo pronto para começar",
		body: "Comece pelo funil ou cadastre seu primeiro negócio. Se tiver dúvida, o ícone (i) ao lado dos títulos explica cada etapa e o Playbook tem roteiros e respostas para objeções.",
		icon: MousePointerClick,
	},
];

export const TOUR_SHOTS = shots as Record<ShotId, { hotspot: Box | null; drag?: Box | null }>;
export type Box = { x: number; y: number; w: number; h: number };
