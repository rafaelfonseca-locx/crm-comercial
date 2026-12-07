import { useNotify } from "@/hooks/useNotify";
import { useGetGoogleConnectUrlMutation, useSyncGmailMutation } from "@/store/api/endpoints";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";

type Status = { connected: boolean; configured: boolean; freeBusy?: boolean; gmail?: boolean } | undefined;

/**
 * Extras do Google nas Preferências: horários livres (pede reconectar quem conectou antes) e
 * e-mails com clientes no histórico (leitura do Gmail, pedida à parte).
 */
export function GoogleExtras({ status }: { status: Status }) {
	const notify = useNotify();
	const [getConnectUrl, { isLoading: connecting }] = useGetGoogleConnectUrlMutation();
	const [syncGmail, { isLoading: syncing }] = useSyncGmailMutation();
	if (!status?.configured || !status.connected) return null;

	const reconnect = async (gmail: boolean) => {
		try {
			const { data } = await getConnectUrl({ gmail }).unwrap();
			window.location.href = data.url;
		} catch (error) {
			notify.apiError(error);
		}
	};
	const sync = async () => {
		try {
			const { data } = await syncGmail().unwrap();
			notify.success(data.saved ? `${data.saved} e-mail(s) novo(s) no histórico` : "Nenhum e-mail novo com clientes");
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<div className="space-y-2">
			{!status.freeBusy && (
				<Alert
					severity="info"
					action={
						<Button size="small" color="inherit" onClick={() => reconnect(!!status.gmail)} loading={connecting}>
							Conectar de novo
						</Button>
					}
				>
					Conecte de novo para ver seus horários livres ao marcar reunião.
				</Alert>
			)}
			<div className="flex items-center justify-between gap-3 flex-wrap">
				<div className="min-w-0 flex-1">
					<Typography variant="body2" fontWeight={600}>
						E-mails com clientes no histórico
					</Typography>
					<Typography variant="caption" color="text.secondary" component="div">
						{status.gmail
							? "Ligado. A cada 15 minutos o CRM lê o assunto e a prévia dos e-mails trocados com clientes cadastrados e grava no histórico. Outros e-mails são ignorados."
							: "O CRM lê só assunto e prévia dos e-mails trocados com clientes cadastrados e grava no histórico. O corpo inteiro e os anexos nunca são copiados."}
					</Typography>
				</div>
				{status.gmail ? (
					<Button size="small" variant="outlined" color="inherit" onClick={sync} loading={syncing}>
						Sincronizar agora
					</Button>
				) : (
					<Button size="small" variant="outlined" onClick={() => reconnect(true)} loading={connecting}>
						Ligar
					</Button>
				)}
			</div>
			{status.gmail && (
				<Typography variant="caption" color="text.secondary" component="div">
					Para desligar, desconecte o Google e conecte de novo.
				</Typography>
			)}
		</div>
	);
}
