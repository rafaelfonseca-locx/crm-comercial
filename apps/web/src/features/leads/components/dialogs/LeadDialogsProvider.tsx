import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import type { Lead, LeadStage } from "@/store/api/@types/lead.types";
import { getApiErrorDetails } from "@/store/api/apiService";
import { useMoveLeadStageMutation } from "@/store/api/hooks";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { type ReactNode, createContext, useCallback, useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { STAGE_META } from "../../constants";
import { LoseLeadDialog, NurtureLeadDialog, WinLeadDialog, WonDateDialog } from "./CloseLeadDialogs";
import { LeadFormDialog } from "./LeadFormDialog";
import { ScheduleMeetingDialog } from "./ScheduleMeetingDialog";
import { StartTrialDialog } from "./StartTrialDialog";

type DialogState =
	| { kind: "create"; stage?: LeadStage; referredById?: number }
	| { kind: "edit"; lead: Lead }
	| { kind: "meeting"; lead: Lead; fromStageChange?: boolean }
	| { kind: "trial"; lead: Lead }
	| { kind: "win"; lead: Lead }
	| { kind: "lose"; lead: Lead; reason?: string }
	| { kind: "nurture"; lead: Lead }
	| { kind: "wonDate"; lead: Lead }
	| { kind: "gate"; lead: Lead; stage: LeadStage; missing: string[] }
	| null;

type LeadDialogsContextValue = {
	openCreateLead: () => void;
	openCreateLeadInStage: (stage: LeadStage) => void;
	/** Nova indicação de um parceiro */
	openCreateReferral: (partnerId: number) => void;
	openEditLead: (lead: Lead) => void;
	openScheduleMeeting: (lead: Lead) => void;
	openStartTrial: (lead: Lead) => void;
	openWin: (lead: Lead) => void;
	/** Motivo opcional já preenchido (ex.: "Sem resposta" ao fim da cadência) */
	openLose: (lead: Lead, reason?: string) => void;
	/** Em nutrição: sai do pipeline ativo sem contar como perda */
	openNurture: (lead: Lead) => void;
	/** Corrigir a data de fechamento (gestores) */
	openWonDate: (lead: Lead) => void;
	/** Muda a etapa. Reunião e Trial abrem o diálogo correspondente antes de mover. */
	requestStageChange: (lead: Lead, stage: LeadStage) => Promise<void>;
};

const LeadDialogsContext = createContext<LeadDialogsContextValue | null>(null);

export function LeadDialogsProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<DialogState>(null);
	const navigate = useNavigate();
	const notify = useNotify();
	const [moveStage, { isLoading: isMoving }] = useMoveLeadStageMutation();
	const { isManager } = useAuth();
	const close = useCallback(() => setState(null), []);

	const requestStageChange = useCallback(
		async (lead: Lead, stage: LeadStage) => {
			if (lead.stage === stage) return;
			if (stage === "TRIAL" && lead.trial?.status !== "ACTIVE") {
				setState({ kind: "trial", lead });
				return;
			}
			if (stage === "MEETING" && (lead.stage === "NEW" || lead.stage === "QUALIFICATION")) {
				setState({ kind: "meeting", lead, fromStageChange: true });
				return;
			}
			try {
				await moveStage({ id: lead.id, stage }).unwrap();
				notify.success(`Lead movido para ${STAGE_META[stage].label}`);
			} catch (error) {
				// Trava da etapa: mostra o que falta (e, para gestores, a opção de mover mesmo assim)
				const details = getApiErrorDetails<{ code?: string; missing?: string[] }>(error);
				if (details?.code === "STAGE_GATE" && details.missing?.length) {
					setState({ kind: "gate", lead, stage, missing: details.missing });
					return;
				}
				notify.apiError(error);
			}
		},
		[moveStage, notify],
	);

	const forceMove = async () => {
		if (state?.kind !== "gate") return;
		try {
			await moveStage({ id: state.lead.id, stage: state.stage, force: true }).unwrap();
			notify.success(`Lead movido para ${STAGE_META[state.stage].label}`);
			setState(null);
		} catch (error) {
			notify.apiError(error);
		}
	};

	const value = useMemo<LeadDialogsContextValue>(
		() => ({
			openCreateLead: () => setState({ kind: "create" }),
			openCreateLeadInStage: (stage) => setState({ kind: "create", stage }),
			openCreateReferral: (partnerId) => setState({ kind: "create", referredById: partnerId }),
			openEditLead: (lead) => setState({ kind: "edit", lead }),
			openScheduleMeeting: (lead) => setState({ kind: "meeting", lead }),
			openStartTrial: (lead) => setState({ kind: "trial", lead }),
			openWin: (lead) => setState({ kind: "win", lead }),
			openLose: (lead, reason) => setState({ kind: "lose", lead, reason }),
			openNurture: (lead) => setState({ kind: "nurture", lead }),
			openWonDate: (lead) => setState({ kind: "wonDate", lead }),
			requestStageChange,
		}),
		[requestStageChange],
	);

	const lead = state && "lead" in state ? state.lead : null;

	return (
		<LeadDialogsContext.Provider value={value}>
			{children}
			<LeadFormDialog
				open={state?.kind === "create" || state?.kind === "edit"}
				lead={state?.kind === "edit" ? state.lead : null}
				defaultStage={state?.kind === "create" ? state.stage : undefined}
				defaultReferredById={state?.kind === "create" ? state.referredById : undefined}
				onClose={close}
				onSaved={(saved) => state?.kind === "create" && navigate(`/leads/${saved.id}`)}
			/>
			<ScheduleMeetingDialog
				open={state?.kind === "meeting"}
				lead={lead}
				fromStageChange={state?.kind === "meeting" && state.fromStageChange}
				onClose={close}
			/>
			<StartTrialDialog open={state?.kind === "trial"} lead={lead} onClose={close} />
			<WinLeadDialog open={state?.kind === "win"} lead={lead} onClose={close} />
			<LoseLeadDialog
				open={state?.kind === "lose"}
				lead={lead}
				defaultReason={state?.kind === "lose" ? state.reason : undefined}
				onClose={close}
			/>
			<NurtureLeadDialog open={state?.kind === "nurture"} lead={lead} onClose={close} />
			<WonDateDialog open={state?.kind === "wonDate"} lead={lead} onClose={close} />
			<Dialog open={state?.kind === "gate"} onClose={close} maxWidth="xs" data-cy="stage-gate-dialog">
				<DialogTitle onClose={close} subtitle={lead?.companyName ?? lead?.name}>
					{state?.kind === "gate" ? `Antes de mover para ${STAGE_META[state.stage].label}` : ""}
				</DialogTitle>
				<DialogContent>
					<Typography variant="body2" color="text.secondary" className="mb-2">
						Falta completar:
					</Typography>
					<ul className="list-disc pl-5 space-y-1">
						{state?.kind === "gate" &&
							state.missing.map((item) => (
								<li key={item}>
									<Typography variant="body2">{item}</Typography>
								</li>
							))}
					</ul>
				</DialogContent>
				<DialogActions>
					{isManager && (
						<Button variant="outlined" color="inherit" onClick={forceMove} loading={isMoving}>
							Mover mesmo assim
						</Button>
					)}
					<Button onClick={close}>Entendi</Button>
				</DialogActions>
			</Dialog>
		</LeadDialogsContext.Provider>
	);
}

export function useLeadDialogs() {
	const ctx = useContext(LeadDialogsContext);
	if (!ctx) throw new Error("useLeadDialogs precisa estar dentro de LeadDialogsProvider");
	return ctx;
}
