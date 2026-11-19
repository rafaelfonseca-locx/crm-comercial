import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageActions, PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { InfoTip } from "@/components/ui/InfoTip";
import { CampaignPricesDialog } from "@/features/terms/CampaignPricesDialog";
import { CommercialTermsDialog } from "@/features/terms/CommercialTermsDialog";
import { DocumentVersionsDialog } from "@/features/terms/DocumentVersionsDialog";
import { PlanTermsDialog } from "@/features/terms/PlanTermsDialog";
import { describeCommercialTerms, formatLimit, formatPlanPrice, useTerms } from "@/features/terms/terms";
import { useAuth } from "@/hooks/useAuth";
import type { DocumentKey, PlanTerms } from "@/store/api/@types/terms.types";
import { formatDateTime, formatPrice, formatShortDate } from "@/utils/formatters";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { ExternalLink, FileText, History, Lock, Pencil } from "lucide-react";
import { type ReactNode, useState } from "react";

function Section({
	title,
	info,
	action,
	children,
}: { title: string; info?: string; action?: ReactNode; children: ReactNode }) {
	return (
		<section className="space-y-3">
			<div className="flex items-center justify-between gap-2 min-h-8">
				<div className="flex items-center gap-1.5">
					<Typography variant="subtitle1" className="font-bold">
						{title}
					</Typography>
					{info && <InfoTip title={info} />}
				</div>
				{action}
			</div>
			{children}
		</section>
	);
}

const card = { border: 1, borderColor: "divider" } as const;

function PlanCard({
	plan,
	previous,
	canEdit,
	onEdit,
}: { plan: PlanTerms; previous: string | null; canEdit: boolean; onEdit: () => void }) {
	return (
		<Paper className="rounded-xl p-4 flex flex-col gap-3" sx={card} data-cy={`plan-card-${plan.name}`}>
			<div className="flex items-start justify-between gap-2">
				<div>
					<Typography variant="subtitle1" className="font-bold leading-tight">
						{plan.name}
					</Typography>
					<Typography variant="caption" color="text.secondary">
						{formatLimit(plan.maxUsers, "usuários")} · {formatLimit(plan.maxContracts, "contratos")}
					</Typography>
				</div>
				{canEdit && (
					<Tooltip title={`Editar condições do ${plan.name}`}>
						<IconButton size="small" onClick={onEdit} aria-label={`Editar condições do ${plan.name}`}>
							<Pencil size={15} strokeWidth={1.5} />
						</IconButton>
					</Tooltip>
				)}
			</div>
			<div className="grid grid-cols-2 gap-2">
				<div>
					<Typography variant="caption" color="text.secondary" component="div">
						Mensal
					</Typography>
					<Typography variant="body2" fontWeight={700} className="tabular-nums">
						{formatPlanPrice(plan.monthlyPrice)}
					</Typography>
				</div>
				<div>
					<Typography variant="caption" color="text.secondary" component="div">
						Anual
					</Typography>
					<Typography variant="body2" fontWeight={700} className="tabular-nums">
						{formatPlanPrice(plan.annualPrice)}
					</Typography>
				</div>
			</div>
			<div className="space-y-1">
				<Typography variant="caption" color="text.secondary" component="div">
					{previous ? `Tudo do ${previous}, mais:` : "Inclui:"}
				</Typography>
				<ul className="flex flex-wrap gap-1">
					{plan.features.map((f) => (
						<li key={f}>
							<Chip size="small" label={f} sx={{ bgcolor: "action.hover", fontWeight: 400 }} />
						</li>
					))}
					{plan.support && (
						<li>
							<Chip size="small" variant="outlined" color="secondary" label={plan.support} />
						</li>
					)}
				</ul>
				{plan.excluded.length > 0 && (
					<Typography variant="caption" color="text.secondary" component="div" className="pt-1">
						Não inclui: {plan.excluded.join(", ")}
					</Typography>
				)}
			</div>
			{plan.updatedBy && (
				<Typography variant="caption" color="text.secondary" className="mt-auto">
					Atualizado por {plan.updatedBy.name} em {formatDateTime(plan.updatedAt)}
				</Typography>
			)}
		</Paper>
	);
}

