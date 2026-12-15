import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { ACTIVITY_ICONS } from "@/features/deals/ActivityPanel";
import { ACTIVITY_LABELS } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetAgendaQuery, useUpdateActivityMutation } from "@/store/api/endpoints";
import type { AgendaItem } from "@/store/api/types";
import { formatRelativeDay } from "@/utils/formatters";
import Checkbox from "@mui/material/Checkbox";
import Paper from "@mui/material/Paper";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { isToday } from "date-fns";
import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

function AgendaRow({ item, showOwner }: { item: AgendaItem; showOwner: boolean }) {
	const notify = useNotify();
	const [update] = useUpdateActivityMutation();
	const Icon = ACTIVITY_ICONS[item.type];
	const overdue = item.dueAt && new Date(item.dueAt) < new Date();
	return (
		<div className="flex items-center gap-3 py-2 border-b last:border-b-0">
			<Checkbox
				size="small"
				aria-label="Marcar como feita"
				onChange={async () => {
					try {
						await update({ id: item.id, completed: true }).unwrap();
						notify.success("Concluída");
					} catch (err) {
						notify.apiError(err);
					}
				}}
			/>
			<Icon size={16} />
			<div className="min-w-0 flex-1">
				<Typography variant="body2" className="font-semibold line-clamp-2 break-words">
					{item.title ?? ACTIVITY_LABELS[item.type]}
				</Typography>
				<Link to={`/negocios/${item.deal.id}`} className="text-xs underline opacity-70">
					{item.deal.company.name} · {item.deal.service.name}
				</Link>
			</div>
			{item.meetingUrl && (
				<a href={item.meetingUrl} target="_blank" rel="noreferrer" className="text-xs underline">
					Entrar
				</a>
			)}
			<Typography variant="caption" color={overdue ? "error" : "text.secondary"} className="w-28 text-right">
				{item.dueAt ? formatRelativeDay(item.dueAt) : ""}
			</Typography>
			{showOwner && <UserAvatar user={item.assignee} size={24} />}
		</div>
	);
}

export function AgendaPage() {
	const { isManager } = useAuth();
	const [scope, setScope] = useState<"mine" | "all">("mine");
	const { data, isLoading } = useGetAgendaQuery({ scope });
	const items = data?.data ?? [];
	const now = new Date();
	const groups: [string, AgendaItem[]][] = [
		["Atrasadas", items.filter((i) => i.dueAt && new Date(i.dueAt) < now)],
		["Hoje", items.filter((i) => i.dueAt && new Date(i.dueAt) >= now && isToday(new Date(i.dueAt)))],
		["Próximos dias", items.filter((i) => i.dueAt && new Date(i.dueAt) >= now && !isToday(new Date(i.dueAt)))],
	];
	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Agenda"
						icon={<CalendarClock size={18} />}
						subInfo="Tarefas, retornos e reuniões pendentes"
					/>
					{isManager && (
						<ToggleButtonGroup size="small" exclusive value={scope} onChange={(_e, v) => v && setScope(v)}>
							<ToggleButton value="mine">Minha</ToggleButton>
							<ToggleButton value="all">Equipe</ToggleButton>
						</ToggleButtonGroup>
					)}
				</PageHeader>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : items.length === 0 ? (
					<EmptyState title="Agenda em dia" description="Nenhuma tarefa, retorno ou reunião pendente." />
				) : (
					<div className="space-y-4">
						{groups
							.filter(([, list]) => list.length)
							.map(([title, list]) => (
								<Paper key={title} variant="outlined" className="px-4 py-2">
									<Typography
										variant="subtitle2"
										className="font-bold pt-1"
										color={title === "Atrasadas" ? "error" : undefined}
									>
										{title} ({list.length})
									</Typography>
									{list.map((item) => (
										<AgendaRow key={item.id} item={item} showOwner={scope === "all"} />
									))}
								</Paper>
							))}
					</div>
				)
			}
		/>
	);
}
