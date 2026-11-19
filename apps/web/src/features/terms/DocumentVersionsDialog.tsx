import { RHFDateField, RHFTextField } from "@/components/form/fields";
import { GridForm } from "@/components/layout/Form";
import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAskDialog } from "@/hooks/useAskDialog";
import { useNotify } from "@/hooks/useNotify";
import type { TermsDocument, TermsDocumentVersion } from "@/store/api/@types/terms.types";
import { useDeleteTermsVersionMutation, usePublishTermsVersionMutation } from "@/store/api/hooks";
import { formatShortDate } from "@/utils/formatters";
import { zodResolver } from "@hookform/resolvers/zod";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { ExternalLink, Trash2 } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod/v3";

const schema = z.object({
	version: z.string().trim().min(1, "Versão é obrigatória").max(20),
	url: z
		.string()
		.trim()
		.url("Link inválido")
		.refine((u) => u.startsWith("https://"), "Use um link https://"),
	effectiveAt: z.string({ required_error: "Informe o início da vigência" }).min(1, "Informe o início da vigência"),
	notes: z.string().trim().max(500).nullish(),
});
type Form = z.infer<typeof schema>;

/** Sugere a próxima versão: 1.0 → 1.1, 2 → 3. */
function nextVersion(version: string | undefined) {
	if (!version) return "1.0";
	const match = version.match(/^(.*?)(\d+)$/);
	return match ? `${match[1]}${Number(match[2]) + 1}` : "";
}

function VersionRow({
	version,
	status,
	canDelete,
	onDelete,
}: {
	version: TermsDocumentVersion;
	status: "current" | "upcoming" | "previous";
	canDelete: boolean;
	onDelete: () => void;
}) {
	return (
		<li className="flex items-start gap-3 py-2">
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-2 flex-wrap">
					<Typography variant="body2" fontWeight={700}>
						Versão {version.version}
					</Typography>
					{status === "current" && <Chip size="small" color="success" variant="outlined" label="Vigente" />}
					{status === "upcoming" && <Chip size="small" color="info" variant="outlined" label="Agendada" />}
				</div>
				<Typography variant="caption" color="text.secondary" component="div">
					{status === "upcoming" ? "Vigora a partir de" : "Vigente desde"} {formatShortDate(version.effectiveAt)}
					{version.createdBy ? ` · publicada por ${version.createdBy.name}` : ""}
				</Typography>
				{version.notes && (
					<Typography variant="caption" component="div" className="pt-0.5">
						{version.notes}
					</Typography>
				)}
			</div>
			<Tooltip title="Abrir no site">
				<IconButton
					size="small"
					component="a"
					href={version.url}
					target="_blank"
					rel="noreferrer"
					aria-label={`Abrir versão ${version.version}`}
				>
					<ExternalLink size={15} strokeWidth={1.5} />
				</IconButton>
			</Tooltip>
			{canDelete && (
				<Tooltip title="Excluir versão">
					<IconButton size="small" onClick={onDelete} aria-label={`Excluir versão ${version.version}`}>
						<Trash2 size={15} strokeWidth={1.5} />
					</IconButton>
				</Tooltip>
			)}
		</li>
	);
}

