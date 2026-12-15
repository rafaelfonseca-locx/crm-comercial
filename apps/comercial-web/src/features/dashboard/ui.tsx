import { EmptyState } from "@/components/ui/EmptyState";
import { STAGE_META } from "@/features/deals/constants";
import type { DealStage } from "@/store/api/types";
import type { ReactNode } from "react";
import { Link } from "react-router";

/** Link de drill-down: abre a lista de negócios já filtrada. */
export function Drill({ to, children }: { to: Record<string, string | undefined>; children: ReactNode }) {
	const params = new URLSearchParams(Object.entries(to).filter((e): e is [string, string] => !!e[1]));
	return (
		<Link to={`/negocios?${params}`} className="hover:underline" title="Ver os negócios">
			{children}
		</Link>
	);
}

export const dealRow = (d: {
	id: number;
	company: { name: string };
	service: { name: string };
	owner?: { name: string } | null;
	stage?: DealStage;
	amount?: number;
}) => ({
	company: d.company.name,
	service: d.service.name,
	owner: d.owner?.name ?? "",
	stage: d.stage ? STAGE_META[d.stage].label : "",
	amount: d.amount,
	link: `${window.location.origin}/negocios/${d.id}`,
});
export const DEAL_COLUMNS = [
	{ key: "company", label: "Empresa" },
	{ key: "service", label: "Serviço" },
	{ key: "owner", label: "Responsável" },
	{ key: "stage", label: "Etapa" },
	{ key: "amount", label: "Valor", type: "currency" as const },
];

export function DealLink({ deal }: { deal: { id: number; company: { name: string }; service: { name: string } } }) {
	return (
		<Link to={`/negocios/${deal.id}`} className="hover:underline">
			<span className="font-semibold">{deal.company.name}</span>
			<span className="opacity-70"> · {deal.service.name}</span>
		</Link>
	);
}

export function SimpleList<T>({
	items,
	render,
	empty,
}: {
	items: T[];
	render: (item: T) => ReactNode;
	empty: string;
}) {
	if (!items.length) return <EmptyState compact title={empty} />;
	return <div className="flex flex-col divide-y divide-gray-500/15">{items.map(render)}</div>;
}

/**
 * Lista com barra horizontal: rótulo, barra proporcional ao maior valor e o número escrito ao lado.
 * Substitui tabelas de uma medida só (ranking, motivos, objeções) por algo que se lê de relance.
 */
export function BarList<T>({
	items,
	label,
	value,
	text,
	color = "#257de0",
	empty,
	keyOf,
	max: maxOverride,
}: {
	items: T[];
	label: (item: T) => ReactNode;
	value: (item: T) => number;
	text: (item: T) => ReactNode;
	color?: string | ((item: T) => string);
	empty: string;
	keyOf: (item: T) => string | number;
	max?: number;
}) {
	if (!items.length) return <EmptyState compact title={empty} />;
	const max = maxOverride ?? Math.max(1, ...items.map(value));
	return (
		<div className="grid grid-cols-[minmax(0,10rem)_minmax(4rem,1fr)_auto] items-center gap-x-3 gap-y-2 text-sm">
			{items.map((item) => (
				<div key={keyOf(item)} className="contents">
					<span className="truncate">{label(item)}</span>
					<div className="h-3 rounded bg-gray-500/10 overflow-hidden">
						<div
							className="h-full rounded"
							style={{
								width: `${Math.max(0, (value(item) / max) * 100)}%`,
								background: typeof color === "function" ? color(item) : color,
							}}
						/>
					</div>
					<span className="whitespace-nowrap text-right tabular-nums">{text(item)}</span>
				</div>
			))}
		</div>
	);
}

/** Ponto de cor + rótulo, para legendas curtas escritas no próprio cartão. */
export function Key({ color, children }: { color: string; children: ReactNode }) {
	return (
		<span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
			<span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: color }} aria-hidden />
			{children}
		</span>
	);
}
