import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { SimpleSelect } from "@/features/deals/components";
import { HEALTH_META, HEALTH_ORDER } from "@/features/growth/constants";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetUsersQuery } from "@/store/api/endpoints";
import { useGetHealthHistoryQuery, useGetPortfolioQuery, useUpdateHealthMutation } from "@/store/api/growthApi";
import type { CustomerHealth, PortfolioCompany } from "@/store/api/types";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { HeartPulse, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

export function HealthChip({ health }: { health: CustomerHealth | null }) {
	if (!health) return <Chip size="small" label="Sem avaliação" variant="outlined" />;
	const meta = HEALTH_META[health];
	return (
		<Chip
			size="small"
			label={meta.label}
			title={meta.hint}
			sx={{ backgroundColor: `${meta.color}22`, color: meta.color, fontWeight: 600 }}
		/>
	);
}

function HealthDialog({ company, onClose }: { company: PortfolioCompany; onClose: () => void }) {
	const notify = useNotify();
	const [health, setHealth] = useState<CustomerHealth>(company.health ?? "HEALTHY");
	const [healthAction, setAction] = useState(company.healthAction ?? "");
	const [nextStep, setNextStep] = useState(company.nextStep ?? "");
	const [nextStepAt, setNextStepAt] = useState(company.nextStepAt?.slice(0, 10) ?? "");
	const [note, setNote] = useState("");
	const { data: history } = useGetHealthHistoryQuery(company.id);
	const [save, { isLoading }] = useUpdateHealthMutation();
	const handleSave = async () => {
		try {
			await save({
				companyId: company.id,
				health,
				healthAction: healthAction || null,
				nextStep: nextStep || null,
				nextStepAt: nextStepAt || null,
				note: note || null,
			}).unwrap();
			notify.success("Carteira atualizada");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle="Saúde do cliente e próximo passo">
				{company.name}
			</DialogTitle>
			<DialogContent className="space-y-3">
				<div className="flex flex-wrap gap-2">
					{HEALTH_ORDER.map((h) => (
						<Chip
							key={h}
							label={HEALTH_META[h].label}
							title={HEALTH_META[h].hint}
							onClick={() => setHealth(h)}
							variant={health === h ? "filled" : "outlined"}
							sx={
								health === h
									? { backgroundColor: HEALTH_META[h].color, color: "#fff" }
									: { borderColor: HEALTH_META[h].color, color: HEALTH_META[h].color }
							}
						/>
					))}
				</div>
				<TextField
					label="Plano de ação"
					value={healthAction}
					onChange={(e) => setAction(e.target.value)}
					size="small"
					fullWidth
					multiline
					minRows={2}
				/>
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
					<TextField
						label="Próximo passo"
						value={nextStep}
						onChange={(e) => setNextStep(e.target.value)}
						size="small"
						className="sm:col-span-2"
					/>
					<TextField
						type="date"
						label="Quando"
						value={nextStepAt}
						onChange={(e) => setNextStepAt(e.target.value)}
						size="small"
						slotProps={{ inputLabel: { shrink: true } }}
					/>
				</div>
				<TextField
					label="Observação para o histórico (opcional)"
					value={note}
					onChange={(e) => setNote(e.target.value)}
					size="small"
					fullWidth
				/>
				{(history?.data ?? []).length > 0 && (
					<div>
						<Typography variant="subtitle2" className="font-bold mb-1">
							Histórico
						</Typography>
						<div className="divide-y divide-gray-500/15 max-h-48 overflow-auto">
							{history?.data.map((event) => (
								<div key={event.id} className="py-1.5 text-sm flex gap-2 items-start">
									<HealthChip health={event.health} />
									<div className="min-w-0">
										<div className="opacity-70 text-xs">
											{formatShortDate(event.createdAt)} · {event.user?.name ?? "Sistema"}
										</div>
										{[event.action, event.nextStep, event.note].filter(Boolean).join(" · ")}
									</div>
								</div>
							))}
						</div>
					</div>
				)}
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={handleSave} disabled={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Carteira de clientes (M7): saúde, plano de ação e próximo passo de cada cliente. */
export function PortfolioPage() {
	const { isManager } = useAuth();
	const [health, setHealth] = useState<string | null>(null);
	const [ownerId, setOwnerId] = useState<string | null>(null);
	const [search, setSearch] = useState("");
	const [editing, setEditing] = useState<PortfolioCompany | null>(null);
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const { data, isLoading } = useGetPortfolioQuery({
		health: health ?? undefined,
		ownerId: ownerId ?? undefined,
		search: search || undefined,
	});
	const companies = data?.data ?? [];
	const counts = HEALTH_ORDER.map((h) => ({ h, n: companies.filter((c) => c.health === h).length }));
	const today = new Date().toISOString().slice(0, 10);

	return (
		<>
			{editing && <HealthDialog company={editing} onClose={() => setEditing(null)} />}
			<PageSimple
				header={
					<div className="space-y-3">
						<PageHeader>
							<PageTitle
								title="Carteira de clientes"
								icon={<HeartPulse size={18} />}
								subInfo={`${companies.length} cliente(s)`}
							/>
						</PageHeader>
						<div className="flex flex-wrap gap-2 items-center">
							<TextField
								size="small"
								placeholder="Buscar cliente"
								value={search}
								onChange={(e) => setSearch(e.target.value)}
								slotProps={{
									input: {
										startAdornment: (
											<InputAdornment position="start">
												<Search size={16} />
											</InputAdornment>
										),
									},
								}}
							/>
							<SimpleSelect
								label="Saúde"
								value={health}
								onChange={setHealth}
								options={HEALTH_ORDER.map((h) => ({ value: h, label: HEALTH_META[h].label }))}
								emptyLabel="Todas"
								className="w-44"
								fullWidth={false}
							/>
							{isManager && (
								<SimpleSelect
									label="Responsável"
									value={ownerId}
									onChange={setOwnerId}
									options={(users?.data ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))}
									emptyLabel="Todos"
									className="w-52"
									fullWidth={false}
								/>
							)}
							{!health &&
								counts.map(({ h, n }) => (
									<Chip
										key={h}
										size="small"
										label={`${HEALTH_META[h].label}: ${n}`}
										onClick={() => setHealth(h)}
										sx={{ color: HEALTH_META[h].color }}
										variant="outlined"
									/>
								))}
						</div>
					</div>
				}
				content={
					isLoading ? (
						<LoadingContent />
					) : companies.length === 0 ? (
						<EmptyState
							title="Nenhum cliente na carteira"
							description="Empresas entram aqui no primeiro negócio ganho."
						/>
					) : (
						<TableContainer component={Paper} variant="outlined">
							<Table size="small">
								<TableHead>
									<TableRow>
										<TableCell>Cliente</TableCell>
										<TableCell>Saúde</TableCell>
										<TableCell>Serviços</TableCell>
										<TableCell align="right">Valor ganho</TableCell>
										<TableCell>Próximo passo</TableCell>
										<TableCell>Contato</TableCell>
										<TableCell>Responsável</TableCell>
										<TableCell />
									</TableRow>
								</TableHead>
								<TableBody>
									{companies.map((c) => {
										const late = c.nextStepAt && c.nextStepAt.slice(0, 10) < today;
										return (
											<TableRow key={c.id} hover>
												<TableCell>
													<Link to={`/empresas/${c.id}`} className="font-semibold hover:underline">
														{c.name}
													</Link>
													<Typography variant="caption" color="text.secondary" component="div">
														{c.segment ?? "Sem segmento"} · cliente desde {formatShortDate(c.customerSince)}
													</Typography>
												</TableCell>
												<TableCell>
													<HealthChip health={c.health} />
													{c.healthAction && (
														<Typography
															variant="caption"
															color="text.secondary"
															component="div"
															className="max-w-64 line-clamp-2 break-words"
														>
															{c.healthAction}
														</Typography>
													)}
												</TableCell>
												<TableCell>
													<Typography variant="body2">{c.services.join(", ") || "—"}</Typography>
													{(c.openDeals > 0 || c.pendingContracts > 0) && (
														<Typography variant="caption" color="text.secondary">
															{c.openDeals} em andamento · {c.pendingContracts} contrato(s) pendente(s)
														</Typography>
													)}
												</TableCell>
												<TableCell align="right">{formatCurrency(c.wonAmount)}</TableCell>
												<TableCell>
													<Typography variant="body2" color={late ? "error.main" : undefined}>
														{c.nextStep ?? "—"}
													</Typography>
													{c.nextStepAt && (
														<Typography variant="caption" color={late ? "error.main" : "text.secondary"}>
															{formatShortDate(c.nextStepAt)}
														</Typography>
													)}
												</TableCell>
												<TableCell>
													<Typography variant="body2">{c.primaryContact?.name ?? "—"}</Typography>
													{c.primaryContact?.phone && (
														<Typography variant="caption" color="text.secondary">
															{c.primaryContact.phone}
														</Typography>
													)}
												</TableCell>
												<TableCell>
													<div className="flex items-center gap-2">
														<UserAvatar user={c.owner} size={24} tooltip={false} />
														<span className="text-sm">{c.owner?.name ?? "—"}</span>
													</div>
												</TableCell>
												<TableCell>
													<Button size="small" variant="outlined" onClick={() => setEditing(c)}>
														Atualizar
													</Button>
												</TableCell>
											</TableRow>
										);
									})}
								</TableBody>
							</Table>
						</TableContainer>
					)
				}
			/>
		</>
	);
}
