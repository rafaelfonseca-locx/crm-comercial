import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageActions, PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { KpiTile, Panel } from "@/features/dashboard/components";
import { HealthChip } from "@/features/postsale/HealthChip";
import { HealthDialog } from "@/features/postsale/HealthDialog";
import { HEALTH_META, HEALTH_ORDER } from "@/features/postsale/constants";
import { useNotify } from "@/hooks/useNotify";
import type { CustomerHealth } from "@/store/api/@types/lead.types";
import type { PostSaleCustomer, PostSaleTask } from "@/store/api/@types/postsale.types";
import { useGetPostSaleQuery, useUpdateActivityMutation } from "@/store/api/hooks";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { AlarmClock, Check, HeartHandshake, HeartPulse, ShieldAlert, Smile, TriangleAlert, UserX } from "lucide-react";
import { useState } from "react";
import { Link as RouterLink } from "react-router";

const leadLabel = (lead: { name: string; companyName: string | null }) => lead.companyName ?? lead.name;

function TaskRow({ task, overdue }: { task: PostSaleTask; overdue?: boolean }) {
	const notify = useNotify();
	const [updateActivity, { isLoading }] = useUpdateActivityMutation();
	const complete = async () => {
		try {
			await updateActivity({ id: task.id, leadId: task.leadId, completed: true }).unwrap();
			notify.success("Tarefa concluída");
		} catch (error) {
			notify.apiError(error);
		}
	};
	return (
		<div className="flex items-center gap-3 py-2" data-cy={`postsale-task-${task.id}`}>
			<div className="min-w-0 flex-1">
				<Link component={RouterLink} to={`/leads/${task.leadId}`} variant="body2" fontWeight={600} underline="hover">
					{leadLabel(task.lead)}
				</Link>
				<Typography variant="caption" color="text.secondary" component="div" noWrap>
					{task.title}
				</Typography>
			</div>
			<Typography
				variant="caption"
				fontWeight={600}
				color={overdue ? "error.main" : "text.secondary"}
				className="tabular-nums"
			>
				{formatShortDate(task.dueAt)}
			</Typography>
			<UserAvatar user={task.assignee} size={24} />
			<Tooltip title="Concluir">
				<IconButton size="small" onClick={complete} disabled={isLoading} aria-label="Concluir tarefa">
					<Check size={16} strokeWidth={1.5} />
				</IconButton>
			</Tooltip>
		</div>
	);
}

function TaskList({ tasks, overdue, empty }: { tasks: PostSaleTask[]; overdue?: boolean; empty: string }) {
	if (tasks.length === 0) {
		return (
			<Typography variant="body2" color="text.secondary">
				{empty}
			</Typography>
		);
	}
	return (
		<div className="divide-y divide-[var(--mui-palette-divider)]">
			{tasks.map((task) => (
				<TaskRow key={task.id} task={task} overdue={overdue} />
			))}
		</div>
	);
}

function CustomerRow({ customer, onHealth }: { customer: PostSaleCustomer; onHealth: () => void }) {
	return (
		<div className="flex items-center gap-3 py-2.5" data-cy={`postsale-customer-${customer.id}`}>
			<UserAvatar user={customer.owner} size={28} />
			<div className="min-w-0 flex-1">
				<Link component={RouterLink} to={`/leads/${customer.id}`} variant="body2" fontWeight={600} underline="hover">
					{leadLabel(customer)}
				</Link>
				<Typography variant="caption" color="text.secondary" component="div" noWrap>
					{customer.estimatedValue !== null ? `${formatCurrency(customer.estimatedValue)}/mês · ` : ""}
					cliente desde {formatShortDate(customer.wonAt)}
					{customer.nextTask
						? ` · próximo: ${customer.nextTask.title} em ${formatShortDate(customer.nextTask.dueAt)}`
						: ""}
				</Typography>
			</div>
			<HealthChip health={customer.health} />
			<Tooltip title="Atualizar saúde">
				<IconButton size="small" onClick={onHealth} aria-label="Atualizar saúde">
					<HeartPulse size={16} strokeWidth={1.5} />
				</IconButton>
			</Tooltip>
		</div>
	);
}

