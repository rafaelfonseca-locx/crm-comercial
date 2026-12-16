import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import {
	useCreateCompanyMutation,
	useCreateDealMutation,
	useGetCompaniesQuery,
	useGetCompanyQuery,
	useGetServicesQuery,
	useGetUsersQuery,
	useSetDealStatusMutation,
} from "@/store/api/endpoints";
import type { DeclineReason } from "@/store/api/types";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Button from "@mui/material/Button";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { type ReactNode, createContext, useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { SimpleSelect, fromMonthInput } from "./components";
import { CUSTOMER_TYPE_LABELS, DECLINE_LABELS, STAGE_META, TEMPERATURE_META } from "./constants";

type DealDialogsContextValue = {
	openCreateDeal: (options?: { companyId?: number }) => void;
	openDecline: (dealId: number) => void;
	openStandBy: (dealId: number) => void;
};

const DealDialogsContext = createContext<DealDialogsContextValue | null>(null);

const NEW_COMPANY = -1;

function NewDealDialog({
	open,
	initialCompanyId,
	onClose,
}: { open: boolean; initialCompanyId?: number; onClose: () => void }) {
	const { user } = useAuth();
	const notify = useNotify();
	const navigate = useNavigate();
	const [search, setSearch] = useState("");
	const [companyId, setCompanyId] = useState<number | null>(initialCompanyId ?? null);
	const [newCompany, setNewCompany] = useState({
		name: "",
		cnpj: "",
		segment: "",
		contactName: "",
		phone: "",
		email: "",
	});
	const [contactId, setContactId] = useState<string | null>(null);
	const [serviceId, setServiceId] = useState<string | null>(null);
	const [ownerId, setOwnerId] = useState<string | null>(user?.id ?? null);
	const [stage, setStage] = useState<string>("NEW_LEAD");
	const [temperature, setTemperature] = useState<string | null>(null);
	const [customerType, setCustomerType] = useState<string>("NEW");
	const [expectedMonth, setExpectedMonth] = useState("");
	const [error, setError] = useState<string | null>(null);

	const { data: companies } = useGetCompaniesQuery({ search }, { skip: !open });
	const { data: company } = useGetCompanyQuery(companyId ?? 0, { skip: !open || !companyId || companyId < 0 });
	const { data: services } = useGetServicesQuery(undefined, { skip: !open });
	const { data: users } = useGetUsersQuery(undefined, { skip: !open });
	const [createCompany, { isLoading: creatingCompany }] = useCreateCompanyMutation();
	const [createDeal, { isLoading }] = useCreateDealMutation();

	const companyOptions = useMemo(
		() => [
			...(companies?.data ?? []).map((c) => ({ id: c.id, label: c.name, cnpj: c.cnpj })),
			{ id: NEW_COMPANY, label: "+ Cadastrar nova empresa", cnpj: null },
		],
		[companies],
	);
	const selectedCompany =
		companyOptions.find((c) => c.id === companyId) ??
		(company?.data ? { id: company.data.id, label: company.data.name, cnpj: company.data.cnpj } : null);

	const lines = services?.data.lines ?? [];
	const byLine = lines
		.map((line) => ({ line, items: (services?.data.services ?? []).filter((s) => s.line === line) }))
		.filter((g) => g.items.length);

	const handleSave = async () => {
		setError(null);
		if (!companyId) return setError("Escolha a empresa");
		if (!serviceId) return setError("Escolha o serviço");
		try {
			let finalCompanyId = companyId;
			let finalContactId = contactId ? Number(contactId) : null;
			if (companyId === NEW_COMPANY) {
				if (!newCompany.name.trim()) return setError("Informe o nome da empresa");
				const created = await createCompany({
					name: newCompany.name,
					cnpj: newCompany.cnpj || null,
					segment: newCompany.segment || null,
					contact: newCompany.contactName.trim()
						? { name: newCompany.contactName, phone: newCompany.phone || null, email: newCompany.email || null }
						: undefined,
				}).unwrap();
				finalCompanyId = created.data.id;
				finalContactId = created.data.contacts[0]?.id ?? null;
			}
			const deal = await createDeal({
				companyId: finalCompanyId,
				serviceId: Number(serviceId),
				contactId: finalContactId ?? company?.data.contacts.find((c) => c.isPrimary)?.id ?? null,
				ownerId,
				stage: stage as "NEW_LEAD",
				temperature,
				customerType,
				expectedMonth: fromMonthInput(expectedMonth),
			}).unwrap();
			notify.success("Negócio criado");
			onClose();
			navigate(`/negocios/${deal.data.id}`);
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Dialog open={open} onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose} subtitle="Um negócio é uma empresa + um serviço. A mesma empresa pode ter vários.">
				Novo negócio
			</DialogTitle>
			<DialogContent className="space-y-4">
				{error && <Alert severity="error">{error}</Alert>}
				<Autocomplete
					options={companyOptions}
					value={selectedCompany}
					onChange={(_e, option) => {
						setCompanyId(option?.id ?? null);
						setContactId(null);
					}}
					onInputChange={(_e, value, reason) => reason === "input" && setSearch(value)}
					filterOptions={(x) => x}
					isOptionEqualToValue={(a, b) => a.id === b.id}
					renderInput={(params) => <TextField {...params} label="Empresa" size="small" autoFocus />}
					renderOption={(props, option) => (
						<li {...props} key={option.id}>
							<div>
								<div className={option.id === NEW_COMPANY ? "font-semibold" : ""}>{option.label}</div>
								{option.cnpj && <div className="text-xs opacity-60">CNPJ {option.cnpj}</div>}
							</div>
						</li>
					)}
				/>
				{companyId === NEW_COMPANY && (
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg border">
						<TextField
							size="small"
							label="Nome da empresa"
							value={newCompany.name}
							onChange={(e) => setNewCompany({ ...newCompany, name: e.target.value })}
						/>
						<TextField
							size="small"
							label="CNPJ (opcional agora)"
							value={newCompany.cnpj}
							onChange={(e) => setNewCompany({ ...newCompany, cnpj: e.target.value })}
						/>
						<TextField
							size="small"
							label="Segmento"
							value={newCompany.segment}
							onChange={(e) => setNewCompany({ ...newCompany, segment: e.target.value })}
						/>
						<TextField
							size="small"
							label="Nome do contato"
							value={newCompany.contactName}
							onChange={(e) => setNewCompany({ ...newCompany, contactName: e.target.value })}
						/>
						<TextField
							size="small"
							label="Telefone do contato"
							value={newCompany.phone}
							onChange={(e) => setNewCompany({ ...newCompany, phone: e.target.value })}
						/>
						<TextField
							size="small"
							label="E-mail do contato"
							value={newCompany.email}
							onChange={(e) => setNewCompany({ ...newCompany, email: e.target.value })}
						/>
					</div>
				)}
				{companyId && companyId > 0 && (
					<SimpleSelect
						label="Contato principal"
						value={contactId}
						onChange={setContactId}
						emptyLabel="Contato principal da empresa"
						options={(company?.data.contacts ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
					/>
				)}
				<TextField
					select
					size="small"
					fullWidth
					label="Serviço"
					value={serviceId ?? ""}
					onChange={(e) => setServiceId(e.target.value || null)}
				>
					{byLine.flatMap((group) => [
						<ListSubheader key={`h-${group.line}`}>{group.line}</ListSubheader>,
						...group.items.map((s) => (
							<MenuItem key={s.id} value={String(s.id)}>
								{s.name}
							</MenuItem>
						)),
					])}
				</TextField>
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
					<SimpleSelect
						label="Responsável"
						value={ownerId}
						onChange={setOwnerId}
						emptyLabel="Sem responsável"
						options={(users?.data ?? []).map((u) => ({ value: u.id, label: u.name }))}
					/>
					<SimpleSelect
						label="Etapa inicial"
						value={stage}
						onChange={(v) => setStage(v ?? "NEW_LEAD")}
						options={(["NEW_LEAD", "PRE_SERVICE"] as const).map((s) => ({ value: s, label: STAGE_META[s].label }))}
					/>
					<SimpleSelect
						label="Temperatura"
						value={temperature}
						onChange={setTemperature}
						emptyLabel="Sem temperatura"
						options={Object.entries(TEMPERATURE_META).map(([value, m]) => ({ value, label: m.label }))}
					/>
					<SimpleSelect
						label="Tipo de cliente"
						value={customerType}
						onChange={(v) => setCustomerType(v ?? "NEW")}
						options={Object.entries(CUSTOMER_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
					/>
					<TextField
						size="small"
						type="month"
						label="Mês previsto"
						value={expectedMonth}
						onChange={(e) => setExpectedMonth(e.target.value)}
						slotProps={{ inputLabel: { shrink: true } }}
					/>
				</div>
				<Typography variant="caption" color="text.secondary" component="p">
					Os valores sugeridos do serviço entram no negócio e podem ser ajustados no card.
				</Typography>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={handleSave} loading={isLoading || creatingCompany}>
					Criar negócio
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function DeclineDialog({ dealId, onClose }: { dealId: number | null; onClose: () => void }) {
	const notify = useNotify();
	const [reason, setReason] = useState<string | null>(null);
	const [note, setNote] = useState("");
	const [setStatus, { isLoading }] = useSetDealStatusMutation();
	const handleSave = async () => {
		if (!dealId || !reason) return;
		try {
			await setStatus({ id: dealId, status: "DECLINED", reason: reason as DeclineReason, note: note || null }).unwrap();
			notify.success("Negócio marcado como declinado");
			setReason(null);
			setNote("");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open={!!dealId} onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose}>Marcar como declinado</DialogTitle>
			<DialogContent className="space-y-3">
				<SimpleSelect
					label="Motivo"
					value={reason}
					onChange={setReason}
					options={Object.entries(DECLINE_LABELS).map(([value, label]) => ({ value, label }))}
				/>
				<TextField
					size="small"
					fullWidth
					multiline
					minRows={2}
					label={reason === "OTHER" ? "Descreva o motivo" : "Observação (opcional)"}
					value={note}
					onChange={(e) => setNote(e.target.value)}
				/>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button color="error" onClick={handleSave} loading={isLoading} disabled={!reason}>
					Declinar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

function StandByDialog({ dealId, onClose }: { dealId: number | null; onClose: () => void }) {
	const notify = useNotify();
	const [until, setUntil] = useState("");
	const [note, setNote] = useState("");
	const [setStatus, { isLoading }] = useSetDealStatusMutation();
	const handleSave = async () => {
		if (!dealId) return;
		try {
			await setStatus({ id: dealId, status: "STAND_BY", until: until || null, note: note || null }).unwrap();
			notify.success("Negócio em stand by");
			setUntil("");
			setNote("");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open={!!dealId} onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose} subtitle="O negócio sai do funil ativo e pode ser retomado depois.">
				Colocar em stand by
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					size="small"
					fullWidth
					type="date"
					label="Retomar em (opcional)"
					value={until}
					onChange={(e) => setUntil(e.target.value)}
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					size="small"
					fullWidth
					multiline
					minRows={2}
					label="Motivo (opcional)"
					value={note}
					onChange={(e) => setNote(e.target.value)}
				/>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button color="warning" onClick={handleSave} loading={isLoading}>
					Stand by
				</Button>
			</DialogActions>
		</Dialog>
	);
}

export function DealDialogsProvider({ children }: { children: ReactNode }) {
	const [createState, setCreateState] = useState<{ key: number; companyId?: number } | null>(null);
	const [declineId, setDeclineId] = useState<number | null>(null);
	const [standById, setStandById] = useState<number | null>(null);
	const value = useMemo(
		() => ({
			openCreateDeal: (options?: { companyId?: number }) => setCreateState({ key: Date.now(), ...options }),
			openDecline: setDeclineId,
			openStandBy: setStandById,
		}),
		[],
	);
	return (
		<DealDialogsContext.Provider value={value}>
			{children}
			{createState && (
				<NewDealDialog
					key={createState.key}
					open
					initialCompanyId={createState.companyId}
					onClose={() => setCreateState(null)}
				/>
			)}
			<DeclineDialog dealId={declineId} onClose={() => setDeclineId(null)} />
			<StandByDialog dealId={standById} onClose={() => setStandById(null)} />
		</DealDialogsContext.Provider>
	);
}

export function useDealDialogs() {
	const ctx = useContext(DealDialogsContext);
	if (!ctx) throw new Error("useDealDialogs precisa estar dentro de DealDialogsProvider");
	return ctx;
}
