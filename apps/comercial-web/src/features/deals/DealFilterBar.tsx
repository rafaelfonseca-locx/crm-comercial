import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import type { DealFilters } from "@/store/api/endpoints";
import { useGetServicesQuery, useGetUsersQuery } from "@/store/api/endpoints";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import Popover from "@mui/material/Popover";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { Search, SlidersHorizontal } from "lucide-react";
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
		{ value: "OPEN,STAND_BY", label: "Ativos" },
		{ value: "OPEN", label: "Só em andamento" },
		{ value: "STAND_BY", label: "Só stand by" },
	],
	all: [
		{ value: "OPEN,STAND_BY", label: "Ativos" },
		{ value: "OPEN", label: "Em andamento" },
		{ value: "STAND_BY", label: "Stand by" },
		{ value: "WON", label: "Ganhos" },
		{ value: "DECLINED", label: "Declinados" },
		{ value: "OPEN,STAND_BY,WON,DECLINED", label: "Todos" },
	],
};

/**
 * Busca e "Meus / Todos" à vista; o resto dentro de "Filtros (n)", que mostra quantos estão ativos.
 * Os filtros ficam guardados no navegador, então voltar do detalhe mantém a lista como estava.
 */
export function DealFilterBar({
	filters,
	onChange,
	statusOptions,
}: { filters: Filters; onChange: (filters: Filters) => void; statusOptions: "active" | "all" }) {
	const { user } = useAuth();
	const { data: users } = useGetUsersQuery();
	const { data: services } = useGetServicesQuery();
	const [search, setSearch] = useState(filters.search);
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);

	useEffect(() => {
		const timer = setTimeout(() => search !== filters.search && onChange({ ...filters, search }), 300);
		return () => clearTimeout(timer);
	}, [search, filters, onChange]);

	const mine = !!user && filters.ownerId === user.id;
	const scope = mine ? "mine" : filters.ownerId === "" ? "all" : null;
	const active = [
		filters.ownerId && !mine,
		filters.line,
		filters.temperature,
		filters.status && filters.status !== "OPEN,STAND_BY",
	].filter(Boolean).length;

	return (
		<div className="flex flex-wrap items-center gap-3">
			<TextField
				size="small"
				placeholder="Buscar empresa, CNPJ, contato ou serviço"
				value={search}
				onChange={(e) => setSearch(e.target.value)}
				className="flex-1 min-w-[240px] max-w-md"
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
			<ToggleButtonGroup
				exclusive
				size="small"
				value={scope}
				onChange={(_e, v: "mine" | "all" | null) =>
					v && onChange({ ...filters, ownerId: v === "mine" ? (user?.id ?? "") : "" })
				}
				aria-label="De quem"
				sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.5 } }}
			>
				<ToggleButton value="mine">Meus</ToggleButton>
				<ToggleButton value="all">Todos</ToggleButton>
			</ToggleButtonGroup>
			<Button
				variant={active ? "contained" : "outlined"}
				color={active ? "primary" : "inherit"}
				startIcon={<SlidersHorizontal size={16} />}
				onClick={(e) => setAnchor(e.currentTarget)}
			>
				Filtros{active ? ` (${active})` : ""}
			</Button>
			<Popover
				open={!!anchor}
				anchorEl={anchor}
				onClose={() => setAnchor(null)}
				anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
			>
				<div className="p-4 grid gap-3 w-72">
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
						label="Temperatura"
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
					{active > 0 && (
						<Button
							size="small"
							onClick={() =>
								onChange({ ...filters, ownerId: mine ? filters.ownerId : "", line: "", temperature: "", status: "" })
							}
						>
							Limpar filtros
						</Button>
					)}
				</div>
			</Popover>
		</div>
	);
}