export function PostSalePage() {
	const [scope, setScope] = useState<"all" | "mine">("all");
	const [filter, setFilter] = useState<CustomerHealth | "ALL">("ALL");
	const [editing, setEditing] = useState<PostSaleCustomer | null>(null);
	const { data, isLoading } = useGetPostSaleQuery({ mine: scope === "mine" });
	const overview = data?.data;
	const customers = (overview?.customers ?? [])
		.filter((c) => filter === "ALL" || c.health === filter)
		.sort((a, b) => HEALTH_ORDER.indexOf(a.health) - HEALTH_ORDER.indexOf(b.health));

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Pós-venda"
						icon={<HeartHandshake strokeWidth={1.5} size={16} />}
						subInfo={
							overview
								? `${overview.customers.length} clientes ativos${overview.counts.AT_RISK ? ` · ${overview.counts.AT_RISK} em risco` : ""}`
								: undefined
						}
					/>
					<PageActions>
						<ToggleButtonGroup
							exclusive
							size="small"
							value={scope}
							onChange={(_, v) => v && setScope(v)}
							sx={{ "& .MuiToggleButton-root": { height: 36, px: 1.75, textTransform: "none", fontWeight: 600 } }}
						>
							<ToggleButton value="all">Todos</ToggleButton>
							<ToggleButton value="mine">Meus clientes</ToggleButton>
						</ToggleButtonGroup>
					</PageActions>
				</PageHeader>
			}
			content={
				isLoading || !overview ? (
					<LoadingContent />
				) : (
					<div className="space-y-4">
						<div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
							<KpiTile
								label="Saudáveis"
								info={HEALTH_META.HEALTHY.description}
								value={String(overview.counts.HEALTHY)}
								icon={<Smile size={16} strokeWidth={1.5} />}
							/>
							<KpiTile
								label="Atenção"
								info={HEALTH_META.ATTENTION.description}
								value={String(overview.counts.ATTENTION)}
								icon={<TriangleAlert size={16} strokeWidth={1.5} />}
							/>
							<KpiTile
								label="Em risco"
								info={HEALTH_META.AT_RISK.description}
								value={String(overview.counts.AT_RISK)}
								icon={<ShieldAlert size={16} strokeWidth={1.5} />}
							/>
							<KpiTile
								label="Cancelamentos no mês"
								info="Clientes marcados como Cancelou desde o dia 1º deste mês."
								value={String(overview.counts.CHURNED)}
								icon={<UserX size={16} strokeWidth={1.5} />}
							/>
						</div>
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
							<div className="lg:col-span-7">
								<Panel
									title="Clientes por saúde"
									subtitle="Atualize a saúde a cada contato com o cliente"
									action={
										<ToggleButtonGroup
											exclusive
											size="small"
											value={filter}
											onChange={(_, v) => v && setFilter(v)}
											aria-label="Filtrar por saúde"
											sx={{
												"& .MuiToggleButton-root": { height: 30, px: 1.25, textTransform: "none", fontWeight: 600 },
											}}
										>
											<ToggleButton value="ALL">Todos</ToggleButton>
											{HEALTH_ORDER.filter((h) => h !== "CHURNED").map((h) => (
												<ToggleButton key={h} value={h}>
													{HEALTH_META[h].label}
												</ToggleButton>
											))}
										</ToggleButtonGroup>
									}
								>
									{customers.length === 0 ? (
										<EmptyState
											icon={<HeartHandshake size={40} strokeWidth={1.5} />}
											title="Nenhum cliente aqui"
											description="Ao marcar um lead como ganho, ele entra no pós-venda com as tarefas de boas-vindas e check-in."
										/>
									) : (
										<div className="divide-y divide-[var(--mui-palette-divider)]">
											{customers.map((customer) => (
												<CustomerRow key={customer.id} customer={customer} onHealth={() => setEditing(customer)} />
											))}
										</div>
									)}
								</Panel>
							</div>
							<div className="lg:col-span-5 space-y-4">
								<Panel
									title="Atrasados"
									subtitle={`${overview.overdue.length} tarefas de pós-venda vencidas`}
									action={<AlarmClock size={16} strokeWidth={1.5} color="var(--mui-palette-error-main)" />}
								>
									<TaskList tasks={overview.overdue} overdue empty="Nenhum check-in atrasado." />
								</Panel>
								<Panel title="Próximos check-ins" subtitle="Nos próximos 14 dias">
									<TaskList tasks={overview.upcoming} empty="Nenhum check-in nos próximos 14 dias." />
								</Panel>
								<Panel title="Cancelamentos do mês" subtitle={`${overview.churns.length} clientes cancelaram`}>
									{overview.churns.length === 0 ? (
										<Typography variant="body2" color="text.secondary">
											Nenhum cancelamento neste mês.
										</Typography>
									) : (
										<div className="divide-y divide-[var(--mui-palette-divider)]">
											{overview.churns.map((churn) => (
												<div key={churn.id} className="py-2">
													<div className="flex items-center justify-between gap-2">
														<Link
															component={RouterLink}
															to={`/leads/${churn.id}`}
															variant="body2"
															fontWeight={600}
															underline="hover"
														>
															{leadLabel(churn)}
														</Link>
														<Typography variant="caption" color="text.secondary">
															{formatShortDate(churn.churnedAt)}
														</Typography>
													</div>
													<Typography variant="caption" component="div">
														<b>{churn.churnReason}</b>
														{churn.churnDetail ? ` · ${churn.churnDetail}` : ""}
													</Typography>
												</div>
											))}
										</div>
									)}
								</Panel>
							</div>
						</div>
						<HealthDialog open={!!editing} lead={editing} onClose={() => setEditing(null)} />
					</div>
				)
			}
		/>
	);
}
