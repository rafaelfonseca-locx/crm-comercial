import {
	BookOpen,
	Building2,
	CalendarClock,
	CalendarDays,
	ChartColumn,
	ClipboardList,
	FileSignature,
	Gauge,
	Handshake,
	HeartPulse,
	KanbanSquare,
	type LucideIcon,
	Package,
	Rows3,
	Settings,
	Target,
	Telescope,
	Users,
} from "lucide-react";

export type NavItem = { id: string; label: string; to: string; icon: LucideIcon };
/**
 * Seções do menu. A primeira (sem título) traz os destinos de todo dia e fica sempre aberta.
 * As demais são recolhíveis (`collapsible`): abrem sozinhas quando a página atual está nelas.
 */
export type NavSection = { title: string; items: NavItem[]; managerOnly?: boolean; collapsible?: boolean };

export const NAVIGATION: NavSection[] = [
	{
		title: "",
		items: [
			{ id: "dashboard", label: "Início", to: "/", icon: Gauge },
			{ id: "pipeline", label: "Funil", to: "/funil", icon: KanbanSquare },
			{ id: "deals", label: "Negócios", to: "/negocios", icon: Rows3 },
			{ id: "agenda", label: "Agenda", to: "/agenda", icon: CalendarClock },
			{ id: "companies", label: "Empresas", to: "/empresas", icon: Building2 },
			{ id: "portfolio", label: "Carteira", to: "/carteira", icon: HeartPulse },
		],
	},
	{
		title: "Prospecção",
		collapsible: true,
		items: [
			{ id: "prospects", label: "Fila de prospecção", to: "/prospeccao", icon: Telescope },
			{ id: "events", label: "Feiras e eventos", to: "/eventos", icon: CalendarDays },
			{ id: "partners", label: "Parceiros", to: "/parceiros", icon: Handshake },
		],
	},
	{
		title: "Mais",
		collapsible: true,
		items: [
			{ id: "contracts", label: "Contratos", to: "/contratos", icon: FileSignature },
			{ id: "views", label: "Visões", to: "/visoes", icon: ChartColumn },
			{ id: "report", label: "Resumo da semana", to: "/relatorio", icon: ClipboardList },
			{ id: "playbook", label: "Playbook", to: "/playbook", icon: BookOpen },
		],
	},
	{
		title: "Gestão",
		managerOnly: true,
		collapsible: true,
		items: [
			{ id: "services", label: "Serviços", to: "/servicos", icon: Package },
			{ id: "goals", label: "Metas", to: "/metas", icon: Target },
			{ id: "team", label: "Equipe", to: "/equipe", icon: Users },
			{ id: "settings", label: "Configurações", to: "/configuracoes", icon: Settings },
		],
	},
];
