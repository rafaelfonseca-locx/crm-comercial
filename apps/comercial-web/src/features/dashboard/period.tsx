import { formatMonth } from "@/features/deals/components";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Últimos `count` meses, do mais recente ao mais antigo ("AAAA-MM"). */
export function recentMonths(count = 12) {
	const now = new Date();
	return Array.from({ length: count }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
}

const DAYS = [30, 90, 180, 365];

/** Nome do período para títulos ("em dez/26", "nos últimos 90 dias", "neste ano"). */
export function periodLabel(value: string) {
	if (value === "month") return "neste mês";
	if (value === "last-month") return "no mês passado";
	if (value === "quarter") return "neste trimestre";
	if (value === "year") return "neste ano";
	if (value.startsWith("month:")) return `em ${formatMonth(value.slice(6))}`;
	if (value.startsWith("year:")) return `em ${value.slice(5)}`;
	return `nos últimos ${value} dias`;
}

/** Filtro de período dos painéis: mês (atual, passado ou um específico), trimestre, ano ou últimos N dias. */
export function PeriodPicker({
	value,
	onChange,
	className = "w-52",
}: {
	value: string;
	onChange: (value: string) => void;
	className?: string;
}) {
	const year = new Date().getFullYear();
	return (
		<TextField
			select
			size="small"
			label="Período"
			value={value}
			onChange={(e) => onChange(e.target.value)}
			className={className}
			slotProps={{ select: { MenuProps: { slotProps: { paper: { sx: { maxHeight: 420 } } } } } }}
		>
			<MenuItem value="month">Este mês</MenuItem>
			<MenuItem value="last-month">Mês passado</MenuItem>
			<MenuItem value="quarter">Este trimestre</MenuItem>
			<MenuItem value="year">Este ano</MenuItem>
			<MenuItem value={`year:${year - 1}`}>Ano de {year - 1}</MenuItem>
			<ListSubheader>Últimos dias</ListSubheader>
			{DAYS.map((n) => (
				<MenuItem key={n} value={String(n)}>
					Últimos {n} dias
				</MenuItem>
			))}
			<ListSubheader>Mês específico</ListSubheader>
			{recentMonths(12).map((m) => (
				<MenuItem key={m} value={`month:${m}`}>
					{formatMonth(m)}
				</MenuItem>
			))}
		</TextField>
	);
}

/** Escolha de um mês (últimos 12 e os próximos 3, para previsão). */
export function MonthPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
	const now = new Date();
	const future = [3, 2, 1].map((i) => monthKey(new Date(now.getFullYear(), now.getMonth() + i, 1)));
	return (
		<TextField
			select
			size="small"
			label="Mês"
			value={value}
			onChange={(e) => onChange(e.target.value)}
			className="w-40"
		>
			{[...future, ...recentMonths(12)].map((m) => (
				<MenuItem key={m} value={m}>
					{formatMonth(m)}
				</MenuItem>
			))}
		</TextField>
	);
}
