import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useNotify } from "@/hooks/useNotify";
import type { BillingCycle } from "@/store/api/@types/lead.types";
import type { CampaignPrice, CampaignPrices, PlanTerms } from "@/store/api/@types/terms.types";
import { useUpdateCampaignPricesMutation } from "@/store/api/hooks";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { type FormEvent, useEffect, useState } from "react";
import { formatPlanPrice } from "./terms";

const CYCLES: { cycle: BillingCycle; label: string; field: "monthlyPrice" | "annualPrice" }[] = [
	{ cycle: "MONTHLY", label: "Mensal", field: "monthlyPrice" },
	{ cycle: "ANNUAL", label: "Anual (por mês)", field: "annualPrice" },
];

const cellKey = (plan: string, cycle: BillingCycle) => `${plan}:${cycle}`;

/** Preço especial da campanha por plano e ciclo, em R$/mês. Vazio = segue a tabela. */
export function CampaignPricesDialog({
	campaign,
	plans,
	onClose,
}: { campaign: CampaignPrices | null; plans: PlanTerms[]; onClose: () => void }) {
	const notify = useNotify();
	const [save, { isLoading }] = useUpdateCampaignPricesMutation();
	const [values, setValues] = useState<Record<string, string>>({});
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!campaign) return;
		setError(null);
		setValues(Object.fromEntries(campaign.prices.map((p) => [cellKey(p.planName, p.billingCycle), String(p.price)])));
	}, [campaign]);

	const handleSave = async (event: FormEvent) => {
		event.preventDefault();
		if (!campaign) return;
		const prices: CampaignPrice[] = [];
		for (const plan of plans) {
			for (const { cycle, field } of CYCLES) {
				const raw = values[cellKey(plan.name, cycle)]?.trim().replace(",", ".");
				if (!raw) continue;
				const price = Number(raw);
				if (!Number.isFinite(price) || price < 0) return setError(`Preço inválido no ${plan.name}`);
				const list = plan[field];
				if (list !== null && price > list) {
					return setError(`${plan.name}: o preço da campanha passa da tabela (${formatPlanPrice(list)})`);
				}
				prices.push({ planName: plan.name, billingCycle: cycle, price: Math.round(price * 100) / 100 });
			}
		}
		try {
			await save({ campaignId: campaign.id, prices }).unwrap();
			notify.success(`Preços da ${campaign.name} atualizados`);
			onClose();
		} catch (err) {
			notify.apiError(err);
		}
	};

	return (
		<Dialog open={!!campaign} onClose={isLoading ? undefined : onClose} maxWidth="sm" data-cy="campaign-prices-dialog">
			<DialogTitle onClose={onClose} subtitle="Valor por mês. Deixe vazio para seguir a tabela do plano.">
				Preços da {campaign?.name}
			</DialogTitle>
			<DialogContent>
				<form id="campaign-prices-form" onSubmit={handleSave} noValidate className="space-y-3">
					{plans.map((plan) => (
						<div key={plan.name} className="grid grid-cols-12 gap-3 items-center">
							<Typography variant="body2" fontWeight={700} className="col-span-12 md:col-span-2">
								{plan.name}
							</Typography>
							{CYCLES.map(({ cycle, label, field }) => (
								<TextField
									key={cycle}
									className="col-span-6 md:col-span-5"
									size="small"
									label={label}
									type="number"
									value={values[cellKey(plan.name, cycle)] ?? ""}
									onChange={(e) => {
										setError(null);
										setValues((v) => ({ ...v, [cellKey(plan.name, cycle)]: e.target.value }));
									}}
									disabled={isLoading}
									helperText={`Tabela: ${formatPlanPrice(plan[field])}`}
									slotProps={{
										input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
										htmlInput: {
											min: 0,
											step: 0.01,
											"aria-label": `${plan.name} ${label}`,
											"data-cy": `campaign-price-${plan.name}-${cycle}`,
										},
									}}
								/>
							))}
						</div>
					))}
					{error && (
						<Typography variant="body2" color="error">
							{error}
						</Typography>
					)}
				</form>
			</DialogContent>
			<DialogActions>
				<Button variant="outlined" color="inherit" onClick={onClose} disabled={isLoading}>
					Cancelar
				</Button>
				<Button type="submit" form="campaign-prices-form" loading={isLoading}>
					Salvar
				</Button>
			</DialogActions>
		</Dialog>
	);
}
