import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageSimple } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { CompanyDialog, ContactDialog } from "@/features/companies/CompanyDialogs";
import { DocumentList } from "@/features/contracts/DocumentList";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { StageChip, StatusChip, formatMonth, toNumber } from "@/features/deals/components";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import { useGetCompanyDocumentsQuery, useUploadCompanyDocumentMutation } from "@/store/api/contractsApi";
import { useDeleteCompanyMutation, useDeleteContactMutation, useGetCompanyQuery } from "@/store/api/endpoints";
import type { Contact } from "@/store/api/types";
import { formatCurrency, formatShortDate, whatsappLink } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { ArrowLeft, Building2, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { formatCnpj } from "./CompaniesPage";

type CompanyTab = "summary" | "contacts" | "documents";

export function CompanyPage() {
	const { id } = useParams();
	const navigate = useNavigate();
	const [sideTab, setSideTab] = usePersistentState<CompanyTab>("comercial.company.side-tab", "summary");
	const { isManager } = useAuth();
	const { askBeforeDelete } = useAskDialog();
	const { openCreateDeal } = useDealDialogs();
	const { data, isLoading, isError } = useGetCompanyQuery(Number(id));
	const [removeContact] = useDeleteContactMutation();
	const [removeCompany] = useDeleteCompanyMutation();
	const [editing, setEditing] = useState(false);
	const [contactDialog, setContactDialog] = useState<{ contact: Contact | null } | null>(null);
	const company = data?.data;

	if (isLoading) return <LoadingContent />;
	if (isError || !company)
		return (
			<EmptyState
				title="Empresa não encontrada"
				action={
					<Button variant="outlined" onClick={() => navigate("/empresas")}>
						Ir para Empresas
					</Button>
				}
			/>
		);

	const details: [string, string | null][] = [
		["CNPJ", formatCnpj(company.cnpj)],
		["Razão social", company.legalName],
		["Segmento", company.segment],
		["Qtde. de contratos", company.contractsQty?.toString() ?? null],
		["Cidade", company.city ? `${company.city}${company.state ? `/${company.state}` : ""}` : null],
		["Site", company.website],
	];

	return (
		<PageSimple
			header={
				<div className="space-y-3">
					<Button
						size="small"
						variant="text"
						color="inherit"
						startIcon={<ArrowLeft size={16} />}
						onClick={() => navigate(-1)}
					>
						Voltar
					</Button>
					<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
						<div className="flex items-center gap-2 flex-wrap">
							<Building2 size={18} />
							<Typography component="h1" className="text-xl font-bold">
								{company.name}
							</Typography>
							{company.isFranchisee && <Chip size="small" variant="outlined" label="Franqueado" />}
							<UserAvatar
								user={company.owner}
								size={26}
								tooltip={`Carteira: ${company.owner?.name ?? "sem responsável"}`}
							/>
						</div>
						<div className="flex gap-2">
							<Button variant="outlined" startIcon={<Pencil size={14} />} onClick={() => setEditing(true)}>
								Editar
							</Button>
							<Button startIcon={<Plus size={16} />} onClick={() => openCreateDeal({ companyId: company.id })}>
								Novo negócio
							</Button>
							{isManager && company.deals.length === 0 && (
								<IconButton
									aria-label="Excluir empresa"
									onClick={() =>
										askBeforeDelete({
											title: "Excluir empresa?",
											subtitle: `${company.name} e seus contatos serão apagados.`,
											onRemove: async () => {
												await removeCompany(company.id).unwrap();
												navigate("/empresas");
											},
										})
									}
								>
									<Trash2 size={16} />
								</IconButton>
							)}
						</div>
					</div>
				</div>
			}
			content={
				<div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
					<div className="lg:col-span-2 space-y-4">
						<Paper variant="outlined" className="p-4 space-y-2">
							<Typography variant="subtitle2" className="font-bold">
								Negócios ({company.deals.length})
							</Typography>
							{company.deals.length === 0 ? (
								<EmptyState
									compact
									title="Nenhum negócio ainda"
									description="Crie um negócio para cada serviço em negociação."
								/>
							) : (
								company.deals.map((deal) => (
									<button
										type="button"
										key={deal.id}
										onClick={() => navigate(`/negocios/${deal.id}`)}
										className="w-full text-left flex flex-wrap items-center gap-3 border rounded-lg p-3 hover:opacity-80"
									>
										<div className="min-w-0 flex-1">
											<div className="font-semibold text-sm">{deal.service.name}</div>
											<div className="text-xs opacity-60">
												{deal.service.line} · {formatMonth(deal.expectedMonth)}
											</div>
										</div>
										<StageChip stage={deal.stage} />
										<StatusChip status={deal.status} />
										<div className="font-bold text-sm w-28 text-right">{formatCurrency(toNumber(deal.amount))}</div>
										<UserAvatar user={deal.owner} size={24} />
									</button>
								))
							)}
						</Paper>
					</div>
					<div className="space-y-4 min-w-0">
						<Tabs
							value={sideTab}
							onChange={(_e, v: CompanyTab) => setSideTab(v)}
							sx={{ minHeight: 36, "& .MuiTab-root": { minHeight: 36, px: 1.5 } }}
						>
							<Tab value="summary" label="Resumo" />
							<Tab value="contacts" label={`Contatos (${company.contacts.length})`} />
							<Tab value="documents" label="Documentos" />
						</Tabs>
						{sideTab === "summary" && (
							<Paper variant="outlined" className="p-4 space-y-2">
								<Typography variant="subtitle2" className="font-bold">
									Dados
								</Typography>
								<dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
									{details.map(([label, value]) => (
										<div key={label} className="contents">
											<dt className="opacity-60">{label}</dt>
											<dd className="break-words">{value ?? "Não informado"}</dd>
										</div>
									))}
								</dl>
								{company.notes && (
									<Typography variant="body2" color="text.secondary" className="whitespace-pre-wrap pt-2">
										{company.notes}
									</Typography>
								)}
							</Paper>
						)}
						{sideTab === "contacts" && (
							<Paper variant="outlined" className="p-4 space-y-2">
								<div className="flex items-center justify-between">
									<Typography variant="subtitle2" className="font-bold">
										Contatos
									</Typography>
									<Button
										size="small"
										variant="text"
										startIcon={<Plus size={14} />}
										onClick={() => setContactDialog({ contact: null })}
									>
										Adicionar
									</Button>
								</div>
								{company.contacts.length === 0 && (
									<Typography variant="body2" color="text.secondary">
										Nenhum contato cadastrado.
									</Typography>
								)}
								{company.contacts.map((c) => (
									<div key={c.id} className="flex items-start gap-2 border rounded-lg p-2">
										<div className="min-w-0 flex-1 text-sm">
											<div className="font-semibold flex items-center gap-1">
												{c.isPrimary && <Star size={12} fill="currentColor" aria-label="Principal" />}
												{c.name}
												{c.jobTitle && <span className="font-normal opacity-60"> · {c.jobTitle}</span>}
											</div>
											<div>
												{c.phone ? (
													<a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" className="underline">
														{c.phone}
													</a>
												) : (
													<span className="opacity-50">Sem telefone</span>
												)}
												{c.email ? ` · ${c.email}` : ""}
											</div>
											<div className="opacity-60">
												Aniversário:{" "}
												{c.birthday ? formatShortDate(`${c.birthday.slice(0, 10)}T12:00:00`) : "não informado"}
											</div>
										</div>
										<IconButton
											size="small"
											aria-label="Editar contato"
											onClick={() => setContactDialog({ contact: c })}
										>
											<Pencil size={14} />
										</IconButton>
										<IconButton
											size="small"
											aria-label="Excluir contato"
											onClick={() =>
												askBeforeDelete({
													title: "Excluir contato?",
													subtitle: c.name,
													onRemove: async () => {
														await removeContact(c.id).unwrap();
													},
												})
											}
										>
											<Trash2 size={14} />
										</IconButton>
									</div>
								))}
							</Paper>
						)}
						{sideTab === "documents" && <CompanyDocuments companyId={company.id} />}
					</div>
					{editing && <CompanyDialog company={company} onClose={() => setEditing(false)} />}
					{contactDialog && (
						<ContactDialog
							companyId={company.id}
							contact={contactDialog.contact}
							onClose={() => setContactDialog(null)}
						/>
					)}
				</div>
			}
		/>
	);
}

function CompanyDocuments({ companyId }: { companyId: number }) {
	const { data } = useGetCompanyDocumentsQuery(companyId);
	const [upload, { isLoading }] = useUploadCompanyDocumentMutation();
	return (
		<Paper variant="outlined" className="p-4 space-y-2">
			<Typography variant="subtitle2" className="font-bold">
				Documentos da empresa
			</Typography>
			<Typography variant="caption" color="text.secondary" component="div">
				O contrato social vai junto no pedido de minuta ao jurídico.
			</Typography>
			<DocumentList
				documents={data?.data ?? []}
				uploadKinds={["SOCIAL_CONTRACT", "OTHER"]}
				uploading={isLoading}
				onUpload={(file, kind) => upload({ companyId, file, kind }).unwrap()}
			/>
		</Paper>
	);
}
