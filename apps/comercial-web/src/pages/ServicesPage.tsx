import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { PricingFields } from "@/features/deals/PricingFields";
import { ProposalTemplateDialog } from "@/features/deals/ProposalTemplateDialog";
import { SimpleSelect } from "@/features/deals/components";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetPricingModelsQuery, useGetServicesQuery, useSaveServiceMutation } from "@/store/api/endpoints";
import type { Pricing, PricingFieldKind, PricingModel, Service } from "@/store/api/types";
import { formatPercent, formatPrice } from "@/utils/formatters";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

function formatDefault(kind: PricingFieldKind, value: unknown) {
	if (value === undefined || value === null || value === "") return null;
	if (kind === "currency") return formatPrice(Number(value));
	if (kind === "percent") return formatPercent(Number(value) / 100);
	return String(value);
}

function ServiceDialog({ service, lines, onClose }: { service: Service | null; lines: string[]; onClose: () => void }) {
	const notify = useNotify();
	const { data: models } = useGetPricingModelsQuery();
	const [save, { isLoading }] = useSaveServiceMutation();
	const [name, setName] = useState(service?.name ?? "");
	const [line, setLine] = useState(service?.line ?? "");
	const [model, setModel] = useState<PricingModel>(service?.pricingModel ?? "SUCCESS_FEE");
	const [pricing, setPricing] = useState<Pricing>(service?.defaultPricing ?? {});
	const [description, setDescription] = useState(service?.description ?? "");
	const [active, setActive] = useState(service?.active ?? true);
	const [margin, setMargin] = useState(
		service?.marginPercent === null || service?.marginPercent === undefined ? "" : String(service.marginPercent),
	);
	const [templateOpen, setTemplateOpen] = useState(false);
	const scenarios = pricing.scenarios ?? [];
	const locked = !!service?._count?.deals;

	const handleSave = async () => {
		try {
			await save({
				id: service?.id,
				name,
				line,
				pricingModel: model,
				defaultPricing: pricing,
				description: description || null,
				active,
				marginPercent: margin.trim() === "" ? null : Number(margin.replace(",", ".")),
			}).unwrap();
			notify.success("Serviço salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>{service ? "Editar serviço" : "Novo serviço"}</DialogTitle>
			<DialogContent className="space-y-3">
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<TextField size="small" label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
					<Autocomplete
						freeSolo
						options={lines}
						value={line}
						onInputChange={(_e, value) => setLine(value)}
						renderInput={(params) => <TextField {...params} size="small" label="Linha de serviço" />}
					/>
				</div>
				<SimpleSelect
					label="Forma de cobrança"
					value={model}
					disabled={locked}
					helperText={locked ? "Já há negócios com este serviço: a forma de cobrança fica fixa." : undefined}
					onChange={(v) => {
						if (!v) return;
						setModel(v as PricingModel);
						setPricing({});
					}}
					options={(models?.data ?? []).map((m) => ({ value: m.id, label: m.label }))}
				/>
				<Typography variant="subtitle2" className="font-bold pt-2">
					Valores sugeridos
				</Typography>
				<PricingFields
					model={model}
					value={pricing}
					onChange={(p) => setPricing({ ...p, scenarios: pricing.scenarios })}
					showDescription
				/>
				{model === "MONTHLY_BY_SCENARIO" && (
					<div className="space-y-2">
						<Typography variant="caption" color="text.secondary" component="p">
							Cenários: o executivo escolhe um e a mensalidade é preenchida no negócio.
						</Typography>
						{scenarios.map((s, i) => (
							<div key={`${i}-${s.label}`} className="flex gap-2">
								<TextField
									size="small"
									label="Cenário"
									value={s.label}
									onChange={(e) =>
										setPricing({
											...pricing,
											scenarios: scenarios.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
										})
									}
								/>
								<TextField
									size="small"
									type="number"
									label="Mensalidade (R$)"
									value={s.monthlyValue}
									onChange={(e) =>
										setPricing({
											...pricing,
											scenarios: scenarios.map((x, j) =>
												j === i ? { ...x, monthlyValue: Number(e.target.value) } : x,
											),
										})
									}
								/>
								<IconButton
									aria-label="Remover cenário"
									onClick={() => setPricing({ ...pricing, scenarios: scenarios.filter((_, j) => j !== i) })}
								>
									<Trash2 size={14} />
								</IconButton>
							</div>
						))}
						<Button
							size="small"
							variant="text"
							startIcon={<Plus size={14} />}
							onClick={() =>
								setPricing({ ...pricing, scenarios: [...scenarios, { label: "Novo cenário", monthlyValue: 0 }] })
							}
						>
							Adicionar cenário
						</Button>
					</div>
				)}
				<TextField
					size="small"
					fullWidth
					multiline
					minRows={2}
					label="Regras e observações (aparece no card do negócio)"
					value={description}
					onChange={(e) => setDescription(e.target.value)}
				/>
				<TextField
					size="small"
					label="Margem prevista (%)"
					value={margin}
					onChange={(e) => setMargin(e.target.value)}
					inputMode="decimal"
					helperText="Do modelo de precificação/DRE. Vira a margem prevista de cada venda e entra no painel da diretoria."
				/>
				<FormControlLabel
					control={<Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} />}
					label="Ativo (aparece ao criar negócios)"
				/>
			</DialogContent>
			<DialogActions>
				{service && (
					<Button color="inherit" className="mr-auto" onClick={() => setTemplateOpen(true)}>
						Modelo de proposta
					</Button>
				)}
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={handleSave} loading={isLoading} disabled={!name.trim() || !line.trim()}>
					Salvar
				</Button>
			</DialogActions>
			{templateOpen && service && (
				<ProposalTemplateDialog
					serviceId={service.id}
					serviceName={service.name}
					onClose={() => setTemplateOpen(false)}
				/>
			)}
		</Dialog>
	);
}

export function ServicesPage() {
	const { isManager } = useAuth();
	const { data, isLoading } = useGetServicesQuery({ includeInactive: true });
	const { data: models } = useGetPricingModelsQuery();
	const [editing, setEditing] = useState<{ service: Service | null } | null>(null);
	const services = data?.data.services ?? [];
	const lines = data?.data.lines ?? [];

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Serviços"
						icon={<Package size={18} />}
						subInfo="Catálogo com a forma de cobrança e os valores sugeridos de cada serviço"
					/>
					{isManager && (
						<Button startIcon={<Plus size={16} />} onClick={() => setEditing({ service: null })}>
							Novo serviço
						</Button>
					)}
				</PageHeader>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : (
					<div className="space-y-4">
						{lines
							.filter((line) => services.some((s) => s.line === line))
							.map((line) => (
								<Paper key={line} variant="outlined" className="p-4 space-y-2">
									<Typography variant="subtitle2" className="font-bold">
										{line}
									</Typography>
									{services
										.filter((s) => s.line === line)
										.map((s) => {
											const model = models?.data.find((m) => m.id === s.pricingModel);
											const defaults = (model?.fields ?? [])
												.map((f) => {
													const value = formatDefault(f.kind, s.defaultPricing[f.key]);
													return value ? `${f.label}: ${value}` : null;
												})
												.filter(Boolean);
											const scenarios = s.defaultPricing.scenarios?.map(
												(sc) => `${sc.label}: ${formatPrice(sc.monthlyValue)}/mês`,
											);
											return (
												<div key={s.id} className="flex items-start gap-3 border rounded-lg p-3">
													<div className="min-w-0 flex-1">
														<div className="flex items-center gap-2 flex-wrap">
															<Typography variant="body2" className="font-semibold">
																{s.name}
															</Typography>
															<Chip
																size="small"
																variant="outlined"
																label={model?.label ?? s.pricingModel}
																sx={{ height: "auto", "& .MuiChip-label": { whiteSpace: "normal", py: 0.25 } }}
															/>
															{!s.active && <Chip size="small" label="Inativo" />}
														</div>
														<Typography variant="caption" color="text.secondary" component="div">
															{[...defaults, ...(scenarios ?? [])].join(" · ") || "Sem valor sugerido"}
														</Typography>
														{s.description && (
															<Typography variant="caption" component="div">
																{s.description}
															</Typography>
														)}
													</div>
													<Typography variant="caption" color="text.secondary" className="shrink-0">
														{s._count?.deals ?? 0} negócio(s)
													</Typography>
													{isManager && (
														<IconButton size="small" aria-label="Editar" onClick={() => setEditing({ service: s })}>
															<Pencil size={14} />
														</IconButton>
													)}
												</div>
											);
										})}
								</Paper>
							))}
						{editing && <ServiceDialog service={editing.service} lines={lines} onClose={() => setEditing(null)} />}
					</div>
				)
			}
		/>
	);
}
