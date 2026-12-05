import {
	Building2,
	CalendarClock,
	Gauge,
	KanbanSquare,
	type LucideIcon,
	Package,
	Rows3,
	Target,
	Users,
} from "lucide-react";

export type NavItem = { id: string; label: string; to: string; icon: LucideIcon };
export type NavSection = { title: string; items: NavItem[] };

export const NAVIGATION: NavSection[] = [
	{
		title: "Comercial",
		items: [
			{ id: "dashboard", label: "Início", to: "/", icon: Gauge },
			{ id: "pipeline", label: "Funil", to: "/funil", icon: KanbanSquare },
			{ id: "deals", label: "Negócios", to: "/negocios", icon: Rows3 },
			{ id: "companies", label: "Empresas", to: "/empresas", icon: Building2 },
			{ id: "agenda", label: "Agenda", to: "/agenda", icon: CalendarClock },
		],
	},
	{
		title: "Gestão",
		items: [
			{ id: "services", label: "Serviços", to: "/servicos", icon: Package },
			{ id: "goals", label: "Metas", to: "/metas", icon: Target },
			{ id: "team", label: "Equipe", to: "/equipe", icon: Users },
		],
	},
];
