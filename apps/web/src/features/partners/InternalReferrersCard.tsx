import { InfoTip } from "@/components/ui/InfoTip";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import type { InternalReferrer } from "@/store/api/@types/lead.types";
import { useGetInternalReferrersQuery, useGetUsersQuery, useSaveInternalReferrerMutation } from "@/store/api/hooks";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Plus } from "lucide-react";
import { type FormEvent, useState } from "react";

/**
 * Indicação interna: pessoas da LocX (CEO, colaboradores) que indicam clientes sem acordo de parceria.
 * Cada uma tem um responsável padrão (ex.: indicações do Paulo → Douglas).
 */
export function InternalReferrersCard() {
	const notify = useNotify();
	const { isManager } = useAuth();
	const { data } = useGetInternalReferrersQuery();
	const { data: users } = useGetUsersQuery();
	const [save, { isLoading }] = useSaveInternalReferrerMutation();
	const [name, setName] = useState("");
	const referrers = data?.data ?? [];
	const activeUsers = (users?.data ?? []).filter((u) => u.active);

	const update = async (referrer: InternalReferrer, changes: { defaultOwnerId?: string | null; active?: boolean }) => {
		try {
			await save({ id: referrer.id, ...changes }).unwrap();
			notify.success("Indicação interna atualizada");
		} catch (error) {
			notify.apiError(error);
		}
	};

	const handleAdd = async (event: FormEvent) => {
		event.preventDefault();
		if (!name.trim()) return;
		try {
			await save({ name: name.trim() }).unwrap();
			setName("");
			notify.success("Pessoa adicionada");
		} catch (error) {
			notify.apiError(error);
		}
	};

	return (
		<Paper className="rounded-xl p-4 space-y-3" sx={{ border: 1, borderColor: "divider" }} data-cy="internal-referrers">
			<div className="flex items-center gap-1.5">
				<Typography variant="subtitle2" fontWeight={700}>
					Indicações internas
				</Typography>
				<InfoTip title="Pessoas da LocX que indicam clientes sem acordo de parceria. No lead, use “Indicado por (pessoa da LocX)”: o lead novo já entra com o responsável padrão." />
			</div>
			{referrers.length === 0 ? (
				<Typography variant="body2" color="text.secondary">
					Ninguém cadastrado ainda.
				</Typography>
			) : (
				<div className="overflow-x-auto">
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Pessoa</TableCell>
								<TableCell>Responsável padrão</TableCell>
								<TableCell align="right">Indicações</TableCell>
								<TableCell align="center">Ativa</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{referrers.map((referrer) => (
								<TableRow key={referrer.id} data-cy={`internal-referrer-${referrer.id}`}>
									<TableCell>
										<Typography variant="body2" fontWeight={600}>
											{referrer.name}
										</Typography>
									</TableCell>
									<TableCell sx={{ minWidth: 200 }}>
										{isManager ? (
											<TextField
												select
												size="small"
												fullWidth
												value={referrer.defaultOwnerId ?? ""}
												onChange={(e) => update(referrer, { defaultOwnerId: e.target.value || null })}
												disabled={isLoading}
											>
												<MenuItem value="">Quem cadastrar o lead</MenuItem>
												{activeUsers.map((u) => (
													<MenuItem key={u.id} value={u.id}>
														{u.name}
													</MenuItem>
												))}
											</TextField>
										) : (
											(referrer.defaultOwner?.name ?? "Quem cadastrar o lead")
										)}
									</TableCell>
									<TableCell align="right" className="tabular-nums">
										{referrer.referrals}
									</TableCell>
									<TableCell align="center">
										<Switch
											size="small"
											checked={referrer.active}
											disabled={!isManager || isLoading}
											onChange={(e) => update(referrer, { active: e.target.checked })}
										/>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			{isManager && (
				<form onSubmit={handleAdd} className="flex items-center gap-2">
					<TextField
						size="small"
						placeholder="Nome (ex.: Fabrício)"
						value={name}
						onChange={(e) => setName(e.target.value)}
						disabled={isLoading}
						slotProps={{ htmlInput: { maxLength: 80, "data-cy": "internal-referrer-name" } }}
					/>
					<Button type="submit" size="small" startIcon={<Plus size={16} strokeWidth={1.5} />} disabled={!name.trim()}>
						Adicionar
					</Button>
				</form>
			)}
		</Paper>
	);
}
