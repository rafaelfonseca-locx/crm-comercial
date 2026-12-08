import { useNotify } from "@/hooks/useNotify";
import { useIsDarkMode } from "@/hooks/useStageColor";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import { Download, FileImage, FileSpreadsheet, FileText, Printer } from "lucide-react";
import type { RefObject } from "react";
import { useState } from "react";
import { type ExportTable, chartSvgs, downloadCsv, downloadPng, downloadXlsx, printPdf } from "./export";

/**
 * Botão "Exportar" dos painéis: planilha (Excel ou CSV), imagem do gráfico e PDF.
 * `getTable` monta a tabela só na hora de exportar; `extra` acrescenta opções (por exemplo, exportar os registros).
 */
export function ExportMenu({
	getTable,
	chartRef,
	subtitle,
	extra,
}: {
	getTable: () => ExportTable;
	chartRef?: RefObject<HTMLElement | null>;
	subtitle?: string;
	extra?: { label: string; onClick: () => void | Promise<void> }[];
}) {
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const notify = useNotify();
	const dark = useIsDarkMode();
	const run = (action: () => void | Promise<void>) => async () => {
		setAnchor(null);
		try {
			await action();
		} catch (err) {
			notify.apiError(err, err instanceof Error ? err.message : "Não foi possível exportar");
		}
	};
	const hasChart = !!chartRef && chartSvgs(chartRef.current ?? null).length > 0;
	return (
		<>
			<Tooltip title="Exportar">
				<IconButton size="small" aria-label="Exportar" onClick={(e) => setAnchor(e.currentTarget)}>
					<Download size={16} />
				</IconButton>
			</Tooltip>
			<Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
				<MenuItem onClick={run(() => downloadXlsx(getTable()))}>
					<ListItemIcon>
						<FileSpreadsheet size={16} />
					</ListItemIcon>
					<ListItemText primary="Planilha Excel (.xlsx)" />
				</MenuItem>
				<MenuItem onClick={run(() => downloadCsv(getTable()))}>
					<ListItemIcon>
						<FileText size={16} />
					</ListItemIcon>
					<ListItemText primary="CSV" />
				</MenuItem>
				{chartRef && (
					<MenuItem
						disabled={!hasChart}
						onClick={run(() => downloadPng(chartRef.current ?? null, getTable().title, dark))}
					>
						<ListItemIcon>
							<FileImage size={16} />
						</ListItemIcon>
						<ListItemText primary="Imagem do gráfico (.png)" secondary={hasChart ? undefined : "Só para gráficos"} />
					</MenuItem>
				)}
				<MenuItem onClick={run(() => printPdf(chartRef?.current ?? null, getTable(), subtitle))}>
					<ListItemIcon>
						<Printer size={16} />
					</ListItemIcon>
					<ListItemText primary="PDF ou impressão" />
				</MenuItem>
				{extra?.map((item) => (
					<MenuItem key={item.label} onClick={run(item.onClick)}>
						<ListItemIcon>
							<FileSpreadsheet size={16} />
						</ListItemIcon>
						<ListItemText primary={item.label} />
					</MenuItem>
				))}
			</Menu>
		</>
	);
}
