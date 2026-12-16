import type { DealStage, DealStatus, Money, Temperature } from "@/store/api/types";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import TextField, { type TextFieldProps } from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import { STAGE_META, STATUS_META, TEMPERATURE_META } from "./constants";

export const toNumber = (value: Money | null | undefined) =>
	value === null || value === undefined ? 0 : Number(value);

export function StageChip({ stage, size = "small" }: { stage: DealStage; size?: "small" | "medium" }) {
	const meta = STAGE_META[stage];
	return (
		<Chip
			size={size}
			variant="outlined"
			label={meta.label}
			icon={<Box component="span" className="w-2 h-2 rounded-full shrink-0" sx={{ bgcolor: meta.color }} />}
			sx={{ "& .MuiChip-icon": { ml: 1, mr: -0.25 } }}
		/>
	);
}

export function StatusChip({ status }: { status: DealStatus }) {
	const meta = STATUS_META[status];
	return <Chip size="small" label={meta.label} color={meta.color} />;
}

/** Temperatura: bolinha colorida (frio, morno, quente). */
export function TemperatureDot({ value, withLabel }: { value: Temperature | null; withLabel?: boolean }) {
	if (!value) return withLabel ? <span className="opacity-50 text-sm">Sem temperatura</span> : null;
	const meta = TEMPERATURE_META[value];
	return (
		<Tooltip title={`Temperatura: ${meta.label}`}>
			<span
				className="inline-flex items-center gap-1.5"
				aria-label={withLabel ? undefined : `Temperatura ${meta.label}`}
			>
				<Box component="span" className="inline-block w-2.5 h-2.5 rounded-full" sx={{ bgcolor: meta.color }} />
				{withLabel && <span className="text-sm">{meta.label}</span>}
			</span>
		</Tooltip>
	);
}

type SelectOption = { value: string; label: string };

/** Campo de seleção simples (sem React Hook Form). */
export function SimpleSelect({
	options,
	value,
	onChange,
	emptyLabel,
	...props
}: Omit<TextFieldProps, "onChange" | "value" | "select"> & {
	options: SelectOption[];
	value: string | null | undefined;
	onChange: (value: string | null) => void;
	emptyLabel?: string;
}) {
	// Com "Todos" como opção vazia, o rótulo fica sempre em cima e o campo mostra "Todos":
	// assim todos os filtros da barra têm a mesma cara, com ou sem valor escolhido.
	const alwaysShrink = emptyLabel !== undefined;
	return (
		<TextField
			select
			size="small"
			fullWidth
			{...props}
			slotProps={{
				...props.slotProps,
				...(alwaysShrink && {
					inputLabel: { shrink: true },
					select: { displayEmpty: true },
				}),
			}}
			value={value ?? ""}
			onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}
		>
			{emptyLabel !== undefined && <MenuItem value="">{emptyLabel}</MenuItem>}
			{options.map((o) => (
				<MenuItem key={o.value} value={o.value}>
					{o.label}
				</MenuItem>
			))}
		</TextField>
	);
}

/** "2027-03-01T00:00:00Z" → "2027-03" (valor do input type=month). */
export const toMonthInput = (value: string | null | undefined) => (value ? value.slice(0, 7) : "");
/** "2027-03" → "2027-03-01" */
export const fromMonthInput = (value: string) => (value ? `${value}-01` : null);

const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric", timeZone: "UTC" });
export const formatMonth = (value: string | null | undefined) =>
	value ? monthFormatter.format(new Date(value.length === 7 ? `${value}-01` : value)).replace(".", "") : "Sem mês";
