import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { GoogleExtras } from "@/features/google/GoogleExtras";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { TAGS, apiService, getApiErrorMessage } from "@/store/api/apiService";
import {
	useDisconnectGoogleMutation,
	useGetGoogleConnectUrlMutation,
	useGetGoogleStatusQuery,
	useUpdateMeMutation,
} from "@/store/api/endpoints";
import { logout } from "@/store/authSlice";
import { useAppDispatch } from "@/store/hooks";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";

function PasswordFields({ onDone, firstAccess }: { onDone?: () => void; firstAccess?: boolean }) {
	const notify = useNotify();
	const dispatch = useAppDispatch();
	const [updateMe, { isLoading }] = useUpdateMeMutation();
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);

	const handleSave = async () => {
		if (next.length < 8) return setError("A nova senha deve ter pelo menos 8 caracteres");
		if (next !== confirm) return setError("As senhas não conferem");
		try {
			await updateMe({ currentPassword: current, newPassword: next }).unwrap();
			// Antes da troca a API recusa as demais rotas: recarrega o que falhou
			dispatch(apiService.util.invalidateTags([...TAGS]));
			notify.success("Senha alterada com sucesso");
			setCurrent("");
			setNext("");
			setConfirm("");
			setError(null);
			onDone?.();
		} catch (err) {
			setError(getApiErrorMessage(err));
		}
	};

	return (
		<form
			className="space-y-3"
			onSubmit={(e) => {
				e.preventDefault();
				handleSave();
			}}
		>
			{error && <Alert severity="error">{error}</Alert>}
			<TextField
				label={firstAccess ? "Senha atual (a que você recebeu)" : "Senha atual"}
				type="password"
				size="small"
				fullWidth
				value={current}
				onChange={(e) => setCurrent(e.target.value)}
				autoComplete="current-password"
			/>
			<TextField
				label="Nova senha"
				type="password"
				size="small"
				fullWidth
				value={next}
				onChange={(e) => setNext(e.target.value)}
				helperText="Mínimo de 8 caracteres"
				autoComplete="new-password"
			/>
			<TextField
				label="Confirme a nova senha"
				type="password"
				size="small"
				fullWidth
				value={confirm}
				onChange={(e) => setConfirm(e.target.value)}
				autoComplete="new-password"
			/>
			<Button type="submit" loading={isLoading} disabled={!current || !next}>
				Salvar senha
			</Button>
		</form>
	);
}

/** Primeiro acesso: obriga a trocar a senha temporária. */
export function ChangePasswordDialog({ open }: { open: boolean }) {
	const dispatch = useAppDispatch();
	return (
		<Dialog open={open} maxWidth="xs">
			<DialogTitle subtitle="É o seu primeiro acesso. Crie uma senha só sua para continuar.">
				Crie sua senha
			</DialogTitle>
			<DialogContent>
				<PasswordFields firstAccess />
			</DialogContent>
			<DialogActions>
				<Button variant="text" color="inherit" onClick={() => dispatch(logout())}>
					Sair
				</Button>
			</DialogActions>
		</Dialog>
	);
}

export function PreferencesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
	const { user } = useAuth();
	const notify = useNotify();
	const [updateMe] = useUpdateMeMutation();
	const { data: google } = useGetGoogleStatusQuery(undefined, { skip: !open });
	const [connect, { isLoading: connecting }] = useGetGoogleConnectUrlMutation();
	const [disconnect, { isLoading: disconnecting }] = useDisconnectGoogleMutation();
	const status = google?.data;

	const handleConnect = async () => {
		try {
			const result = await connect({}).unwrap();
			window.location.href = result.data.url;
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Dialog open={open} onClose={onClose} maxWidth="sm">
			<DialogTitle onClose={onClose}>Preferências</DialogTitle>
			<DialogContent className="space-y-6">
				<section className="space-y-2">
					<Typography variant="subtitle2" className="font-bold">
						Google Agenda e Meet
					</Typography>
					{!status?.configured ? (
						<Alert severity="info">
							O Google ainda não foi configurado no servidor. As reuniões ficam só no CRM até lá.
						</Alert>
					) : status.connected ? (
						<div className="flex items-center justify-between gap-3">
							<Typography variant="body2">
								Conectado como <b>{status.email}</b>. Reuniões marcadas no CRM vão para a sua agenda com link do Meet.
							</Typography>
							<Button variant="outlined" color="inherit" onClick={() => disconnect()} loading={disconnecting}>
								Desconectar
							</Button>
						</div>
					) : (
						<div className="flex items-center justify-between gap-3">
							<Typography variant="body2" color="text.secondary">
								Conecte para criar o convite no Google Agenda, gerar o link do Meet e buscar a transcrição.
							</Typography>
							<Button onClick={handleConnect} loading={connecting}>
								Conectar Google
							</Button>
						</div>
					)}
				</section>
				<GoogleExtras status={status} />
				<section className="space-y-1">
					<Typography variant="subtitle2" className="font-bold">
						E-mails
					</Typography>
					<FormControlLabel
						control={
							<Switch
								checked={!!user?.emailOnAssigned}
								onChange={(e) => updateMe({ emailOnAssigned: e.target.checked })}
							/>
						}
						label="Receber e-mail quando um negócio ou tarefa for atribuído a mim"
					/>
				</section>
				<section className="space-y-2">
					<Typography variant="subtitle2" className="font-bold">
						Trocar senha
					</Typography>
					<PasswordFields />
				</section>
			</DialogContent>
		</Dialog>
	);
}
