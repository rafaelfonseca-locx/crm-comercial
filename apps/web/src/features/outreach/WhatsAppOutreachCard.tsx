import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { InfoCard } from "@/features/leads/components/details/InfoCards";
import { useNotify } from "@/hooks/useNotify";
import type { Lead, WhatsappConsent } from "@/store/api/@types/lead.types";
import {
	useClassifyReplyMutation,
	useGenerateOutreachMutation,
	useGetOutreachStatusQuery,
	useMarkOutreachSentMutation,
	useSaveOutreachMessageMutation,
	useSetWhatsappConsentMutation,
} from "@/store/api/endpoints/outreach.endpoints";
import { formatShortDate, whatsappLink } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronDown, ChevronUp, MessageCircle, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

export const CONSENT_LABELS: Record<WhatsappConsent, string> = {
	PENDING: "Aceite pendente",
	OPTED_IN: "Aceitou o WhatsApp",
	OPTED_OUT: "Pediu para sair",
	WRONG_NUMBER: "Número errado",
};
const CONSENT_COLORS: Record<WhatsappConsent, "default" | "success" | "error" | "warning"> = {
	PENDING: "default",
	OPTED_IN: "success",
	OPTED_OUT: "error",
	WRONG_NUMBER: "warning",
};

/** Registrar a resposta: o CRM sugere a situação pelo texto, o vendedor confirma. */
function ReplyDialog({ lead, onClose }: { lead: Lead; onClose: () => void }) {
	const notify = useNotify();
	const [text, setText] = useState("");
	const [consent, setConsent] = useState<WhatsappConsent | "">("");
	const [classify] = useClassifyReplyMutation();
	const [save, { isLoading }] = useSetWhatsappConsentMutation();
	useEffect(() => {
		if (!text.trim()) return;
		const timer = setTimeout(async () => {
			const res = await classify(text)
				.unwrap()
				.catch(() => null);
			if (res?.data.consent) setConsent(res.data.consent);
		}, 400);
		return () => clearTimeout(timer);
	}, [text, classify]);
	const submit = async () => {
		if (!consent) return;
		try {
			await save({ id: lead.id, consent, text: text || null }).unwrap();
			notify.success("Resposta registrada");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm" fullWidth>
			<DialogTitle onClose={onClose} subtitle="Cole a resposta exata: ela fica gravada como prova do aceite.">
				Resposta de {lead.name}
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					label="Texto da resposta"
					value={text}
					onChange={(e) => setText(e.target.value)}
					multiline
					minRows={3}
					fullWidth
					autoFocus
					sx={{ mt: 1 }}
				/>
				<TextField
					select
					fullWidth
					label="Situação do aceite"
					value={consent}
					onChange={(e) => setConsent(e.target.value as WhatsappConsent)}
					helperText="Só um “sim” claro à pergunta de permissão conta como aceite. “Sair” bloqueia novos envios."
				>
					{(["OPTED_IN", "OPTED_OUT", "WRONG_NUMBER", "PENDING"] as const).map((c) => (
						<MenuItem key={c} value={c}>
							{CONSENT_LABELS[c]}
						</MenuItem>
					))}
				</TextField>
			</DialogContent>
			<DialogActions>
				<Button color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={submit} disabled={!consent} loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/**
 * Pesquisa da holding e mensagem com IA, envio em um clique pelo WhatsApp do vendedor e registro do aceite
 * (mesmo desenho do CRM comercial). Só nome da holding, site, cidade e primeiro nome vão para a IA.
 */
export function WhatsAppOutreachCard({ lead }: { lead: Lead }) {
	const notify = useNotify();
	const { data: status } = useGetOutreachStatusQuery();
	const [generate, { isLoading: generating }] = useGenerateOutreachMutation();
	const [saveMessage, { isLoading: saving }] = useSaveOutreachMessageMutation();
	const [markSent] = useMarkOutreachSentMutation();
	const [text, setText] = useState(lead.aiMessage ?? "");
	const [showResearch, setShowResearch] = useState(false);
	const [replyOpen, setReplyOpen] = useState(false);
	useEffect(() => setText(lead.aiMessage ?? ""), [lead.aiMessage]);

	const consent = lead.whatsappConsent ?? "PENDING";
	const blocked = consent === "OPTED_OUT";
	const aiEnabled = !!status?.data.aiEnabled;

	const runGenerate = async () => {
		try {
			await generate(lead.id).unwrap();
			setShowResearch(true);
			notify.success("Pesquisa e mensagem prontas. Revise antes de enviar.");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const persist = async () => {
		try {
			await saveMessage({ id: lead.id, message: text }).unwrap();
			notify.success("Mensagem salva");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const send = async () => {
		if (!lead.phone || !text.trim()) return;
		window.open(`${whatsappLink(lead.phone)}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
		try {
			if (text !== (lead.aiMessage ?? "")) await saveMessage({ id: lead.id, message: text }).unwrap();
			await markSent({ id: lead.id, phone: lead.phone, message: text }).unwrap();
			notify.success("Envio registrado no histórico");
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<InfoCard
			title="Abordagem pelo WhatsApp"
			info="A IA pesquisa a holding na web e escreve a primeira mensagem com o link da LocX (com UTMs). Você revisa, envia pelo seu WhatsApp e registra a resposta. Só o “sim” claro conta como aceite."
			action={
				<Button
					size="small"
					startIcon={<Sparkles size={14} />}
					onClick={runGenerate}
					loading={generating}
					disabled={!aiEnabled}
					title={aiEnabled ? undefined : "A IA ainda não foi configurada no servidor"}
				>
					{lead.aiResearch ? "Refazer" : "Escrever com IA"}
				</Button>
			}
		>
			<div className="space-y-3">
				<div className="flex items-center gap-2 flex-wrap">
					<Chip
						size="small"
						color={CONSENT_COLORS[consent]}
						variant={consent === "PENDING" ? "outlined" : "filled"}
						label={`${CONSENT_LABELS[consent]}${lead.whatsappConsentAt ? ` em ${formatShortDate(lead.whatsappConsentAt)}` : ""}`}
					/>
					{lead.whatsappConsentText && (
						<Typography variant="caption" color="text.secondary" className="break-words">
							“{lead.whatsappConsentText}”
						</Typography>
					)}
				</div>
				{generating && (
					<Typography variant="body2" color="text.secondary">
						Pesquisando a holding na web e escrevendo a mensagem. Leva cerca de um minuto.
					</Typography>
				)}
				{lead.aiResearch && (
					<div>
						<button
							type="button"
							className="flex items-center gap-1 text-sm font-semibold"
							onClick={() => setShowResearch((v) => !v)}
						>
							{showResearch ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
							Pesquisa
						</button>
						<Collapse in={showResearch}>
							<Typography variant="body2" className="whitespace-pre-line break-words mt-1" color="text.secondary">
								{lead.aiResearch}
							</Typography>
						</Collapse>
					</div>
				)}
				<TextField
					label="Mensagem"
					value={text}
					onChange={(e) => setText(e.target.value)}
					multiline
					minRows={4}
					fullWidth
					size="small"
					helperText={`${text.length} caracteres (ideal até 450)${lead.aiMessageAt ? ` · gerada em ${formatShortDate(lead.aiMessageAt)}` : ""}`}
					placeholder="Gere com a IA ou escreva aqui. Termine pedindo permissão e dizendo que basta responder “sair”."
				/>
				{blocked && (
					<Alert severity="warning">Este lead pediu para sair. Novos envios pelo WhatsApp ficam bloqueados.</Alert>
				)}
				{!lead.phone && <Alert severity="info">Cadastre o telefone do lead para enviar pelo WhatsApp.</Alert>}
				<div className="flex gap-2 flex-wrap">
					<Button
						variant="contained"
						color="success"
						size="small"
						startIcon={<MessageCircle size={16} />}
						onClick={send}
						disabled={blocked || !lead.phone || !text.trim()}
					>
						Abrir no WhatsApp
					</Button>
					<Button
						size="small"
						color="inherit"
						onClick={persist}
						loading={saving}
						disabled={text === (lead.aiMessage ?? "")}
					>
						Salvar texto
					</Button>
					<Button size="small" color="inherit" onClick={() => setReplyOpen(true)}>
						Registrar resposta
					</Button>
				</div>
			</div>
			{replyOpen && <ReplyDialog lead={lead} onClose={() => setReplyOpen(false)} />}
		</InfoCard>
	);
}
