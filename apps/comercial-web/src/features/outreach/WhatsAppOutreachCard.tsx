import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import {
	type OutreachKind,
	useClassifyReplyMutation,
	useGenerateOutreachMutation,
	useGetOutreachStatusQuery,
	useMarkOutreachSentMutation,
	useSaveOutreachMessageMutation,
	useSetWhatsappConsentMutation,
} from "@/store/api/outreachApi";
import type { Contact, WhatsappConsent } from "@/store/api/types";
import { formatShortDate, whatsappLink } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { ChevronDown, ChevronUp, MessageCircle, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SimpleSelect } from "../deals/components";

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

type OutreachContact = Pick<
	Contact,
	"id" | "name" | "phone" | "phone2" | "phone3" | "whatsappConsent" | "whatsappConsentAt" | "whatsappConsentText"
>;

export function ConsentChip({ contact }: { contact: Pick<Contact, "whatsappConsent" | "whatsappConsentAt"> }) {
	const consent = contact.whatsappConsent ?? "PENDING";
	return (
		<Chip
			size="small"
			color={CONSENT_COLORS[consent]}
			variant={consent === "PENDING" ? "outlined" : "filled"}
			label={`${CONSENT_LABELS[consent]}${contact.whatsappConsentAt ? ` em ${formatShortDate(contact.whatsappConsentAt)}` : ""}`}
		/>
	);
}

