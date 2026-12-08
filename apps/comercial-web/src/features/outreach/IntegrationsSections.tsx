import { useNotify } from "@/hooks/useNotify";
import { downloadFile } from "@/store/api/contractsApi";
import {
	useConnectRdMutation,
	useDisconnectRdMutation,
	useGetRdStatusQuery,
	useGetSendersQuery,
	useImportQueueMutation,
} from "@/store/api/outreachApi";
import type { AppSettings, QueueImportSummary } from "@/store/api/types";
import { useAppSelector } from "@/store/hooks";
import { formatShortDate } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { type ReactNode, useEffect, useState } from "react";
import { useSearchParams } from "react-router";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4 space-y-3 min-w-0">
			<div>
				<Typography variant="subtitle1" className="font-bold">
					{title}
				</Typography>
				{hint && (
					<Typography variant="body2" color="text.secondary">
						{hint}
					</Typography>
				)}
			</div>
			{children}
		</Paper>
	);
}

type Props = {
	form: AppSettings;
	set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
};

/** RD Station Marketing e prospecção pelo WhatsApp (Configurações, gestores). */
export function IntegrationsSections({ form, set }: Props) {
	const notify = useNotify();
	const token = useAppSelector((s) => s.auth.token);
	const [params, setParams] = useSearchParams();
	const { data: rd } = useGetRdStatusQuery();
	const { data: senders } = useGetSendersQuery();
	const [sendersText, setSendersText] = useState(() => (form.outreachSenders ?? ["A", "B", "C"]).join(", "));
	const [connect, { isLoading: connecting }] = useConnectRdMutation();
	const [disconnect, { isLoading: disconnecting }] = useDisconnectRdMutation();
	const [importQueue, { isLoading: importing }] = useImportQueueMutation();
	const [csv, setCsv] = useState<string | null>(null);
	const [summary, setSummary] = useState<QueueImportSummary | null>(null);
	const [conversionsText, setConversionsText] = useState(() => (form.rdLeadConversions ?? []).join("\n"));
	const changeConversions = (text: string) => {
		setConversionsText(text);
		set(
			"rdLeadConversions",
			text
				.split(/[\n,;]/)
				.map((c) => c.trim().toLowerCase())
				.filter(Boolean),
		);
	};
	const status = rd?.data;

	useEffect(() => {
		const result = params.get("rd");
		if (!result) return;
		if (result === "conectado") notify.success("RD Station conectado");
		else notify.apiError(null, "Não foi possível conectar o RD Station. Tente de novo.");
		params.delete("rd");
		setParams(params, { replace: true });
	}, [params, setParams, notify]);

	const startConnect = async () => {
		try {
			const res = await connect().unwrap();
			window.location.href = res.data.url;
		} catch (err) {
			notify.apiError(err);
		}
	};
	const stop = async () => {
		if (!window.confirm("Desconectar o RD Station? As mudanças de situação deixam de ir para o RD.")) return;
		try {
			await disconnect().unwrap();
			notify.success("RD Station desconectado");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const runImport = async (apply: boolean) => {
		if (!csv) return;
		try {
			const res = await importQueue({ csv, apply }).unwrap();
			setSummary(res.data);
			if (apply) {
				notify.success(`${res.data.updated} prospect(s) atualizados`);
				setCsv(null);
			}
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<>
			<Section
				title="RD Station Marketing"
				hint="A cada mudança de situação (inclusive em lote), o CRM atualiza o contato no RD: campo de situação e tags que separam nutrição (stand by) de declinado com motivo. A conta do RD é a mesma do CRM RE Patrimonial."
			>
				{!status ? null : !status.configured ? (
					<Alert severity="info">
						O app do RD ainda não foi configurado no servidor (RD_CLIENT_ID e RD_CLIENT_SECRET). No app do RD, use o
						endereço de retorno <b className="break-all">{status.callbackUrl}</b>.
					</Alert>
				) : (
					<div className="flex items-center gap-2 flex-wrap">
						<Chip
							size="small"
							color={status.connected ? "success" : "default"}
							label={
								status.connected
									? `Conectado${status.connectedAt ? ` em ${formatShortDate(status.connectedAt)}` : ""}`
									: "Não conectado"
							}
						/>
						{status.connected ? (
							<Button size="small" color="inherit" onClick={stop} loading={disconnecting}>
								Desconectar
							</Button>
						) : (
							<Button size="small" variant="contained" onClick={startConnect} loading={connecting}>
								Conectar ao RD Station
							</Button>
						)}
					</div>
				)}
				<FormControlLabel
					control={<Switch checked={form.rdSyncEnabled} onChange={(e) => set("rdSyncEnabled", e.target.checked)} />}
					label="Enviar as mudanças de situação ao RD"
				/>
				<TextField
					size="small"
					fullWidth
					label="Campo personalizado da situação no RD"
					value={form.rdStatusField}
					onChange={(e) => set("rdStatusField", e.target.value)}
					helperText={`Crie no RD os campos ${form.rdStatusField}, ${form.rdStatusField}_motivo e ${form.rdStatusField}_servico. Valores: em-andamento, nutricao, cliente, declinado.`}
				/>
				<FormControlLabel
					control={<Switch checked={!!form.rdUpdateFunnel} onChange={(e) => set("rdUpdateFunnel", e.target.checked)} />}
					label="Também mudar a etapa do funil padrão e registrar venda e perda"
				/>
				<Typography variant="caption" color="text.secondary" component="div">
					Deixe desligado enquanto o CRM RE Patrimonial usar a mesma conta do RD: o funil padrão (Lead, Lead
					qualificado, Cliente) é dele, e os dois mexendo no mesmo contato se sobrescrevem.
				</Typography>
				<TextField
					size="small"
					fullWidth
					multiline
					minRows={2}
					label="Formulários do RD que viram negócio aqui"
					value={conversionsText}
					onChange={(e) => changeConversions(e.target.value)}
					helperText="Só para formulários sem o campo produto (o script do site preenche patrimonial, corporativo ou conteudo e o CRM decide sozinho). Identificador da conversão no RD, um por linha. Vazio: todos, menos os do RE Patrimonial. Os ignorados aparecem no registro abaixo."
				/>
				{!!status?.logs.length && (
					<div className="space-y-1 max-h-48 overflow-auto">
						{status.logs.map((log) => (
							<Typography key={log.id} variant="caption" component="div" className="break-words">
								<span
									className={
										log.status === "ERROR"
											? "text-red-600"
											: log.status === "IGNORED"
												? "text-gray-500"
												: "text-green-700"
									}
								>
									●
								</span>{" "}
								{formatShortDate(log.createdAt)} · {log.dealId ? `#${log.dealId} · ` : ""}
								{log.message}
							</Typography>
						))}
					</div>
				)}
			</Section>
			<Section
				title="Prospecção pelo WhatsApp"
				hint="A mensagem gerada pela IA leva um link com UTMs (whatsapp / prospeccao / serviço-mês). A fila do OpenBot sai e volta por planilha CSV, sem dados pessoais além de nome e telefone."
			>
				<TextField
					size="small"
					fullWidth
					label="Página do link nas mensagens"
					value={form.outreachBaseUrl}
					onChange={(e) => set("outreachBaseUrl", e.target.value)}
				/>
				<div className="grid gap-3 sm:grid-cols-2">
					<TextField
						size="small"
						label="Números de envio"
						value={sendersText}
						onChange={(e) => {
							setSendersText(e.target.value);
							set(
								"outreachSenders",
								e.target.value
									.split(/[\s,;]+/)
									.map((v) => v.trim().toUpperCase())
									.filter(Boolean),
							);
						}}
						helperText="Cada contato fica preso a um número. Ex.: A, B, C"
					/>
					<TextField
						size="small"
						type="number"
						label="Teto por número por dia"
						value={form.outreachDailyCap ?? 20}
						onChange={(e) => set("outreachDailyCap", Number(e.target.value))}
						helperText="Referência para a trava do OpenBot"
						slotProps={{ htmlInput: { min: 1, max: 60 } }}
					/>
				</div>
				{!!senders?.data.senders.length && (
					<div className="overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="text-left">
									<th className="py-1 pr-2">Número</th>
									<th className="py-1 pr-2 text-right">Contatos</th>
									<th className="py-1 pr-2 text-right">Hoje</th>
									<th className="py-1 pr-2 text-right">Enviadas</th>
									<th className="py-1 pr-2 text-right">Responderam</th>
									<th className="py-1 pr-2 text-right">Aceites</th>
									<th className="py-1 pr-2 text-right">Saíram</th>
									<th className="py-1 text-right">Errados</th>
								</tr>
							</thead>
							<tbody>
								{senders.data.senders.map((s) => (
									<tr key={s.sender} className="border-t border-gray-200">
										<td className="py-1 pr-2 font-bold">{s.sender}</td>
										<td className="py-1 pr-2 text-right">{s.contacts}</td>
										<td
											className={`py-1 pr-2 text-right ${s.sentToday >= senders.data.dailyCap ? "text-red-600 font-bold" : ""}`}
										>
											{s.sentToday}/{senders.data.dailyCap}
										</td>
										<td className="py-1 pr-2 text-right">{s.sent}</td>
										<td className="py-1 pr-2 text-right">{s.replied}</td>
										<td className="py-1 pr-2 text-right">{s.optedIn}</td>
										<td className="py-1 pr-2 text-right">{s.optedOut}</td>
										<td className="py-1 text-right">{s.wrong}</td>
									</tr>
								))}
							</tbody>
						</table>
						<Typography variant="caption" color="text.secondary">
							Números da última fila importada. "Hoje" conta os envios com data de hoje.
						</Typography>
					</div>
				)}
				<div className="flex gap-2 flex-wrap">
					<Button
						variant="outlined"
						size="small"
						onClick={() => downloadFile("/outreach/queue.csv", "fila.csv", token).catch((e) => notify.apiError(e))}
					>
						Baixar fila.csv (prospects novos e em contato)
					</Button>
					<Button
						variant="outlined"
						size="small"
						onClick={() => downloadFile("/outreach/optout.csv", "optout.csv", token).catch((e) => notify.apiError(e))}
					>
						Baixar optout.csv (bloqueados)
					</Button>
					<Button variant="outlined" size="small" component="label">
						Escolher resultado da fila
						<input
							type="file"
							accept=".csv,text/csv"
							hidden
							onChange={async (e) => {
								const file = e.target.files?.[0];
								if (!file) return;
								setCsv(await file.text());
								setSummary(null);
								e.target.value = "";
							}}
						/>
					</Button>
				</div>
				{csv && (
					<div className="flex gap-2 flex-wrap">
						<Button size="small" onClick={() => runImport(false)} loading={importing}>
							Simular importação
						</Button>
						<Button size="small" variant="contained" onClick={() => runImport(true)} loading={importing}>
							Aplicar
						</Button>
					</div>
				)}
				{summary && (
					<Alert severity={summary.errors.length ? "warning" : "success"}>
						{summary.applied ? "Importado" : "Simulação"}: {summary.rows} linha(s), {summary.updated} prospect(s)
						atualizados, {summary.optedIn} aceite(s), {summary.optedOut} saída(s), {summary.wrong} número(s) errado(s),{" "}
						{summary.questions} pergunta(s), {summary.skipped} sem resultado.
						{summary.errors.slice(0, 5).map((e) => (
							<div key={e}>{e}</div>
						))}
					</Alert>
				)}
			</Section>
		</>
	);
}
