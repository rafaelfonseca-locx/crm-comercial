import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import type { DealFilters } from "@/store/api/endpoints";
import { useGetServicesQuery, useGetUsersQuery } from "@/store/api/endpoints";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { SimpleSelect } from "./components";
import { TEMPERATURE_META } from "./constants";

export type Filters = Required<Pick<DealFilters, "search" | "ownerId" | "line" | "temperature" | "status">>;
const EMPTY: Filters = { search: "", ownerId: "", line: "", temperature: "", status: "" };

/** Filtros lembrados no navegador. Vendedor começa vendo só os próprios negócios. */
export function useDealFilters(key: string) {
	const { user, isManager } = useAuth();
	return usePersistentState<Filters>(`comercial:${key}`, { ...EMPTY, ownerId: isManager ? "" : (user?.id ?? "") });
}

const STATUS_OPTIONS = {
	active: [
		{ value: "OPEN,STAND_BY", label: "Em andamento e stand by" },
		{ value: "OPEN", label: "Só em andamento" },
		{ value: "STAND_BY", label: "Só stand by" },
	],
	all: [
		{ value: "OPEN,STAND_BY", label: "Ativos (em andamento e stand by)" },
		{ value: "OPEN", label: "Em andamento" },
		{ value: "STAND_BY", label: "Stand by" },
		{ value: "WON", label: "Ganhos" },
		{ value: "DECLINED", label: "Declinados" },
		{ value: "OPEN,STAND_BY,WON,DECLINED", label: "Todos" },
	],
};

export function DealFilterBar({
	filters,
	onChange,
	statusOptions,
}: { filters: Filters; onChange: (filters: Filters) => void; statusOptions: "active" | "all" }) {
	const { data: users } = useGetUsersQuery();
	const { data: services } = useGetServicesQuery();
	const [search, setSearch] = useState(filters.search);

	useEffect(() => {
		const timer = setTimeout(() => search !== filters.search && onChange({ ...filters, search }), 300);
		return () => clearTimeout(timer);
	}, [search, filters, onChange]);

	return (
		<div className="grid grid-cols-2 md:grid-cols-5 gap-2">
			<TextField
				size="small"
				placeholder="Empresa, CNPJ, contato ou serviço"
				value={search}
				onChange={(e) => setSearch(e.target.value)}
				className="col-span-2 md:col-span-1"
				slotProps={{
					input: {
						startAdornment: (
							<InputAdornment position="start">
								<Search size={16} />
							</InputAdornment>
						),
					},
				}}
			/>
			<SimpleSelect
				label="Responsável"
				value={filters.ownerId}
				onChange={(v) => onChange({ ...filters, ownerId: v ?? "" })}
				emptyLabel="Todos"
				options={[
					...(users?.data ?? []).map((u) => ({ value: u.id, label: u.name })),
					{ value: "none", label: "Sem responsável" },
				]}
			/>
			<SimpleSelect
				label="Linha de serviço"
				value={filters.line}
				onChange={(v) => onChange({ ...filters, line: v ?? "" })}
				emptyLabel="Todas"
				options={(services?.data.lines ?? []).map((line) => ({ value: line, label: line }))}
			/>
			<SimpleSelect
				label="Farol"
				value={filters.temperature}
				onChange={(v) => onChange({ ...filters, temperature: v ?? "" })}
				emptyLabel="Todos"
				options={Object.entries(TEMPERATURE_META).map(([value, m]) => ({ value, label: m.label }))}
			/>
			<SimpleSelect
				label="Situação"
				value={filters.status || "OPEN,STAND_BY"}
				onChange={(v) => onChange({ ...filters, status: v ?? "" })}
				options={STATUS_OPTIONS[statusOptions]}
			/>
		</div>
	);
}
