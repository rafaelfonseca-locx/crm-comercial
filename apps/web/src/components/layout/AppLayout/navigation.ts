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
/**
 * Seções do menu. A primeira (sem título) traz os destinos de todo dia e fica sempre aberta.
 * As demais são recolhíveis (`collapsible`): abrem sozinhas quando a página atual está nelas.
 */
export type NavSection = { title: string; items: NavItem[]; collapsible?: boolean };

export const NAVIGATION: NavSection[] = [
	{
		title: "",
		items: [
			{ id: "dashboard", label: "Início", to: "/", icon: Gauge },
			{ id: "pipeline", label: "Funil", to: "/pipeline", icon: KanbanSquare },
			{ id: "leads", label: "Leads", to: "/leads", icon: Rows3 },
			{ id: "agenda", label: "Agenda", to: "/agenda", icon: CalendarClock },
			{ id: "postsale", label: "Carteira", to: "/pos-venda", icon: HeartHandshake },
		],
	},
	{
		title: "Mais",
		collapsible: true,
		items: [
			{ id: "trials", label: "Trials em andamento", to: "/trials", icon: FlaskConical },
			{ id: "partners", label: "Parceiros", to: "/parceiros", icon: Handshake },
			{ id: "views", label: "Visões", to: "/visoes", icon: ChartColumn },
			{ id: "playbook", label: "Playbook", to: "/playbook", icon: BookOpen },
		],
	},
	{
		title: "Gestão",
		collapsible: true,
		items: [
			{ id: "team", label: "Equipe", to: "/equipe", icon: Users },
			{ id: "terms", label: "Termos", to: "/termos", icon: FileText },
			{ id: "integrations", label: "Integrações", to: "/integracoes", icon: Plug },
		],
	},
];
