import { useGetFreeBusyQuery } from "@/store/api/endpoints";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import { useMemo } from "react";

const time = (date: Date) => date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/**
 * Agenda do próprio usuário no dia escolhido (livre/ocupado do Google) e aviso se o horário bate com outro
 * compromisso. Só aparece com o Google conectado; não mostra o conteúdo dos eventos.
 */
export function FreeBusyHint({ dueAt, durationMin }: { dueAt: string | null | undefined; durationMin: number }) {
	const day = useMemo(() => {
		const date = dueAt ? new Date(dueAt) : null;
		if (!date || Number.isNaN(date.getTime())) return null;
		const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
		return { start: start.toISOString(), end: new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString() };
	}, [dueAt]);
	const { data } = useGetFreeBusyQuery(day ?? { start: "", end: "" }, { skip: !day });
	const info = data?.data;
	if (!day || !info?.connected) return null;
	if (info.needsReconnect)
		return (
			<Alert severity="info" className="col-span-12">
				Para ver seus horários livres aqui, conecte o Google de novo em Preferências.
			</Alert>
		);
	const start = new Date(dueAt ?? "");
	const end = new Date(start.getTime() + durationMin * 60 * 1000);
	const busy = info.busy.map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
	const clash = busy.find((b) => b.start < end && b.end > start);
	return (
		<div className="col-span-12">
			{clash ? (
				<Alert severity="warning">
					Você já tem compromisso das {time(clash.start)} às {time(clash.end)} nesse dia.
				</Alert>
			) : (
				<Typography variant="caption" color="text.secondary" component="div">
					{busy.length
						? `Sua agenda nesse dia: ocupado ${busy.map((b) => `${time(b.start)}–${time(b.end)}`).join(", ")}.`
						: "Sua agenda está livre nesse dia."}
				</Typography>
			)}
		</div>
	);
}
