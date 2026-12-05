import { useAskDialog } from "@/hooks/useAskDialog";
import { useNotify } from "@/hooks/useNotify";
import { downloadFile, useDeleteDocumentMutation } from "@/store/api/contractsApi";
import type { DocumentFile, DocumentKind } from "@/store/api/types";
import { useAppSelector } from "@/store/hooks";
import { formatShortDate } from "@/utils/formatters";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { Download, FileText, FileUp, Trash2 } from "lucide-react";
import { useRef } from "react";
import { DOCUMENT_KIND_LABELS } from "./constants";

const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg";

/** Lista de arquivos com baixar, excluir e um botão para anexar um tipo de documento. */
export function DocumentList({
	documents,
	uploadKinds,
	onUpload,
	uploading,
}: {
	documents: DocumentFile[];
	uploadKinds: DocumentKind[];
	onUpload: (file: File, kind: DocumentKind) => Promise<unknown>;
	uploading?: boolean;
}) {
	const notify = useNotify();
	const token = useAppSelector((s) => s.auth.token);
	const { askBeforeDelete } = useAskDialog();
	const [remove] = useDeleteDocumentMutation();
	const inputRef = useRef<HTMLInputElement>(null);
	const kindRef = useRef<DocumentKind>(uploadKinds[0]);

	const pick = (kind: DocumentKind) => {
		kindRef.current = kind;
		inputRef.current?.click();
	};
	const handleFile = async (file: File | undefined) => {
		if (!file) return;
		if (file.size > 10 * 1024 * 1024) return notify.apiError(null, "O arquivo passa de 10 MB");
		try {
			await onUpload(file, kindRef.current);
			notify.success(`${DOCUMENT_KIND_LABELS[kindRef.current]} anexado`);
		} catch (err) {
			notify.apiError(err);
		} finally {
			if (inputRef.current) inputRef.current.value = "";
		}
	};

	return (
		<div className="space-y-2">
			<input ref={inputRef} type="file" hidden accept={ACCEPT} onChange={(e) => handleFile(e.target.files?.[0])} />
			{documents.length === 0 && (
				<Typography variant="body2" color="text.secondary">
					Nenhum arquivo anexado.
				</Typography>
			)}
			{documents.map((doc) => (
				<div key={doc.id} className="flex items-center gap-2 text-sm">
					<FileText size={16} className="shrink-0 opacity-70" />
					<div className="min-w-0 flex-1">
						<div className="truncate">{doc.fileName}</div>
						<Typography variant="caption" color="text.secondary">
							{DOCUMENT_KIND_LABELS[doc.kind]} · {formatShortDate(doc.createdAt)} · {Math.ceil(doc.size / 1024)} KB
						</Typography>
					</div>
					<IconButton
						size="small"
						aria-label="Baixar"
						onClick={() =>
							downloadFile(`/documents/${doc.id}/file`, doc.fileName, token).catch((e) => notify.apiError(e))
						}
					>
						<Download size={16} />
					</IconButton>
					<IconButton
						size="small"
						aria-label="Excluir"
						onClick={() =>
							askBeforeDelete({
								title: "Excluir arquivo?",
								subtitle: doc.fileName,
								onRemove: async () => {
									await remove(doc.id).unwrap();
								},
							})
						}
					>
						<Trash2 size={16} />
					</IconButton>
				</div>
			))}
			<div className="flex flex-wrap gap-2">
				{uploadKinds.map((kind) => (
					<Button
						key={kind}
						size="small"
						variant="outlined"
						color="inherit"
						startIcon={<FileUp size={14} />}
						onClick={() => pick(kind)}
						loading={uploading && kindRef.current === kind}
					>
						{DOCUMENT_KIND_LABELS[kind]}
					</Button>
				))}
			</div>
		</div>
	);
}
