import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import clsx from "clsx";
import type { ReactNode } from "react";

type PageSimpleProps = {
	header?: ReactNode;
	content?: ReactNode;
	className?: string;
	/** Sem largura máxima: quadros Kanban usam a tela toda (notebook, monitor grande, TV). */
	fluid?: boolean;
};

/** Página padrão: cabeçalho (título + ações) e conteúdo com scroll próprio. */
export function PageSimple({ header, content, className, fluid }: PageSimpleProps) {
	const box = fluid ? "w-full" : "container-box";
	return (
		<Box className={clsx("flex flex-col min-h-full", className)} sx={{ backgroundColor: "background.default" }}>
			{header && <div className={clsx(box, "px-4 lg:px-6 pt-5 pb-4")}>{header}</div>}
			<div className={clsx(box, "flex-1 px-4 lg:px-6 pb-8")}>{content}</div>
		</Box>
	);
}

type PageTitleProps = { title: string; icon?: ReactNode; subInfo?: ReactNode; className?: string };

export function PageTitle({ title, icon, subInfo, className }: PageTitleProps) {
	return (
		<div className={clsx("flex items-center gap-3 min-w-0", className)}>
			{icon && (
				<Box
					className="flex items-center justify-center shrink-0 w-9 h-9 rounded-lg"
					sx={{ backgroundColor: "action.selected", color: "text.secondary" }}
					aria-hidden
				>
					{icon}
				</Box>
			)}
			<div className="min-w-0">
				<Typography component="h1" className="text-2xl font-bold leading-tight break-words sm:truncate">
					{title}
				</Typography>
				{subInfo && (
					<Typography variant="body2" color="text.secondary" component="div" className="mt-0.5 break-words sm:truncate">
						{subInfo}
					</Typography>
				)}
			</div>
		</div>
	);
}

export function PageActions({ children }: { children: ReactNode }) {
	return <div className="flex flex-1 flex-wrap items-center justify-end gap-2">{children}</div>;
}

/** Linha de cabeçalho: título à esquerda, ações à direita. */
export function PageHeader({ children }: { children: ReactNode }) {
	return <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">{children}</div>;
}
