import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import { useSaveHandoffDeliveryMutation, useSaveHandoffMutation } from "@/store/api/insightsApi";
import type { DealDetail, Handoff, HandoffScopeStatus } from "@/store/api/types";
import { formatCurrency, formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { SimpleSelect } from "./components";

export const SCOPE_STATUS_LABELS: Record<HandoffScopeStatus, string> = {
	PENDING: "Em entrega",
	FULL: "Entregue como vendido",
	PARTIAL: "Entregue em parte",
	NOT_DELIVERED: "Não entregue",
};
const SCOPE_COLOR: Record<HandoffScopeStatus, "default" | "success" | "warning" | "error"> = {
	PENDING: "default",
	FULL: "success",
	PARTIAL: "warning",
	NOT_DELIVERED: "error",
};

const day = (value: string | null | undefined) => (value ? value.slice(0, 10) : "");
const num = (value: string) => (value.trim() === "" ? null : Number(value.replace(",", ".")));
const str = (value: number | string | null | undefined) => (value === null || value === undefined ? "" : String(value));

/** O que o comercial prometeu (escopo, prazo, success fee, condições e responsável). */
function PromiseDialog({ dealId, handoff, onClose }: { dealId: number; handoff: Handoff | null; onClose: () => void }) {
	const notify = useNotify();
	const [save, { isLoading }] = useSaveHandoffMutation();
	const [form, setForm] = useState({
		scope: handoff?.scope ?? "",
		promisedAt: day(handoff?.promisedAt),
		successFeeEstimate: str(handoff?.successFeeEstimate),
		specialConditions: handoff?.specialConditions ?? "",
		deliveryOwner: handoff?.deliveryOwner ?? "",
		marginPlanned: str(handoff?.marginPlanned),
	});
	const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
	const submit = async () => {
		try {
			await save({
				dealId,
				scope: form.scope,
				promisedAt: form.promisedAt,
				successFeeEstimate: num(form.successFeeEstimate) ?? 0,
				specialConditions: form.specialConditions || null,
				deliveryOwner: form.deliveryOwner,
				marginPlanned: num(form.marginPlanned),
			}).unwrap();
			notify.success("Passagem salva");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>Prometido na venda</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<TextField
					label="Escopo vendido"
					value={form.scope}
					onChange={(e) => set("scope", e.target.value)}
					size="small"
					multiline
					minRows={3}
					className="sm:col-span-2"
				/>
				<TextField
					type="date"
					label="Prazo prometido"
					value={form.promisedAt}
					onChange={(e) => set("promisedAt", e.target.value)}
					size="small"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					label="Responsável pela entrega"
					value={form.deliveryOwner}
					onChange={(e) => set("deliveryOwner", e.target.value)}
					size="small"
				/>
				<TextField
					label="Success fee estimado (R$)"
					value={form.successFeeEstimate}
					onChange={(e) => set("successFeeEstimate", e.target.value)}
					size="small"
					inputMode="decimal"
				/>
				<TextField
					label="Margem prevista (%)"
					value={form.marginPlanned}
					onChange={(e) => set("marginPlanned", e.target.value)}
					size="small"
					inputMode="decimal"
					helperText="Vem do serviço; ajuste se a venda for diferente"
				/>
				<TextField
					label="Condições especiais"
					value={form.specialConditions}
					onChange={(e) => set("specialConditions", e.target.value)}
					size="small"
					multiline
					minRows={2}
					className="sm:col-span-2"
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button
					variant="contained"
					onClick={submit}
					disabled={
						isLoading || form.scope.trim().length < 3 || !form.promisedAt || form.deliveryOwner.trim().length < 2
					}
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** O que a operação entregou: situação do escopo, datas, success fee e margem realizados e satisfação. */
function DeliveryDialog({ dealId, handoff, onClose }: { dealId: number; handoff: Handoff; onClose: () => void }) {
	const notify = useNotify();
	const [save, { isLoading }] = useSaveHandoffDeliveryMutation();
	const [form, setForm] = useState({
		scopeStatus: handoff.scopeStatus,
		deliveryNote: handoff.deliveryNote ?? "",
		startedAt: day(handoff.startedAt),
		deliveredAt: day(handoff.deliveredAt),
		successFeeActual: str(handoff.successFeeActual),
		marginActual: str(handoff.marginActual),
		satisfaction: str(handoff.satisfaction),
		satisfactionNote: handoff.satisfactionNote ?? "",
	});
	const set = (key: keyof typeof form, value: string) => setForm({ ...form, [key]: value });
	const submit = async () => {
		try {
			await save({
				dealId,
				scopeStatus: form.scopeStatus,
				deliveryNote: form.deliveryNote || null,
				startedAt: form.startedAt || null,
				deliveredAt: form.deliveredAt || null,
				successFeeActual: num(form.successFeeActual),
				marginActual: num(form.marginActual),
				satisfaction: num(form.satisfaction),
				satisfactionNote: form.satisfactionNote || null,
			}).unwrap();
			notify.success("Entrega atualizada");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>Entrega (operação)</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<SimpleSelect
					label="Escopo"
					value={form.scopeStatus}
					onChange={(v) => set("scopeStatus", v ?? "PENDING")}
					options={Object.entries(SCOPE_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
				/>
				<TextField
					label="Satisfação do cliente (0 a 10)"
					value={form.satisfaction}
					onChange={(e) => set("satisfaction", e.target.value)}
					size="small"
					inputMode="numeric"
				/>
				<TextField
					type="date"
					label="Início da entrega"
					value={form.startedAt}
					onChange={(e) => set("startedAt", e.target.value)}
					size="small"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					type="date"
					label="Entregue em"
					value={form.deliveredAt}
					onChange={(e) => set("deliveredAt", e.target.value)}
					size="small"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					label="Success fee realizado (R$)"
					value={form.successFeeActual}
					onChange={(e) => set("successFeeActual", e.target.value)}
					size="small"
					inputMode="decimal"
				/>
				<TextField
					label="Margem realizada (%)"
					value={form.marginActual}
					onChange={(e) => set("marginActual", e.target.value)}
					size="small"
					inputMode="decimal"
				/>
				<TextField
					label="O que foi entregue / diferenças"
					value={form.deliveryNote}
					onChange={(e) => set("deliveryNote", e.target.value)}
					size="small"
					multiline
					minRows={2}
					className="sm:col-span-2"
				/>
				<TextField
					label="Comentário do cliente"
					value={form.satisfactionNote}
					onChange={(e) => set("satisfactionNote", e.target.value)}
					size="small"
					multiline
					minRows={2}
					className="sm:col-span-2"
				/>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button variant="contained" onClick={submit} disabled={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function Line({ label, value }: { label: string; value: string }) {
	return (
		<div className="flex justify-between gap-3 text-sm">
			<span className="opacity-70">{label}</span>
			<span className="text-right font-medium">{value}</span>
		</div>
	);
}

/** Handoff do negócio ganho: prometido pelo comercial e realizado pela operação. */
export function HandoffCard({ deal }: { deal: DealDetail }) {
	const [editing, setEditing] = useState<"promise" | "delivery" | null>(null);
	if (deal.status !== "WON") return null;
	const h = deal.handoff;
	return (
		<Paper variant="outlined" className="p-4 space-y-3 min-w-0">
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<Typography variant="subtitle2" className="font-bold">
					Passagem para a operação
				</Typography>
				{h && <Chip size="small" color={SCOPE_COLOR[h.scopeStatus]} label={SCOPE_STATUS_LABELS[h.scopeStatus]} />}
			</div>
			{!h ? (
				<>
					<Typography variant="body2" color="text.secondary">
						Este ganho ainda não tem handoff. Registre o escopo vendido, o prazo prometido e quem entrega.
					</Typography>
					<Button size="small" variant="contained" onClick={() => setEditing("promise")}>
						Registrar handoff
					</Button>
				</>
			) : (
				<>
					<Typography variant="body2" className="whitespace-pre-line">
						{h.scope}
					</Typography>
					<div className="space-y-1">
						<Line label="Prazo prometido" value={formatShortDate(h.promisedAt)} />
						<Line label="Responsável" value={h.deliveryOwner} />
						<Line
							label="Success fee"
							value={`${formatCurrency(Number(h.successFeeEstimate))}${
								h.successFeeActual !== null ? ` → ${formatCurrency(Number(h.successFeeActual))}` : " (estimado)"
							}`}
						/>
						{(h.marginPlanned !== null || h.marginActual !== null) && (
							<Line
								label="Margem"
								value={`${h.marginPlanned !== null ? `${Number(h.marginPlanned)}%` : "-"}${
									h.marginActual !== null ? ` → ${Number(h.marginActual)}%` : " (prevista)"
								}`}
							/>
						)}
						{h.deliveredAt && <Line label="Entregue em" value={formatShortDate(h.deliveredAt)} />}
						{h.satisfaction !== null && <Line label="Satisfação" value={`${h.satisfaction}/10`} />}
					</div>
					{h.specialConditions && (
						<Typography variant="caption" color="text.secondary" className="block whitespace-pre-line">
							Condições: {h.specialConditions}
						</Typography>
					)}
					<div className="flex gap-2 flex-wrap">
						<Button size="small" onClick={() => setEditing("delivery")} variant="outlined">
							Atualizar entrega
						</Button>
						<Button size="small" onClick={() => setEditing("promise")}>
							Editar prometido
						</Button>
					</div>
				</>
			)}
			{editing === "promise" && <PromiseDialog dealId={deal.id} handoff={h} onClose={() => setEditing(null)} />}
			{editing === "delivery" && h && <DeliveryDialog dealId={deal.id} handoff={h} onClose={() => setEditing(null)} />}
		</Paper>
	);
}