/** Histórico de versões do documento e, para a gestão, publicação de nova versão. */
export function DocumentVersionsDialog({
	document,
	canEdit,
	onClose,
}: { document: TermsDocument | null; canEdit: boolean; onClose: () => void }) {
	const notify = useNotify();
	const { askBeforeDelete } = useAskDialog();
	const [publish, { isLoading }] = usePublishTermsVersionMutation();
	const [deleteVersion] = useDeleteTermsVersionMutation();
	const {
		control,
		handleSubmit,
		reset,
		formState: { errors },
	} = useForm<Form>({ resolver: zodResolver(schema) });

	const latest = document ? (document.upcoming.at(-1) ?? document.current ?? document.previous[0]) : undefined;
	useEffect(() => {
		if (document)
			reset({
				version: nextVersion(latest?.version),
				url: latest?.url ?? "",
				effectiveAt: new Date(new Date().setHours(0, 0, 0, 0)).toISOString(),
				notes: null,
			});
	}, [document, latest, reset]);

	const handlePublish = async (values: Form) => {
		if (!document) return;
		try {
			await publish({ key: document.key, ...values, notes: values.notes || null }).unwrap();
			notify.success(`Versão ${values.version} publicada`);
			onClose();
		} catch (error) {
			notify.apiError(error);
		}
	};

	const total = document ? document.upcoming.length + (document.current ? 1 : 0) + document.previous.length : 0;
	const handleDelete = (version: TermsDocumentVersion) =>
		askBeforeDelete({
			title: `Excluir a versão ${version.version}?`,
			subtitle: "Use só para corrigir uma publicação feita por engano.",
			onRemove: async () => {
				try {
					await deleteVersion({ key: version.documentKey, id: version.id }).unwrap();
					notify.success("Versão excluída");
				} catch (error) {
					notify.apiError(error);
				}
			},
		});

	const rows = document
		? [
				...[...document.upcoming].reverse().map((v) => ({ v, status: "upcoming" as const })),
				...(document.current ? [{ v: document.current, status: "current" as const }] : []),
				...document.previous.map((v) => ({ v, status: "previous" as const })),
			]
		: [];

	return (
		<Dialog open={!!document} onClose={isLoading ? undefined : onClose} maxWidth="sm" data-cy="terms-versions-dialog">
			<DialogTitle onClose={onClose} subtitle="A versão vigente é a mais recente com vigência até hoje.">
				{document?.title}
			</DialogTitle>
			<DialogContent>
				{canEdit && (
					<>
						<Typography variant="subtitle2" className="font-bold pb-3">
							Publicar nova versão
						</Typography>
						<form id="terms-version-form" onSubmit={handleSubmit(handlePublish)} noValidate>
							<GridForm>
								<RHFTextField
									className="col-span-12 md:col-span-4"
									control={control}
									name="version"
									label="Versão*"
									disabled={isLoading}
									error={!!errors.version}
									helperText={errors.version?.message ?? "Ex.: 1.1"}
								/>
								<RHFDateField
									className="col-span-12 md:col-span-8"
									control={control}
									name="effectiveAt"
									label="Vigente a partir de*"
									disabled={isLoading}
									error={!!errors.effectiveAt}
									helperText={errors.effectiveAt?.message ?? "Data futura deixa a versão agendada"}
								/>
								<RHFTextField
									className="col-span-12"
									control={control}
									name="url"
									label="Link no site*"
									disabled={isLoading}
									error={!!errors.url}
									helperText={errors.url?.message ?? " "}
								/>
								<RHFTextField
									className="col-span-12"
									control={control}
									name="notes"
									label="O que mudou"
									disabled={isLoading}
								/>
							</GridForm>
						</form>
						<Divider className="pt-4" />
					</>
				)}
				<Typography variant="subtitle2" className={`font-bold ${canEdit ? "pt-4" : ""}`}>
					Histórico
				</Typography>
				<ul className="divide-y" style={{ listStyle: "none" }}>
					{rows.map(({ v, status }) => (
						<VersionRow
							key={v.id}
							version={v}
							status={status}
							canDelete={canEdit && total > 1}
							onDelete={() => handleDelete(v)}
						/>
					))}
				</ul>
				{rows.length === 0 && (
					<Typography variant="body2" color="text.secondary">
						Nenhuma versão publicada.
					</Typography>
				)}
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
					{canEdit ? "Cancelar" : "Fechar"}
				</Button>
				{canEdit && (
					<Button type="submit" form="terms-version-form" loading={isLoading}>
						Publicar versão
					</Button>
				)}
			</DialogActions>
		</Dialog>
	);
}
