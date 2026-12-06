import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import {
	useGetCompanyDocumentsQuery,
	useGetDraftRequestQuery,
	useRequestDraftMutation,
	useUploadCompanyDocumentMutation,
} from "@/store/api/contractsApi";
import type { DealDetail } from "@/store/api/types";
import { formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { CheckCircle2, Circle, FileSignature, Send } from "lucide-react";
import { useState } from "react";
import { ContractDialog, FarolChip } from "./ContractDialog";
import { DocumentList } from "./DocumentList";
import { CONTRACT_STAGE_META } from "./constants";

const REQUIREMENTS = ["CNPJ da empresa", "Arquivo da proposta", "Contrato social da empresa"];

/** No card do negócio: pedir a minuta ao jurídico (T18) e acompanhar o contrato na esteira (M9). */
export function ContractCard({ deal }: { deal: DealDetail }) {
	const notify = useNotify();
	const { data } = useGetDraftRequestQuery(deal.id);
	const { data: docs } = useGetCompanyDocumentsQuery(deal.company.id);
	const [uploadDoc, { isLoading: uploading }] = useUploadCompanyDocumentMutation();
	const [requestDraft, { isLoading }] = useRequestDraftMutation();
	const [asking, setAsking] = useState(false);
	const [note, setNote] = useState("");
	const [openId, setOpenId] = useState<number | null>(null);
	const info = data?.data;
	const contract = info?.contract ?? null;
	const missing = info?.missing ?? [];
	const socialDocs = (docs?.data ?? []).filter((d) => d.kind === "SOCIAL_CONTRACT");
	const canAsk = ["PROPOSAL", "CONTRACT"].includes(deal.stage) || deal.status === "WON";

	const submit = async () => {
		try {
			const result = await requestDraft({ dealId: deal.id, note: note || null }).unwrap();
			notify.success(
				result.data.emailed
					? `Minuta pedida: e-mail enviado para ${result.data.recipients.join(", ")}`
					: "Minuta pedida e contrato aberto na esteira. O e-mail não saiu: confira o e-mail do jurídico em Configurações",
			);
			setAsking(false);
			setNote("");
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Paper variant="outlined" className="p-4 space-y-3">
			<div className="flex items-center justify-between gap-2">
				<Typography variant="subtitle2" className="font-bold flex items-center gap-1.5">
					<FileSignature size={16} /> Contrato
				</Typography>
				{contract && (
					<Button size="small" variant="text" onClick={() => setOpenId(contract.id)}>
						Abrir
					</Button>
				)}
			</div>
			{contract ? (
				<div className="space-y-1.5">
					<div className="flex items-center gap-2 flex-wrap">
						<Typography
							variant="body2"
							className="font-semibold"
							sx={{ color: CONTRACT_STAGE_META[contract.stage].color }}
						>
							{CONTRACT_STAGE_META[contract.stage].label}
						</Typography>
						<FarolChip contract={contract} />
					</div>
					{contract.platform && (
						<Typography variant="caption" color="text.secondary" component="div">
							Plataforma: {contract.platform}
						</Typography>
					)}
					{contract.draftRequestedAt && (
						<Typography variant="caption" color="text.secondary" component="div">
							Minuta pedida em {formatShortDate(contract.draftRequestedAt)}
						</Typography>
					)}
					<Typography
						variant="caption"
						color={contract.registeredInLocxRe ? "success.main" : "text.secondary"}
						component="div"
					>
						{contract.registeredInLocxRe ? "Cadastrado no LocX RE" : "Ainda não cadastrado no LocX RE"}
					</Typography>
				</div>
			) : (
				<div className="space-y-1">
					{REQUIREMENTS.map((r) => {
						const done = !missing.includes(r);
						return (
							<Typography
								key={r}
								variant="body2"
								className="flex items-center gap-1.5"
								color={done ? "text.primary" : "text.secondary"}
							>
								{done ? <CheckCircle2 size={15} color="#2E7D32" /> : <Circle size={15} />} {r}
							</Typography>
						);
					})}
				</div>
			)}
			<div>
				<Typography variant="caption" color="text.secondary" component="div" className="mb-1">
					Contrato social da empresa
				</Typography>
				<DocumentList
					documents={socialDocs}
					uploadKinds={["SOCIAL_CONTRACT"]}
					uploading={uploading}
					onUpload={(file, kind) => uploadDoc({ companyId: deal.company.id, file, kind }).unwrap()}
				/>
			</div>
			<Button
				fullWidth
				variant={contract ? "outlined" : "contained"}
				color={contract ? "inherit" : "primary"}
				startIcon={<Send size={15} />}
				disabled={!canAsk || missing.length > 0}
				onClick={() => setAsking(true)}
				title={
					!canAsk
						? "Disponível a partir da etapa Envio de proposta"
						: missing.length
							? `Falta: ${missing.join(", ")}`
							: undefined
				}
			>
				{contract ? "Pedir minuta de novo" : "Pedir minuta ao jurídico"}
			</Button>
			<Dialog open={asking} onClose={() => setAsking(false)} maxWidth="xs" fullWidth>
				<DialogTitle
					onClose={() => setAsking(false)}
					subtitle="Vai por e-mail com a última proposta e o contrato social anexados, com assunto padronizado."
				>
					Pedir minuta ao jurídico
				</DialogTitle>
				<DialogContent>
					<TextField
						size="small"
						fullWidth
						multiline
						minRows={3}
						label="Observações para o jurídico (opcional)"
						value={note}
						onChange={(e) => setNote(e.target.value)}
					/>
				</DialogContent>
				<DialogActions>
					<Button variant="outlined" color="inherit" onClick={() => setAsking(false)}>
						Cancelar
					</Button>
					<Button onClick={submit} loading={isLoading}>
						Enviar pedido
					</Button>
				</DialogActions>
			</Dialog>
			<ContractDialog id={openId} onClose={() => setOpenId(null)} />
		</Paper>
	);
}
