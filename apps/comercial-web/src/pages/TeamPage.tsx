import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { SimpleSelect } from "@/features/deals/components";
import { ROLE_LABELS } from "@/features/deals/constants";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { useCreateUserMutation, useGetUsersQuery, useUpdateUserMutation } from "@/store/api/endpoints";
import type { Role, TeamUser } from "@/store/api/types";
import { formatCompactCurrency } from "@/utils/formatters";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Pencil, Plus, Users } from "lucide-react";
import { useState } from "react";

const COLORS = ["#0288D1", "#2E7D32", "#7B1FA2", "#C2185B", "#455A64", "#F57C00", "#00838F", "#5D4037"];

function UserDialog({ user, onClose }: { user: TeamUser | null; onClose: () => void }) {
	const notify = useNotify();
	const { isAdmin } = useAuth();
	const [create, { isLoading: creating }] = useCreateUserMutation();
	const [update, { isLoading: updating }] = useUpdateUserMutation();
	const [name, setName] = useState(user?.name ?? "");
	const [email, setEmail] = useState(user?.email ?? "");
	const [role, setRole] = useState<Role>(user?.role ?? "EXECUTIVE");
	const [color, setColor] = useState(user?.color ?? COLORS[0]);
	const [password, setPassword] = useState("");

	const handleSave = async () => {
		try {
			if (user) await update({ id: user.id, name, email, role, color, ...(password ? { password } : {}) }).unwrap();
			else await create({ name, email, role, color, password }).unwrap();
			notify.success(user ? "Pessoa atualizada" : "Pessoa cadastrada. Passe a senha temporária para ela");
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Dialog open onClose={onClose} maxWidth="xs">
			<DialogTitle onClose={onClose}>{user ? "Editar pessoa" : "Nova pessoa"}</DialogTitle>
			<DialogContent className="space-y-3">
				<TextField size="small" fullWidth label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
				<TextField size="small" fullWidth label="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
				<SimpleSelect
					label="Perfil"
					value={role}
					onChange={(v) => v && setRole(v as Role)}
					options={Object.entries(ROLE_LABELS)
						.filter(([value]) => isAdmin || value !== "ADMIN")
						.map(([value, label]) => ({ value, label }))}
					helperText="Diretoria e gestor veem os painéis de gestão e editam metas, catálogo e equipe"
				/>
				<div className="flex gap-2 flex-wrap">
					{COLORS.map((c) => (
						<button
							key={c}
							type="button"
							aria-label={`Cor ${c}`}
							onClick={() => setColor(c)}
							className="w-7 h-7 rounded-full"
							style={{ background: c, outline: color === c ? "3px solid #FFCC00" : "none" }}
						/>
					))}
				</div>
				<TextField
					size="small"
					fullWidth
					type="password"
					label={user ? "Nova senha temporária (opcional)" : "Senha temporária"}
					helperText="A pessoa troca no primeiro acesso. Mínimo de 8 caracteres"
					value={password}
					onChange={(e) => setPassword(e.target.value)}
					autoComplete="new-password"
				/>
				{!user && <Alert severity="info">As contas deste CRM são separadas das do CRM RE Patrimonial.</Alert>}
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose}>
					Cancelar
				</Button>
				<Button
					onClick={handleSave}
					loading={creating || updating}
					disabled={!name.trim() || !email.trim() || (!user && password.length < 8)}
				>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}

export function TeamPage() {
	const notify = useNotify();
	const { user: me, isManager } = useAuth();
	const { data, isLoading } = useGetUsersQuery({ includeInactive: true });
	const [update] = useUpdateUserMutation();
	const [editing, setEditing] = useState<{ user: TeamUser | null } | null>(null);
	const users = data?.data ?? [];

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle
						title="Equipe"
						icon={<Users size={18} />}
						subInfo={`${users.filter((u) => u.active).length} pessoa(s) ativa(s)`}
					/>
					{isManager && (
						<Button startIcon={<Plus size={16} />} onClick={() => setEditing({ user: null })}>
							Nova pessoa
						</Button>
					)}
				</PageHeader>
			}
			content={
				isLoading ? (
					<LoadingContent />
				) : (
					<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
						{users.map((u) => (
							<Paper
								key={u.id}
								variant="outlined"
								className="p-4 flex items-start gap-3"
								sx={{ opacity: u.active ? 1 : 0.55 }}
							>
								<UserAvatar user={u} size={40} tooltip={false} />
								<div className="min-w-0 flex-1">
									<div className="flex items-center gap-2 flex-wrap">
										<Typography variant="body2" className="font-semibold">
											{u.name}
										</Typography>
										<Chip size="small" variant="outlined" label={ROLE_LABELS[u.role]} />
									</div>
									<Typography variant="caption" color="text.secondary" component="div" className="truncate">
										{u.email}
									</Typography>
									<Typography variant="caption" component="div">
										{u.stats.openDeals} negócio(s) aberto(s) · {formatCompactCurrency(u.stats.openAmount)}
									</Typography>
								</div>
								{isManager && (
									<div className="flex flex-col items-center">
										<Tooltip title={u.active ? "Desativar" : "Ativar"}>
											<Switch
												size="small"
												checked={u.active}
												disabled={u.id === me?.id}
												onChange={async (e) => {
													try {
														await update({ id: u.id, active: e.target.checked }).unwrap();
													} catch (err) {
														notify.apiError(err);
													}
												}}
											/>
										</Tooltip>
										<IconButton size="small" aria-label="Editar" onClick={() => setEditing({ user: u })}>
											<Pencil size={14} />
										</IconButton>
									</div>
								)}
							</Paper>
						))}
						{editing && <UserDialog user={editing.user} onClose={() => setEditing(null)} />}
					</div>
				)
			}
		/>
	);
}
