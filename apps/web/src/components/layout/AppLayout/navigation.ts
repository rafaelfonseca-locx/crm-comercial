import {
	BookOpen,
	CalendarClock,
	ChartColumn,
	FileText,
	FlaskConical,
	Gauge,
	Handshake,
	HeartHandshake,
	KanbanSquare,
	type LucideIcon,
	Plug,
	Rows3,
	Users,
} from "lucide-react";

export type NavItem = { id: string; label: string; to: string; icon: LucideIcon; managerOnly?: boolean };
export type NavSection = { title: string; items: NavItem[] };

export const NAVIGATION: NavSection[] = [
	{
		title: "Comercial",
		items: [
			{ id: "dashboard", label: "Início", to: "/", icon: Gauge },
			{ id: "pipeline", label: "Pipeline", to: "/pipeline", icon: KanbanSquare },
			{ id: "leads", label: "Leads", to: "/leads", icon: Rows3 },
			{ id: "trials", label: "Trials", to: "/trials", icon: FlaskConical },
			{ id: "postsale", label: "Pós-venda", to: "/pos-venda", icon: HeartHandshake },
			{ id: "agenda", label: "Agenda", to: "/agenda", icon: CalendarClock },
			{ id: "partners", label: "Parceiros", to: "/parceiros", icon: Handshake },
			{ id: "playbook", label: "Playbook", to: "/playbook", icon: BookOpen },
			{ id: "views", label: "Visões", to: "/visoes", icon: ChartColumn },
		],
	},
	{
		title: "Gestão",
		items: [
			{ id: "team", label: "Equipe", to: "/equipe", icon: Users },
			{ id: "terms", label: "Termos", to: "/termos", icon: FileText },
			{ id: "integrations", label: "Integrações", to: "/integracoes", icon: Plug },
		],
	},
];
