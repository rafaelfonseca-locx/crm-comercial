import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SimpleSelect, formatMonth } from "@/features/deals/components";
import { useNotify } from "@/hooks/useNotify";
import { useGetServicesQuery } from "@/store/api/endpoints";
import {
	useDeleteInvestmentMutation,
	useGetInvestmentsQuery,
	useSaveInvestmentMutation,
} from "@/store/api/insightsApi";
import type { Investment, InvestmentKind } from "@/store/api/types";
import { formatCurrency } from "@/utils/formatters";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

export const INVESTMENT_KIND_LABELS: Record<InvestmentKind, string> = {
	MARKETING: "Marketing (mídia, RD, conteúdo)",
	SALES_TEAM: "Time comercial (salários, comissões)",
	PRODUCT: "Produto (desenvolvimento, lançamento)",
	EVENT: "Feiras e eventos",
	OTHER: "Outro",
};

type Form = {
	id?: string;
	month: string;
	kind: InvestmentKind;
	channel: string;
	serviceId: number | null;
	amount: string;
	notes: string;
};

function InvestmentDialog({
	form: initial,
	channels,
	onClose,
}: { form: Form; channels: string[]; onClose: () => void }) {
	const notify = useNotify();
	const [form, setForm] = useState(initial);
	const { data: services } = useGetServicesQuery();
	const [save, { isLoading }] = useSaveInvestmentMutation();
	const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm({ ...form, [key]: value });
	const amount = Number(form.amount.replace(/\./g, "").replace(",", "."));
	const submit = async () => {
		try {
			await save({
				id: form.id,
				month: form.month,
				kind: form.kind,
				channel: form.channel.trim(),
				serviceId: form.serviceId,
				amount,
				notes: form.notes || null,
			}).unwrap();
			notify.success("Investimento salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>{form.id ? "Editar investimento" : "Lançar investimento"}</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<TextField
					type="month"
					label="Mês"
					value={form.month}
					onChange={(e) => set("month", e.target.value)}
					size="small"
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<SimpleSelect
					label="Tipo"
					value={form.kind}
					onChange={(v) => set("kind", (v ?? "MARKETING") as InvestmentKind)}
					options={Object.entries(INVESTMENT_KIND_LABELS).map(([value, label]) => ({ value, label }))}
				/>
				<Autocomplete
					freeSolo
					options={channels}
					value={form.channel}
					onInputChange={(_e, v) => set("channel", v)}
					renderInput={(params) => (
						<TextField {...params} size="small" label="Canal (opcional)" helperText="Mesmo nome da origem dos leads" />
					)}
				/>
				<SimpleSelect
					label="Produto (opcional)"
					value={form.serviceId ? String(form.serviceId) : null}
					onChange={(v) => set("serviceId", v ? Number(v) : null)}
					options={(services?.data.services ?? []).map((s) => ({ value: String(s.id), label: s.name }))}
					emptyLabel="Todos"
				/>
				<TextField
					label="Valor (R$)"
					value={form.amount}
					onChange={(e) => set("amount", e.target.value)}
					size="small"
					inputMode="decimal"
				/>
				<TextField label="Observação" value={form.notes} onChange={(e) => set("notes", e.target.value)} size="small" />
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Cancelar</Button>
				<Button
					variant="contained"
					onClick={submit}
					disabled={isLoading || !form.month || !(amount >= 0) || !form.amount}
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/**
 * Investimentos do mês (marketing por canal, time comercial, produto). Base do CAC, do payback e do retorno
 * de produto novo no painel da diretoria. Lance valores fechados, sem dados pessoais.
 */
export function InvestmentsCard({ year }: { year: number }) {
	const { data } = useGetInvestmentsQuery({ year });
	const [remove] = useDeleteInvestmentMutation();
	const [editing, setEditing] = useState<Form | null>(null);
	const rows = data?.data.rows ?? [];
	const channels = data?.data.channels ?? [];
	const total = rows.reduce((a, r) => a + Number(r.amount), 0);
	const toForm = (r: Investment): Form => ({
		id: r.id,
		month: r.month.slice(0, 7),
		kind: r.kind,
		channel: r.channel,
		serviceId: r.serviceId,
		amount: String(Number(r.amount)),
		notes: r.notes ?? "",
	});
	return (
		<Paper variant="outlined" className="p-4 flex flex-col gap-3">
			<div className="flex items-center justify-between gap-2 flex-wrap">
				<div>
					<Typography variant="subtitle1" className="font-bold">
						Investimentos de {year}
					</Typography>
					<Typography variant="body2" color="text.secondary">
						Custos por mês, canal e produto. Alimentam CAC, payback e quanto falta para um produto novo se pagar. Os
						custos das feiras já entram sozinhos.
					</Typography>
				</div>
				<Button
					startIcon={<Plus size={16} />}
					onClick={() =>
						setEditing({
							month: `${year}-${String(new Date().getMonth() + 1).padStart(2, "0")}`,
							kind: "MARKETING",
							channel: "",
							serviceId: null,
							amount: "",
							notes: "",
						})
					}
				>
					Lançar
				</Button>
			</div>
			{!rows.length ? (
				<EmptyState compact title="Nenhum investimento lançado neste ano" />
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-left text-xs opacity-70">
								<th className="py-1 pr-2">Mês</th>
								<th className="py-1 pr-2">Tipo</th>
								<th className="py-1 pr-2">Canal</th>
								<th className="py-1 pr-2">Produto</th>
								<th className="py-1 pr-2 text-right">Valor</th>
								<th />
							</tr>
						</thead>
						<tbody>
							{rows.map((r) => (
								<tr key={r.id} className="border-t border-gray-500/15">
									<td className="py-1.5 pr-2">{formatMonth(r.month)}</td>
									<td className="py-1.5 pr-2">{INVESTMENT_KIND_LABELS[r.kind].split(" (")[0]}</td>
									<td className="py-1.5 pr-2">{r.channel || "-"}</td>
									<td className="py-1.5 pr-2">{r.service?.name ?? "Todos"}</td>
									<td className="py-1.5 pr-2 text-right tabular-nums">{formatCurrency(Number(r.amount))}</td>
									<td className="py-1.5 text-right whitespace-nowrap">
										<IconButton size="small" aria-label="Editar" onClick={() => setEditing(toForm(r))}>
											<Pencil size={14} />
										</IconButton>
										<IconButton
											size="small"
											aria-label="Excluir"
											onClick={() => window.confirm("Excluir este lançamento?") && remove(r.id)}
										>
											<Trash2 size={14} />
										</IconButton>
									</td>
								</tr>
							))}
							<tr className="border-t border-gray-500/30 font-semibold">
								<td className="py-1.5" colSpan={4}>
									Total
								</td>
								<td className="py-1.5 pr-2 text-right tabular-nums">{formatCurrency(total)}</td>
								<td />
							</tr>
						</tbody>
					</table>
				</div>
			)}
			{editing && <InvestmentDialog form={editing} channels={channels} onClose={() => setEditing(null)} />}
		</Paper>
	);
}