/** Gestão › Termos: termos e condições padrão do RE Patrimonial. Todos consultam; só a gestão edita. */
export function TermsPage() {
	const { isManager } = useAuth();
	const { terms, isLoading } = useTerms();
	const [documentKey, setDocumentKey] = useState<DocumentKey | null>(null);
	const [planName, setPlanName] = useState<string | null>(null);
	const [commercialOpen, setCommercialOpen] = useState(false);
	const [campaignId, setCampaignId] = useState<number | null>(null);

	const plans = terms?.plans ?? [];
	const editingPlan = plans.find((p) => p.name === planName) ?? null;
	const previousOf = (name: string) => {
		const index = plans.findIndex((p) => p.name === name);
		return index > 0 ? plans[index - 1].name : null;
	};
	// Campanhas ativas e as encerradas que ainda têm preço especial
	const campaigns = (terms?.campaigns ?? []).filter((c) => c.active || c.prices.length > 0);

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Termos e condições"
						icon={<FileText strokeWidth={1.5} size={16} />}
						subInfo="Padrão do RE Patrimonial. A negociação de cada lead parte daqui."
					/>
					{!isManager && (
						<PageActions>
							<Chip
								size="small"
								variant="outlined"
								icon={<Lock size={13} strokeWidth={1.75} />}
								label="Só a gestão edita"
							/>
						</PageActions>
					)}
				</PageHeader>
			}
			content={
				isLoading || !terms ? (
					<LoadingContent />
				) : (
					<div className="space-y-8">
						<Section
							title="Documentos"
							info="Termos gerais e anexos publicados no site. Cada nova versão fica no histórico; a vigente é a mais recente com vigência até hoje."
						>
							<Paper className="rounded-xl divide-y" sx={card}>
								{terms.documents.map((doc) => (
									<Box
										key={doc.key}
										className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3"
										sx={{ borderColor: "divider" }}
										data-cy={`terms-document-${doc.key}`}
									>
										<div className="min-w-0 flex-1">
											<Typography variant="body2" fontWeight={700}>
												{doc.title}
											</Typography>
											<Typography variant="caption" color="text.secondary" component="div">
												{doc.current
													? `Versão ${doc.current.version} · vigente desde ${formatShortDate(doc.current.effectiveAt)}`
													: "Sem versão vigente"}
											</Typography>
										</div>
										{doc.upcoming[0] && (
											<Chip
												size="small"
												color="info"
												variant="outlined"
												label={`Versão ${doc.upcoming[0].version} a partir de ${formatShortDate(doc.upcoming[0].effectiveAt)}`}
											/>
										)}
										<div className="flex items-center gap-1">
											{doc.current && (
												<Button
													size="small"
													variant="text"
													color="inherit"
													component="a"
													href={doc.current.url}
													target="_blank"
													rel="noreferrer"
													startIcon={<ExternalLink size={14} strokeWidth={1.5} />}
												>
													Abrir
												</Button>
											)}
											<Button
												size="small"
												variant="text"
												color="inherit"
												onClick={() => setDocumentKey(doc.key)}
												startIcon={<History size={14} strokeWidth={1.5} />}
												data-cy={`terms-versions-${doc.key}`}
											>
												{isManager ? "Versões" : "Histórico"}
											</Button>
										</div>
									</Box>
								))}
							</Paper>
						</Section>

						<Section
							title="Planos"
							info="Condições padrão de cada plano. Escolher plano e ciclo no lead preenche o valor mensal por esta tabela (ou pelo preço da campanha)."
						>
							<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
								{plans.map((plan) => (
									<PlanCard
										key={plan.name}
										plan={plan}
										previous={previousOf(plan.name)}
										canEdit={isManager}
										onEdit={() => setPlanName(plan.name)}
									/>
								))}
							</div>
						</Section>

						<Section
							title="Regras comerciais"
							info="Anexo III: pagamento, reajuste, renovação, cancelamento e mudança de plano."
							action={
								isManager && (
									<Button
										size="small"
										variant="outlined"
										color="inherit"
										onClick={() => setCommercialOpen(true)}
										startIcon={<Pencil size={14} strokeWidth={1.5} />}
										data-cy="edit-commercial-terms"
									>
										Editar
									</Button>
								)
							}
						>
							<Paper className="rounded-xl p-4 space-y-3" sx={card}>
								<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
									{describeCommercialTerms(terms.commercial.rules).map((group) => (
										<div key={group.title} className="space-y-1">
											<Typography variant="caption" color="text.secondary" fontWeight={700} component="div">
												{group.title}
											</Typography>
											<ul className="space-y-0.5">
												{group.items.map((item) => (
													<Typography key={item} component="li" variant="body2">
														{item}
													</Typography>
												))}
											</ul>
										</div>
									))}
								</div>
								{terms.commercial.rules.notes && (
									<Typography variant="body2" color="text.secondary" className="whitespace-pre-wrap">
										{terms.commercial.rules.notes}
									</Typography>
								)}
								{terms.commercial.updatedBy && terms.commercial.updatedAt && (
									<Typography variant="caption" color="text.secondary" component="div">
										Atualizado por {terms.commercial.updatedBy.name} em {formatDateTime(terms.commercial.updatedAt)}
									</Typography>
								)}
							</Paper>
						</Section>

						<Section
							title="Preços de campanha"
							info="Preço especial por plano e ciclo (R$/mês). Lead com a campanha usa este valor como referência; sem preço, vale a tabela. As campanhas são cadastradas na lista de leads."
						>
							{campaigns.length === 0 ? (
								<Typography variant="body2" color="text.secondary">
									Nenhuma campanha ativa.
								</Typography>
							) : (
								<Paper className="rounded-xl overflow-x-auto" sx={card}>
									<table className="w-full text-sm">
										<thead>
											<tr>
												<Box
													component="th"
													className="text-left font-semibold px-4 py-2"
													sx={{ color: "text.secondary" }}
												>
													Campanha
												</Box>
												{plans.map((p) => (
													<Box
														key={p.name}
														component="th"
														className="text-left font-semibold px-4 py-2"
														sx={{ color: "text.secondary" }}
													>
														{p.name}
													</Box>
												))}
												{isManager && <th aria-label="Ações" />}
											</tr>
										</thead>
										<tbody>
											{campaigns.map((c) => (
												<Box
													component="tr"
													key={c.id}
													sx={{ borderTop: 1, borderColor: "divider" }}
													data-cy={`campaign-prices-${c.id}`}
												>
													<td className="px-4 py-2.5 font-semibold whitespace-nowrap">
														{c.name}
														{!c.active && (
															<Typography variant="caption" color="text.secondary" component="div">
																encerrada
															</Typography>
														)}
													</td>
													{plans.map((p) => {
														const prices = c.prices.filter((x) => x.planName === p.name);
														return (
															<td key={p.name} className="px-4 py-2.5 tabular-nums whitespace-nowrap">
																{prices.length === 0 ? (
																	<Typography variant="body2" color="text.disabled" component="span">
																		Tabela
																	</Typography>
																) : (
																	prices.map((x) => (
																		<div key={x.billingCycle}>
																			{formatPrice(x.price)}
																			<Typography variant="caption" color="text.secondary" component="span">
																				{x.billingCycle === "ANNUAL" ? "/mês no anual" : "/mês no mensal"}
																			</Typography>
																		</div>
																	))
																)}
															</td>
														);
													})}
													{isManager && (
														<td className="px-2 py-2.5 text-right">
															<Tooltip title={`Editar preços da ${c.name}`}>
																<IconButton
																	size="small"
																	onClick={() => setCampaignId(c.id)}
																	aria-label={`Editar preços da ${c.name}`}
																>
																	<Pencil size={15} strokeWidth={1.5} />
																</IconButton>
															</Tooltip>
														</td>
													)}
												</Box>
											))}
										</tbody>
									</table>
								</Paper>
							)}
						</Section>

						<DocumentVersionsDialog
							document={terms.documents.find((d) => d.key === documentKey) ?? null}
							canEdit={isManager}
							onClose={() => setDocumentKey(null)}
						/>
						<PlanTermsDialog
							plan={editingPlan}
							previousPlan={planName ? previousOf(planName) : null}
							onClose={() => setPlanName(null)}
						/>
						<CommercialTermsDialog
							open={commercialOpen}
							rules={terms.commercial.rules}
							onClose={() => setCommercialOpen(false)}
						/>
						<CampaignPricesDialog
							campaign={terms.campaigns.find((c) => c.id === campaignId) ?? null}
							plans={plans}
							onClose={() => setCampaignId(null)}
						/>
					</div>
				)
			}
		/>
	);
}
