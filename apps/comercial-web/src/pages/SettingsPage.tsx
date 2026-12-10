import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { IntegrationsSections } from "@/features/outreach/IntegrationsSections";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useGetSettingsQuery, useSaveSettingsMutation, useSendWeeklyReportsMutation } from "@/store/api/contractsApi";
import type { AppSettings } from "@/store/api/types";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Settings } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
	return (
		<Paper variant="outlined" className="p-4 space-y-3">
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

/** Configurações gerais (gestores): jurídico, prazos dos alertas e relatório semanal. */
export function SettingsPage() {
	const notify = useNotify();
	const { isAdmin } = useAuth();
	const { data, isLoading } = useGetSettingsQuery();
	const [save, { isLoading: saving }] = useSaveSettingsMutation();
	const [sendNow, { isLoading: sending }] = useSendWeeklyReportsMutation();
	const [form, setForm] = useState<AppSettings | null>(null);
	const [emails, setEmails] = useState("");
	useEffect(() => {
		if (data?.data) {
			setForm(data.data);
			setEmails(data.data.legalEmails.join(", "));
		}
	}, [data]);
	if (isLoading || !form) return <LoadingContent />;
	const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => setForm({ ...form, [key]: value });

	const handleSave = async () => {
		try {
			await save({
				...form,
				legalEmails: emails
					.split(/[,;\s]+/)
					.map((e) => e.trim())
					.filter(Boolean),
			}).unwrap();
			notify.success("Configurações salvas");
		} catch (err) {
			notify.apiError(err);
		}
	};
	const handleSend = async () => {
		try {
			const result = await sendNow().unwrap();
			notify.success(`Relatório gerado para ${result.data.users} pessoa(s); ${result.data.emailed} e-mail(s) enviados`);
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle title="Configurações" icon={<Settings size={18} />} subInfo="Regras gerais do CRM comercial" />
					<Button onClick={handleSave} loading={saving}>
						Salvar
					</Button>
				</PageHeader>
			}
			content={
				<div className="grid gap-4 grid-cols-1 lg:grid-cols-2 max-w-5xl">
					<Section
						title="Jurídico"
						hint="Quem recebe o pedido de minuta. Se ficar vazio, vai para os usuários com papel Jurídico em Equipe."
					>
						<TextField
							size="small"
							fullWidth
							label="E-mails do jurídico"
							placeholder="juridico@locx.com.br, outra@locx.com.br"
							value={emails}
							onChange={(e) => setEmails(e.target.value)}
						/>
					</Section>
					<Section title="Alertas" hint="Prazos que acendem o farol e geram avisos.">
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
							<TextField
								size="small"
								type="number"
								label="Contrato em atenção (dias)"
								value={form.contractAttentionDays}
								onChange={(e) => set("contractAttentionDays", Number(e.target.value))}
							/>
							<TextField
								size="small"
								type="number"
								label="Contrato atrasado (dias)"
								value={form.contractLateDays}
								onChange={(e) => set("contractLateDays", Number(e.target.value))}
							/>
							<TextField
								size="small"
								type="number"
								label="Sem resposta (dias)"
								value={form.proposalNoResponseDays}
								onChange={(e) => set("proposalNoResponseDays", Number(e.target.value))}
							/>
						</div>
					</Section>
					<Section
						title="SLA do lead"
						hint="Metas usadas no painel: horas até o primeiro contato com o lead e dias até a primeira reunião."
					>
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
							<TextField
								size="small"
								type="number"
								label="Primeiro contato (horas)"
								value={form.slaFirstContactHours ?? 24}
								onChange={(e) => set("slaFirstContactHours", Number(e.target.value))}
							/>
							<TextField
								size="small"
								type="number"
								label="Primeira reunião (dias)"
								value={form.slaFirstMeetingDays ?? 7}
								onChange={(e) => set("slaFirstMeetingDays", Number(e.target.value))}
							/>
						</div>
					</Section>
					<Section
						title="Relatório semanal"
						hint="Toda segunda às 00h01, cada pessoa recebe por e-mail o resumo da carteira: contratos pendentes de assinatura, propostas sem resposta, tarefas atrasadas e negócios sem contato."
					>
						<FormControlLabel
							control={
								<Switch
									checked={form.weeklyReportEnabled}
									onChange={(e) => set("weeklyReportEnabled", e.target.checked)}
								/>
							}
							label="Enviar o relatório semanal"
						/>
						{isAdmin && (
							<Button variant="outlined" color="inherit" onClick={handleSend} loading={sending}>
								Enviar agora para todos
							</Button>
						)}
					</Section>
					<IntegrationsSections form={form} set={set} />
				</div>
			}
		/>
	);
}
