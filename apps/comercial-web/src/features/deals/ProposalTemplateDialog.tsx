import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import { useSaveServiceMutation } from "@/store/api/endpoints";
import { useGetProposalTemplateQuery } from "@/store/api/salesApi";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useState } from "react";

/** Gestor edita o modelo de proposta do serviço (começa pelo texto dos modelos .docx do time). */
export function ProposalTemplateDialog({
	serviceId,
	serviceName,
	onClose,
}: { serviceId: number; serviceName: string; onClose: () => void }) {
	const notify = useNotify();
	const { data } = useGetProposalTemplateQuery(serviceId, { refetchOnMountOrArgChange: true });
	const [save, { isLoading }] = useSaveServiceMutation();
	const [text, setText] = useState("");
	useEffect(() => setText(data?.data.template ?? ""), [data]);
	const submit = async (value: string | null) => {
		try {
			await save({ id: serviceId, proposalTemplate: value }).unwrap();
			notify.success(value ? "Modelo salvo" : "Voltou ao modelo padrão");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="md">
			<DialogTitle
				onClose={onClose}
				subtitle={data?.data.custom ? "Modelo editado pela gestão" : "Modelo padrão (texto dos modelos .docx)"}
			>
				Modelo de proposta: {serviceName}
			</DialogTitle>
			<DialogContent className="space-y-2">
				<Typography variant="body2" color="text.secondary">
					Uma linha por parágrafo. Linhas curtas em MAIÚSCULAS viram títulos. As duas primeiras linhas vão para a capa.
					Campos preenchidos com os dados do negócio:{" "}
					{(data?.data.fields ?? []).map((f) => (
						<code key={f.key} title={f.label} className="mx-0.5">
							{`{{${f.key}}}`}
						</code>
					))}
				</Typography>
				<TextField value={text} onChange={(e) => setText(e.target.value)} multiline minRows={16} fullWidth />
			</DialogContent>
			<DialogActions className="flex-wrap gap-1">
				{data?.data.custom && (
					<Button color="inherit" className="mr-auto" onClick={() => submit(null)}>
						Voltar ao padrão
					</Button>
				)}
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={() => submit(text)} disabled={isLoading || !text.trim()}>
					Salvar modelo
				</Button>
			</DialogActions>
		</Dialog>
	);
}
