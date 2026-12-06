import { LoadingContent } from "@/components/feedback/LoadingContent";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { SimpleSelect } from "@/features/deals/components";
import { useNotify } from "@/hooks/useNotify";
import {
	useGetContractOptionsQuery,
	useGetContractQuery,
	useUpdateContractMutation,
	useUploadContractDocumentMutation,
} from "@/store/api/contractsApi";
import { useGetUsersQuery } from "@/store/api/endpoints";
import type { ContractDetail, ContractStage } from "@/store/api/types";
import { formatDateTime, formatShortDate } from "@/utils/formatters";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { DocumentList } from "./DocumentList";
import { CONTRACT_STAGE_META, CONTRACT_STAGE_ORDER, FAROL_META } from "./constants";

export function FarolChip({ contract }: { contract: { farol: ContractDetail["farol"]; daysInStage: number } }) {
	const meta = FAROL_META[contract.farol];
	return (
		<Chip
			size="small"
			label={contract.farol === "CLOSED" ? meta.label : `${meta.label} · ${contract.daysInStage}d`}
			sx={{ bgcolor: `${meta.color}22`, color: meta.color, fontWeight: 600 }}
		/>
	);
}

function ContractForm({ contract, onClose }: { contract: ContractDetail; onClose: () => void }) {
	const notify = useNotify();
	const { data: options } = useGetContractOptionsQuery();
	const { data: users } = useGetUsersQuery();
	const [update, { isLoading }] = useUpdateContractMutation();
	const [uploadDoc, { isLoading: uploading }] = useUploadContractDocumentMutation();
	const [form, setForm] = useState({
		stage: contract.stage,
		statusDetail: contract.statusDetail ?? "",
		platform: contract.platform ?? "",
		documentType: contract.documentType,
		solution: contract.solution ?? "",
		ownerId: contract.ownerId,
		legalId: contract.legalId,
		notes: contract.notes ?? "",
		registeredInLocxRe: contract.registeredInLocxRe,
		note: "",
	});
	useEffect(() => {
		setForm((f) => ({ ...f, stage: contract.stage }));
	}, [contract.stage]);
	const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
		setForm((f) => ({ ...f, [key]: value }));
	const userOptions = (users?.data ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }));
	const legalOptions = (users?.data ?? [])
		.filter((u) => u.active && ["LEGAL", "ADMIN", "DIRECTOR", "MANAGER", "ASSISTANT"].includes(u.role))
		.map((u) => ({ value: u.id, label: u.name }));
	const hasSigned = contract.documents.some((d) => d.kind === "SIGNED_CONTRACT");

	const save = async () => {
		try {
			await update({
				id: contract.id,
				...form,
				statusDetail: form.statusDetail || null,
				platform: form.platform || null,
				solution: form.solution || null,
				notes: form.notes || null,
				note: form.note || null,
				stage: form.stage,
			}).unwrap();
			notify.success(form.stage === "SIGNED" && contract.stage !== "SIGNED" ? "Contrato assinado" : "Contrato salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<>
			<DialogContent className="space-y-4">
				<div className="flex flex-wrap items-center gap-2">
					<FarolChip contract={contract} />
					{contract.deal && (
						<Chip
							size="small"
							variant="outlined"
							label={`Negócio: ${contract.deal.service.name}`}
							component={Link}
							to={`/negocios/${contract.deal.id}`}
							clickable
						/>
					)}
					{contract.draftRequestedAt && (
						<Typography variant="caption" color="text.secondary">
							Minuta pedida em {formatShortDate(contract.draftRequestedAt)}
						</Typography>
					)}
					{contract.signedAt && (
						<Typography variant="caption" color="success.main">
							Assinado em {formatShortDate(contract.signedAt)}
						</Typography>
					)}
				</div>
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<SimpleSelect
						label="Etapa"
						value={form.stage}
						onChange={(v) => v && set("stage", v as ContractStage)}
						options={CONTRACT_STAGE_ORDER.map((s) => ({ value: s, label: CONTRACT_STAGE_META[s].label }))}
						helperText={
							form.stage === "SIGNED" && !hasSigned
								? "Anexe o contrato assinado antes de salvar"
								: CONTRACT_STAGE_META[form.stage].hint
						}
						error={form.stage === "SIGNED" && !hasSigned}
					/>
					<TextField
						size="small"
						label="Status detalhado"
						value={form.statusDetail}
						onChange={(e) => set("statusDetail", e.target.value)}
						placeholder="Ex.: aguardando retorno do cliente"
					/>
					<Autocomplete
						freeSolo
						size="small"
						options={options?.data.documentTypes ?? []}
						value={form.documentType}
						onInputChange={(_e, v) => set("documentType", v)}
						renderInput={(params) => <TextField {...params} label="Tipo do documento" />}
					/>
					<Autocomplete
						freeSolo
						size="small"
						options={options?.data.platforms ?? []}
						value={form.platform}
						onInputChange={(_e, v) => set("platform", v)}
						renderInput={(params) => <TextField {...params} label="Plataforma de assinatura" />}
					/>
					<TextField
						size="small"
						label="Tipo da solução"
						value={form.solution}
						onChange={(e) => set("solution", e.target.value)}
					/>
					<SimpleSelect
						label="Contato comercial"
						value={form.ownerId}
						onChange={(v) => set("ownerId", v)}
						options={userOptions}
						emptyLabel="Sem responsável"
					/>
					<SimpleSelect
						label="Responsável no jurídico"
						value={form.legalId}
						onChange={(v) => set("legalId", v)}
						options={legalOptions}
						emptyLabel="Sem responsável"
					/>
					<FormControlLabel
						control={
							<Switch checked={form.registeredInLocxRe} onChange={(e) => set("registeredInLocxRe", e.target.checked)} />
						}
						label="Cadastrado no LocX RE"
					/>
				</div>
				<TextField
					size="small"
					fullWidth
					multiline
					minRows={2}
					label="Observações"
					value={form.notes}
					onChange={(e) => set("notes", e.target.value)}
				/>
				{form.stage !== contract.stage && (
					<TextField
						size="small"
						fullWidth
						label="Comentário da mudança de etapa (opcional)"
						value={form.note}
						onChange={(e) => set("note", e.target.value)}
					/>
				)}
				<div>
					<Typography variant="subtitle2" className="font-bold mb-2">
						Arquivos
					</Typography>
					<DocumentList
						documents={contract.documents}
						uploadKinds={["DRAFT", "SIGNED_CONTRACT", "OTHER"]}
						uploading={uploading}
						onUpload={(file, kind) => uploadDoc({ contractId: contract.id, file, kind }).unwrap()}
					/>
				</div>
				<div>
					<Typography variant="subtitle2" className="font-bold mb-1">
						Histórico
					</Typography>
					<div className="space-y-1">
						{contract.events.map((e) => (
							<Typography key={e.id} variant="body2" className="flex gap-2">
								<span className="opacity-60 shrink-0">{formatDateTime(e.createdAt)}</span>
								<span>
									{e.fromStage && e.fromStage !== e.toStage
										? `${CONTRACT_STAGE_META[e.fromStage].short} → ${CONTRACT_STAGE_META[e.toStage].short}`
										: CONTRACT_STAGE_META[e.toStage].short}
									{e.note ? ` · ${e.note}` : ""}
									{e.user ? ` · ${e.user.name}` : ""}
								</span>
							</Typography>
						))}
					</div>
				</div>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Fechar
				</Button>
				<Button onClick={save} loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</>
	);
}

/** Detalhe do contrato na esteira (M9): etapa, plataforma, arquivos, cadastro no LocX RE e histórico. */
export function ContractDialog({ id, onClose }: { id: number | null; onClose: () => void }) {
	const { data, isLoading } = useGetContractQuery(id ?? 0, { skip: !id });
	const contract = data?.data;
	return (
		<Dialog open={!!id} onClose={onClose} maxWidth="md" fullWidth>
			<DialogTitle
				onClose={onClose}
				subtitle={
					contract ? `${contract.documentType}${contract.solution ? ` · ${contract.solution}` : ""}` : undefined
				}
			>
				{contract ? <Link to={`/empresas/${contract.company.id}`}>{contract.company.name}</Link> : "Contrato"}
			</DialogTitle>
			{isLoading || !contract ? (
				<LoadingContent />
			) : (
				<ContractForm key={contract.id} contract={contract} onClose={onClose} />
			)}
		</Dialog>
	);
}
