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
export type NavSection = { title: string; items: NavItem[]; managerOnly?: boolean };

export const NAVIGATION: NavSection[] = [
	{
		title: "Comercial",
		items: [
			{ id: "dashboard", label: "Início", to: "/", icon: Gauge },
			{ id: "pipeline", label: "Funil", to: "/funil", icon: KanbanSquare },
			{ id: "deals", label: "Negócios", to: "/negocios", icon: Rows3 },
			{ id: "companies", label: "Empresas", to: "/empresas", icon: Building2 },
			{ id: "agenda", label: "Agenda", to: "/agenda", icon: CalendarClock },
			{ id: "prospects", label: "Prospecção", to: "/prospeccao", icon: Telescope },
			{ id: "views", label: "Visões", to: "/visoes", icon: ChartColumn },
			{ id: "playbook", label: "Playbook", to: "/playbook", icon: BookOpen },
		],
	},
	{
		title: "Clientes",
		items: [
			{ id: "portfolio", label: "Carteira", to: "/carteira", icon: HeartPulse },
			{ id: "partners", label: "Parceiros", to: "/parceiros", icon: Handshake },
			{ id: "events", label: "Feiras e eventos", to: "/eventos", icon: CalendarDays },
		],
	},
	{
		title: "Contratos",
		items: [
			{ id: "contracts", label: "Contratos", to: "/contratos", icon: FileSignature },
			{ id: "report", label: "Relatório semanal", to: "/relatorio", icon: ClipboardList },
		],
	},
	{
		title: "Gestão",
		managerOnly: true,
		items: [
			{ id: "services", label: "Serviços", to: "/servicos", icon: Package },
			{ id: "goals", label: "Metas", to: "/metas", icon: Target },
			{ id: "team", label: "Equipe", to: "/equipe", icon: Users },
			{ id: "settings", label: "Configurações", to: "/configuracoes", icon: Settings },
		],
	},
];
