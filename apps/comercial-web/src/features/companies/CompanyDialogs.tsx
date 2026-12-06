import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { SimpleSelect } from "@/features/deals/components";
import { useNotify } from "@/hooks/useNotify";
import {
	useCreateCompanyMutation,
	useCreateContactMutation,
	useGetUsersQuery,
	useUpdateCompanyMutation,
	useUpdateContactMutation,
} from "@/store/api/endpoints";
import type { Company, Contact } from "@/store/api/types";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField from "@mui/material/TextField";
import { useState } from "react";

type CompanyForm = {
	name: string;
	legalName: string;
	cnpj: string;
	segment: string;
	contractsQty: string;
	isFranchisee: boolean;
	city: string;
	state: string;
	website: string;
	notes: string;
	ownerId: string | null;
};

export function CompanyDialog({
	company,
	onClose,
	onCreated,
}: { company?: Company | null; onClose: () => void; onCreated?: (id: number) => void }) {
	const notify = useNotify();
	const { data: users } = useGetUsersQuery();
	const [create, { isLoading: creating }] = useCreateCompanyMutation();
	const [update, { isLoading: updating }] = useUpdateCompanyMutation();
	const [form, setForm] = useState<CompanyForm>({
		name: company?.name ?? "",
		legalName: company?.legalName ?? "",
		cnpj: company?.cnpj ?? "",
		segment: company?.segment ?? "",
		contractsQty: company?.contractsQty?.toString() ?? "",
		isFranchisee: company?.isFranchisee ?? false,
		city: company?.city ?? "",
		state: company?.state ?? "",
		website: company?.website ?? "",
		notes: company?.notes ?? "",
		ownerId: company?.ownerId ?? null,
	});
	const field = (key: keyof CompanyForm, label: string, props: object = {}) => (
		<TextField
			size="small"
			fullWidth
			label={label}
			value={form[key] as string}
			onChange={(e) => setForm({ ...form, [key]: e.target.value })}
			{...props}
		/>
	);
	const handleSave = async () => {
		const body = {
			...form,
			contractsQty: form.contractsQty === "" ? null : Number(form.contractsQty),
			state: form.state.toUpperCase() || null,
		};
		try {
			if (company) {
				await update({ id: company.id, ...body }).unwrap();
				notify.success("Empresa atualizada");
			} else {
				const result = await create(body).unwrap();
				notify.success("Empresa cadastrada");
				onCreated?.(result.data.id);
			}
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>{company ? "Editar empresa" : "Nova empresa"}</DialogTitle>
			<DialogContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{field("name", "Nome (fantasia)", { autoFocus: true })}
				{field("legalName", "Razão social")}
				{field("cnpj", "CNPJ")}
				{field("segment", "Segmento")}
				{field("contractsQty", "Qtde. de contratos", { type: "number" })}
				<SimpleSelect
					label="Carteira (responsável)"
					value={form.ownerId}
					onChange={(v) => setForm({ ...form, ownerId: v })}
					emptyLabel="Sem responsável"
					options={(users?.data ?? []).map((u) => ({ value: u.id, label: u.name }))}
				/>
				{field("city", "Cidade")}
				{field("state", "UF", { slotProps: { htmlInput: { maxLength: 2 } } })}
				{field("website", "Site")}
				<FormControlLabel
					control={
						<Checkbox
							checked={form.isFranchisee}
							onChange={(e) => setForm({ ...form, isFranchisee: e.target.checked })}
						/>
					}
					label="Franqueado"
				/>
				<div className="sm:col-span-2">{field("notes", "Observações", { multiline: true, minRows: 2 })}</div>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={handleSave} loading={creating || updating} disabled={!form.name.trim()}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

export function ContactDialog({
	companyId,
	contact,
	onClose,
}: { companyId: number; contact?: Contact | null; onClose: () => void }) {
	const notify = useNotify();
	const [create, { isLoading: creating }] = useCreateContactMutation();
	const [update, { isLoading: updating }] = useUpdateContactMutation();
	const [form, setForm] = useState({
		name: contact?.name ?? "",
		jobTitle: contact?.jobTitle ?? "",
		phone: contact?.phone ?? "",
		phone2: contact?.phone2 ?? "",
		phone3: contact?.phone3 ?? "",
		dataOrigin: contact?.dataOrigin ?? "",
		email: contact?.email ?? "",
		birthday: contact?.birthday?.slice(0, 10) ?? "",
		isPrimary: contact?.isPrimary ?? false,
	});
	const handleSave = async () => {
		const body = {
			...form,
			jobTitle: form.jobTitle || null,
			phone: form.phone || null,
			phone2: form.phone2 || null,
			phone3: form.phone3 || null,
			dataOrigin: form.dataOrigin || null,
			email: form.email || null,
			birthday: form.birthday || null,
		};
		try {
			if (contact) await update({ id: contact.id, ...body }).unwrap();
			else await create({ companyId, ...body }).unwrap();
			notify.success("Contato salvo");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};
	return (
		<Dialog open onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose} subtitle="Nome, telefone e aniversário são exigidos para sair do pré-atendimento.">
				{contact ? "Editar contato" : "Novo contato"}
			</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField
					size="small"
					fullWidth
					autoFocus
					label="Nome"
					value={form.name}
					onChange={(e) => setForm({ ...form, name: e.target.value })}
				/>
				<TextField
					size="small"
					fullWidth
					label="Cargo"
					value={form.jobTitle}
					onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
				/>
				<TextField
					size="small"
					fullWidth
					label="Telefone"
					value={form.phone}
					onChange={(e) => setForm({ ...form, phone: e.target.value })}
				/>
				<div className="grid grid-cols-2 gap-2">
					<TextField
						size="small"
						label="Telefone 2"
						value={form.phone2}
						onChange={(e) => setForm({ ...form, phone2: e.target.value })}
					/>
					<TextField
						size="small"
						label="Telefone 3"
						value={form.phone3}
						onChange={(e) => setForm({ ...form, phone3: e.target.value })}
					/>
				</div>
				<TextField
					size="small"
					fullWidth
					label="E-mail"
					value={form.email}
					onChange={(e) => setForm({ ...form, email: e.target.value })}
				/>
				<TextField
					size="small"
					fullWidth
					type="date"
					label="Aniversário"
					value={form.birthday}
					onChange={(e) => setForm({ ...form, birthday: e.target.value })}
					slotProps={{ inputLabel: { shrink: true } }}
				/>
				<TextField
					size="small"
					fullWidth
					label="Origem do dado"
					placeholder="Site, Receita, Datastone, feira, indicação..."
					helperText="Exigência da LGPD: de onde veio este contato."
					value={form.dataOrigin}
					onChange={(e) => setForm({ ...form, dataOrigin: e.target.value })}
				/>
				<FormControlLabel
					control={
						<Checkbox checked={form.isPrimary} onChange={(e) => setForm({ ...form, isPrimary: e.target.checked })} />
					}
					label="Contato principal da empresa"
				/>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button onClick={handleSave} loading={creating || updating} disabled={!form.name.trim()}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