/** Registrar a resposta do contato: o CRM sugere a situação, o vendedor confirma. */
function ReplyDialog({ contact, dealId, onClose }: { contact: OutreachContact; dealId?: number; onClose: () => void }) {
	const notify = useNotify();
	const [text, setText] = useState("");
	const [consent, setConsent] = useState<WhatsappConsent | null>(null);
	const [classify] = useClassifyReplyMutation();
	const [save, { isLoading }] = useSetWhatsappConsentMutation();
	useEffect(() => {
		if (!text.trim()) return;
		const timer = setTimeout(async () => {
			const res = await classify({ text, contactName: contact.name })
				.unwrap()
				.catch(() => null);
			if (res?.data.consent) setConsent(res.data.consent);
		}, 400);
		return () => clearTimeout(timer);
	}, [text, classify, contact.name]);
	const submit = async () => {
		if (!consent) return;
		try {
			await save({ contactId: contact.id, consent, text: text || null, dealId: dealId ?? null }).unwrap();
			notify.success("Resposta registrada");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle
				onClose={onClose}
				subtitle="Cole a resposta exata (pode ser a conversa copiada do WhatsApp, com várias mensagens seguidas): ela fica gravada como prova do aceite."
			>
				Resposta de {contact.name}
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
				/>
				<SimpleSelect
					label="Situação do aceite"
					value={consent}
					onChange={(v) => setConsent(v as WhatsappConsent | null)}
					options={(["OPTED_IN", "OPTED_OUT", "WRONG_NUMBER", "PENDING"] as const).map((c) => ({
						value: c,
						label: CONSENT_LABELS[c],
					}))}
					helperText="Só um “sim” claro à pergunta de permissão conta como aceite. “Sair” bloqueia novos envios."
				/>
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
 * Pesquisa da empresa e mensagem personalizada com IA, envio em um clique pelo WhatsApp do vendedor
 * e registro do aceite. Usado no negócio e no prospect.
 */
export function WhatsAppOutreachCard({
	kind,
	id,
	research,
	researchAt,
	message,
	messageAt,
	contacts,
	defaultContactId,
	dealId,
}: {
	kind: OutreachKind;
	id: number;
	research: string | null | undefined;
	researchAt: string | null | undefined;
	message: string | null;
	messageAt: string | null;
	contacts: OutreachContact[];
	defaultContactId?: number | null;
	dealId?: number;
}) {
	const notify = useNotify();
	const { data: status } = useGetOutreachStatusQuery();
	const [generate, { isLoading: generating }] = useGenerateOutreachMutation();
	const [saveMessage, { isLoading: saving }] = useSaveOutreachMessageMutation();
	const [markSent] = useMarkOutreachSentMutation();
	const [text, setText] = useState(message ?? "");
	const [showResearch, setShowResearch] = useState(false);
	const [replyOpen, setReplyOpen] = useState(false);
	useEffect(() => setText(message ?? ""), [message]);

	const withPhone = contacts.filter((c) => c.phone || c.phone2 || c.phone3);
	const [contactId, setContactId] = useState<number | null>(null);
	const contact =
		withPhone.find((c) => c.id === contactId) ??
		withPhone.find((c) => c.id === defaultContactId) ??
		withPhone[0] ??
		null;
	const phones = useMemo(
		() => (contact ? [contact.phone, contact.phone2, contact.phone3].filter((p): p is string => !!p) : []),
		[contact],
	);
	// Número errado: pula para o próximo telefone
	const [phone, setPhone] = useState<string | null>(null);
	const chosenPhone =
		phone && phones.includes(phone)
			? phone
			: ((contact?.whatsappConsent === "WRONG_NUMBER" ? phones[1] : phones[0]) ?? null);
	const blocked = contact?.whatsappConsent === "OPTED_OUT";

	const runGenerate = async () => {
		try {
			await generate({ kind, id }).unwrap();
			setShowResearch(true);
			notify.success("Pesquisa e mensagem prontas. Revise antes de enviar.");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const persist = async () => {
		try {
			await saveMessage({ kind, id, message: text }).unwrap();
			notify.success("Mensagem salva");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const send = async () => {
		if (!contact || !chosenPhone || !text.trim()) return;
		window.open(`${whatsappLink(chosenPhone)}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
		try {
			if (text !== (message ?? "")) await saveMessage({ kind, id, message: text }).unwrap();
			await markSent({ kind, id, contactId: contact.id, phone: chosenPhone, message: text }).unwrap();
			notify.success("Envio registrado no histórico");
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Paper variant="outlined" className="p-4 space-y-3 min-w-0">
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<Typography variant="subtitle2" className="font-bold">
					Abordagem pelo WhatsApp
				</Typography>
				<Button
					size="small"
					variant="outlined"
					startIcon={<Sparkles size={14} />}
					onClick={runGenerate}
					loading={generating}
					disabled={!status?.data.aiEnabled}
					title={status?.data.aiEnabled ? undefined : "A IA ainda não foi configurada no servidor"}
				>
					{research ? "Pesquisar de novo" : "Pesquisar e escrever com IA"}
				</Button>
			</div>
			{generating && (
				<Typography variant="body2" color="text.secondary">
					Pesquisando a empresa na web e escrevendo a mensagem. Leva cerca de um minuto.
				</Typography>
			)}
			{research && (
				<div>
					<button
						type="button"
						className="flex items-center gap-1 text-sm font-semibold"
						onClick={() => setShowResearch((v) => !v)}
					>
						{showResearch ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
						Pesquisa da empresa{researchAt ? ` (${formatShortDate(researchAt)})` : ""}
					</button>
					<Collapse in={showResearch}>
						<Typography variant="body2" className="whitespace-pre-line break-words mt-1" color="text.secondary">
							{research}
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
				helperText={`${text.length} caracteres (ideal até 450)${messageAt ? ` · gerada em ${formatShortDate(messageAt)}` : ""}`}
				placeholder="Gere com a IA ou escreva aqui. Termine pedindo permissão e dizendo que basta responder “sair”."
			/>
			{withPhone.length === 0 ? (
				<Alert severity="info">Cadastre um contato com telefone para enviar pelo WhatsApp.</Alert>
			) : (
				<>
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
						<SimpleSelect
							label="Contato"
							value={contact ? String(contact.id) : null}
							onChange={(v) => {
								setContactId(v ? Number(v) : null);
								setPhone(null);
							}}
							options={withPhone.map((c) => ({ value: String(c.id), label: c.name }))}
						/>
						<SimpleSelect
							label="Telefone"
							value={chosenPhone}
							onChange={setPhone}
							options={phones.map((p, i) => ({ value: p, label: `${p}${i === 0 ? " (principal)" : ""}` }))}
						/>
					</div>
					{contact && (
						<div className="flex items-center gap-2 flex-wrap">
							<ConsentChip contact={contact} />
							{contact.whatsappConsentText && (
								<Typography variant="caption" color="text.secondary" className="break-words">
									“{contact.whatsappConsentText}”
								</Typography>
							)}
						</div>
					)}
					{blocked && (
						<Alert severity="warning">Este contato pediu para sair. Novos envios pelo WhatsApp ficam bloqueados.</Alert>
					)}
					<div className="flex gap-2 flex-wrap">
						<Button
							variant="contained"
							color="success"
							startIcon={<MessageCircle size={16} />}
							onClick={send}
							disabled={blocked || !chosenPhone || !text.trim()}
						>
							Abrir no WhatsApp
						</Button>
						<Button color="inherit" onClick={persist} loading={saving} disabled={text === (message ?? "")}>
							Salvar texto
						</Button>
						{contact && (
							<Button color="inherit" onClick={() => setReplyOpen(true)}>
								Registrar resposta
							</Button>
						)}
					</div>
				</>
			)}
			{replyOpen && contact && <ReplyDialog contact={contact} dealId={dealId} onClose={() => setReplyOpen(false)} />}
		</Paper>
	);
}
