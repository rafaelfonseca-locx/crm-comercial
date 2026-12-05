import { useGetPricingModelsQuery } from "@/store/api/endpoints";
import type { Pricing, PricingModel } from "@/store/api/types";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

type Props = {
	model: PricingModel;
	value: Pricing;
	onChange: (value: Pricing) => void;
	/** Cenários sugeridos pelo catálogo (mensalidade por cenário) */
	scenarios?: { label: string; monthlyValue: number }[];
	disabled?: boolean;
	showDescription?: boolean;
};

/** Campos de valor do negócio conforme a forma de cobrança do serviço. */
export function PricingFields({ model, value, onChange, scenarios, disabled, showDescription }: Props) {
	const { data } = useGetPricingModelsQuery();
	const info = data?.data.find((m) => m.id === model);
	if (!info) return null;

	const set = (key: string, raw: string, numeric: boolean) => {
		const next = { ...value };
		if (raw === "") delete next[key];
		else next[key] = numeric ? Number(raw.replace(",", ".")) : raw;
		onChange(next);
	};

	return (
		<div className="space-y-2">
			{showDescription && (
				<Typography variant="caption" color="text.secondary" component="p">
					<b>{info.label}.</b> {info.description}
				</Typography>
			)}
			<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				{info.fields.map((field) => {
					const current = value[field.key];
					if (field.key === "scenario" && scenarios?.length) {
						return (
							<TextField
								key={field.key}
								select
								size="small"
								label={field.label}
								value={current ?? ""}
								disabled={disabled}
								onChange={(e) => {
									const scenario = scenarios.find((s) => s.label === e.target.value);
									onChange({
										...value,
										scenario: e.target.value || undefined,
										...(scenario ? { monthlyValue: scenario.monthlyValue } : {}),
									});
								}}
							>
								<MenuItem value="">
									<em>Outro</em>
								</MenuItem>
								{scenarios.map((s) => (
									<MenuItem key={s.label} value={s.label}>
										{s.label}
									</MenuItem>
								))}
							</TextField>
						);
					}
					const numeric = field.kind !== "text";
					return (
						<TextField
							key={field.key}
							size="small"
							label={field.label}
							type={numeric ? "number" : "text"}
							value={current ?? ""}
							disabled={disabled}
							onChange={(e) => set(field.key, e.target.value, numeric)}
							slotProps={{
								htmlInput: numeric ? { min: 0, step: field.kind === "percent" ? 0.1 : 1 } : undefined,
								input: {
									startAdornment:
										field.kind === "currency" ? <InputAdornment position="start">R$</InputAdornment> : undefined,
									endAdornment:
										field.kind === "percent" ? <InputAdornment position="end">%</InputAdornment> : undefined,
								},
							}}
						/>
					);
				})}
			</div>
		</div>
	);
}
