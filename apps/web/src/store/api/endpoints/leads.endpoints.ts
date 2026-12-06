import type { ApiResponse } from "../@types/common.types";
import type {
	AgreementPayload,
	BulkLeadAction,
	Campaign,
	CommissionPayload,
	InternalReferrer,
	Lead,
	LeadKind,
	LeadListParams,
	LeadPayload,
	LeadStage,
	ParticipantRole,
	Partner,
	Proposal,
	ProposalPayload,
	StageEvent,
} from "../@types/lead.types";
import { apiService, cleanParams } from "../apiService";

const leadChanged = (id: number) => [
	{ type: "Lead" as const, id },
	{ type: "Lead" as const, id: "LIST" },
	{ type: "Activity" as const, id: `LEAD-${id}` },
	{ type: "Activity" as const, id: "AGENDA" },
	"Dashboard" as const,
	"Trial" as const,
	"PostSale" as const,
	"User" as const,
	{ type: "Playbook" as const, id: `LEAD-${id}` },
];

export const leadsApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getLeads: build.query<ApiResponse<Lead[]>, LeadListParams>({
			query: ({ mine, orderByAsc, archived, ...params }) => ({
				url: "/leads",
				params: cleanParams({
					...params,
					mine: mine ? "true" : undefined,
					archived: archived ? "true" : undefined,
					orderByAsc: orderByAsc === undefined ? undefined : String(orderByAsc),
				}),
			}),
			providesTags: (result) => [
				{ type: "Lead", id: "LIST" },
				...(result?.data ?? []).map((l) => ({ type: "Lead" as const, id: l.id })),
			],
		}),
		getLeadSources: build.query<ApiResponse<{ source: string; count: number }[]>, void>({
			query: () => "/leads/sources",
			providesTags: [{ type: "Lead", id: "LIST" }],
		}),
		getPartners: build.query<ApiResponse<Partner[]>, { paidFrom?: string } | undefined>({
			query: (params) => ({ url: "/leads/partners", params: cleanParams({ ...params }) }),
			providesTags: [{ type: "Lead", id: "LIST" }],
		}),
		updatePartnerAgreement: build.mutation<ApiResponse<Lead>, { id: number } & AgreementPayload>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/agreement`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		updateReferralCommission: build.mutation<ApiResponse<Lead>, { id: number; partnerId: number } & CommissionPayload>({
			query: ({ id, partnerId: _partnerId, ...body }) => ({ url: `/leads/${id}/commission`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { id, partnerId }) => [...leadChanged(id), { type: "Lead", id: partnerId }],
		}),
		getInternalReferrers: build.query<ApiResponse<InternalReferrer[]>, void>({
			query: () => "/leads/internal-referrers",
			providesTags: [{ type: "Lead", id: "INTERNAL_REFERRERS" }],
		}),
		saveInternalReferrer: build.mutation<
			ApiResponse<InternalReferrer>,
			{ id?: string; name?: string; defaultOwnerId?: string | null; active?: boolean }
		>({
			query: ({ id, ...body }) =>
				id
					? { url: `/leads/internal-referrers/${id}`, method: "PATCH", body }
					: { url: "/leads/internal-referrers", method: "POST", body },
			invalidatesTags: [{ type: "Lead", id: "INTERNAL_REFERRERS" }],
		}),
		setLeadKind: build.mutation<ApiResponse<Lead>, { id: number; kind: LeadKind }>({
			query: ({ id, kind }) => ({ url: `/leads/${id}/kind`, method: "POST", body: { kind } }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		getLeadById: build.query<ApiResponse<Lead>, number>({
			query: (id) => `/leads/${id}`,
			providesTags: (_r, _e, id) => [{ type: "Lead", id }],
		}),
		getLeadHistory: build.query<ApiResponse<StageEvent[]>, number>({
			query: (id) => `/leads/${id}/history`,
			providesTags: (_r, _e, id) => [{ type: "Lead", id }],
		}),
		createLead: build.mutation<ApiResponse<Lead>, LeadPayload>({
			query: (body) => ({ url: "/leads", method: "POST", body }),
			invalidatesTags: (_r, _e, body) => [
				{ type: "Lead", id: "LIST" },
				"Dashboard",
				"User",
				{ type: "Activity", id: "AGENDA" },
				// Atualiza a lista de indicações do parceiro
				...(body.referredById ? [{ type: "Lead" as const, id: body.referredById }] : []),
			],
		}),
		updateLead: build.mutation<ApiResponse<Lead>, { id: number } & LeadPayload>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		/** Arquiva o lead (não apaga): some das listas e painéis e pode ser restaurado. */
		archiveLead: build.mutation<ApiResponse<{ id: number }>, number>({
			query: (id) => ({ url: `/leads/${id}`, method: "DELETE" }),
			invalidatesTags: (_r, _e, id) => leadChanged(id),
		}),
		restoreLead: build.mutation<ApiResponse<Lead>, number>({
			query: (id) => ({ url: `/leads/${id}/restore`, method: "POST" }),
			invalidatesTags: (_r, _e, id) => leadChanged(id),
		}),
		deleteLeadPermanently: build.mutation<ApiResponse<{ id: number }>, number>({
			query: (id) => ({ url: `/leads/${id}/permanent`, method: "DELETE" }),
			invalidatesTags: [{ type: "Lead", id: "LIST" }, "Dashboard", "Trial", "User", { type: "Activity", id: "AGENDA" }],
		}),
		moveLeadStage: build.mutation<ApiResponse<Lead>, { id: number; stage: LeadStage; force?: boolean }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/stage`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		winLead: build.mutation<
			ApiResponse<Lead>,
			{
				id: number;
				estimatedValue?: number | null;
				plan?: string | null;
				billingCycle?: "MONTHLY" | "ANNUAL" | null;
				note?: string | null;
				referralDiscount?: number | null;
				commissionAmount?: number | null;
				/** Data de fechamento (padrão: agora) */
				wonAt?: string | null;
			}
		>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/win`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		setWonDate: build.mutation<ApiResponse<Lead>, { id: number; wonAt: string }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/won-date`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		getProposals: build.query<ApiResponse<Proposal[]>, number>({
			query: (leadId) => `/leads/${leadId}/proposals`,
			providesTags: (_r, _e, leadId) => [{ type: "Lead", id: `PROPOSALS-${leadId}` }],
		}),
		saveProposal: build.mutation<ApiResponse<Proposal>, { leadId: number; id?: number } & Partial<ProposalPayload>>({
			query: ({ leadId, id, ...body }) =>
				id
					? { url: `/proposals/${id}`, method: "PATCH", body }
					: { url: `/leads/${leadId}/proposals`, method: "POST", body },
			invalidatesTags: (_r, _e, { leadId }) => [...leadChanged(leadId), { type: "Lead", id: `PROPOSALS-${leadId}` }],
		}),
		deleteProposal: build.mutation<ApiResponse<{ id: number }>, { leadId: number; id: number }>({
			query: ({ id }) => ({ url: `/proposals/${id}`, method: "DELETE" }),
			invalidatesTags: (_r, _e, { leadId }) => [{ type: "Lead", id: `PROPOSALS-${leadId}` }],
		}),
		loseLead: build.mutation<ApiResponse<Lead>, { id: number; reason: string; detail: string; note?: string | null }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/lose`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		nurtureLead: build.mutation<ApiResponse<Lead>, { id: number; resumeAt: string; note?: string | null }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/nurture`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		getCampaigns: build.query<ApiResponse<Campaign[]>, void>({
			query: () => "/campaigns",
			providesTags: ["Campaign"],
		}),
		createCampaign: build.mutation<ApiResponse<Campaign>, { name: string }>({
			query: (body) => ({ url: "/campaigns", method: "POST", body }),
			invalidatesTags: ["Campaign"],
		}),
		updateCampaign: build.mutation<ApiResponse<Campaign>, { id: number; name?: string; active?: boolean }>({
			query: ({ id, ...body }) => ({ url: `/campaigns/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Campaign", { type: "Lead", id: "LIST" }, "Dashboard"],
		}),
		reopenLead: build.mutation<ApiResponse<Lead>, number>({
			query: (id) => ({ url: `/leads/${id}/reopen`, method: "POST" }),
			invalidatesTags: (_r, _e, id) => leadChanged(id),
		}),
		claimLead: build.mutation<ApiResponse<Lead>, number>({
			query: (id) => ({ url: `/leads/${id}/claim`, method: "POST" }),
			invalidatesTags: (_r, _e, id) => leadChanged(id),
		}),
		transferLead: build.mutation<ApiResponse<Lead>, { id: number; ownerId: string }>({
			query: ({ id, ownerId }) => ({ url: `/leads/${id}/transfer`, method: "POST", body: { ownerId } }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		startCadence: build.mutation<ApiResponse<Lead>, { id: number; key?: string | null; replace?: boolean }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/cadence`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		replyCadence: build.mutation<
			ApiResponse<Lead>,
			{ id: number; note?: string | null; nextTask?: { title: string; dueAt: string } | null }
		>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/cadence/reply`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		cancelCadence: build.mutation<ApiResponse<Lead>, number>({
			query: (id) => ({ url: `/leads/${id}/cadence`, method: "DELETE" }),
			invalidatesTags: (_r, _e, id) => leadChanged(id),
		}),
		bulkLeadAction: build.mutation<ApiResponse<{ updated: number; skipped: number }>, BulkLeadAction>({
			query: (body) => ({ url: "/leads/bulk", method: "POST", body }),
			invalidatesTags: (_r, _e, { ids }) => [
				{ type: "Lead", id: "LIST" },
				...ids.map((id) => ({ type: "Lead" as const, id })),
				{ type: "Activity", id: "AGENDA" },
				"Dashboard",
				"User",
				"Trial",
				"Campaign",
			],
		}),
		addParticipant: build.mutation<ApiResponse<Lead>, { id: number; userId: string; role: ParticipantRole }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/participants`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
		removeParticipant: build.mutation<ApiResponse<Lead>, { id: number; userId: string }>({
			query: ({ id, userId }) => ({ url: `/leads/${id}/participants/${userId}`, method: "DELETE" }),
			invalidatesTags: (_r, _e, { id }) => leadChanged(id),
		}),
	}),
});
