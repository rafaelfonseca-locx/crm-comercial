import type { LucideIcon } from "lucide-react";
import { Gauge, KanbanSquare, MousePointerClick } from "lucide-react";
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
		body: "Aqui fica todo o ciclo de venda dos serviços B2B, do primeiro contato ao contrato assinado. Em 1 minuto você conhece o essencial.",
		tips: [
			"Um card = um negócio (empresa + serviço)",
			"O menu mostra primeiro o que você usa todo dia; o resto fica em Prospecção, Mais e Gestão",
			"Você pode rever este tour quando quiser, no menu do seu nome",
		],
		icon: MousePointerClick,
	},
	{
		id: "inicio",
		label: "Início",
		title: "O que fazer agora",
		body: "O Início abre no painel do seu papel. Vendedor: a meta do mês e uma lista única de próximas ações, com atrasados, reuniões de hoje, propostas vencendo e negócios parados. Gestor: onde atuar na semana, o funil e o time.",
		icon: Gauge,
		shot: "inicio",
		to: "/",
	},
	{
		id: "funil",
		label: "Funil",
		title: "Arraste o card para avançar",
		body: "Cinco etapas: Novo lead, Pré-atendimento, Apresentação, Envio de proposta e Contrato. O card mostra empresa, serviço, valor e o próximo passo; o resto só aparece quando pede ação.",
		tips: ["O botão amarelo no menu cadastra um negócio de qualquer tela", "Ctrl K busca qualquer empresa ou negócio"],
		icon: KanbanSquare,
		shot: "funil",
		to: "/funil",
	},
	{
		id: "negocio",
		label: "O negócio",
		title: "Tudo do negócio em uma tela",
		body: "No centro, registre ligações, e-mails e reuniões e agende o próximo passo. Na lateral, as abas Resumo, Proposta, Contrato e Empresa. Se faltar algo para a próxima etapa, o CRM avisa o quê.",
		icon: MousePointerClick,
		shot: "negocio",
		to: "/funil",
	},
	{
		id: "pronto",
		label: "Pronto",
		title: "Tudo pronto para começar",
		body: "Comece pelo funil ou cadastre seu primeiro negócio. O Playbook, em Mais, tem roteiros e respostas para objeções.",
		icon: MousePointerClick,
	},
];

export const TOUR_SHOTS = shots as Record<ShotId, { hotspot: Box | null; drag?: Box | null }>;
export type Box = { x: number; y: number; w: number; h: number };
