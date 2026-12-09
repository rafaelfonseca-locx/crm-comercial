import { apiService, cleanParams } from "./apiService";
import type {
	ApiResponse,
	AttemptChannel,
	AttemptOutcome,
	Cascade,
	CustomerHealth,
	HealthEvent,
	PortfolioCompany,
	Prospect,
	ProspectDetail,
	ProspectStatus,
	SavedView,
	ViewConfig,
	ViewResult,
} from "./types";

export type ProspectInput = {
	companyId?: number | null;
	companyName?: string | null;
	segment?: string | null;
	contractsQty?: number | null;
	contactName?: string | null;
	contactPhone?: string | null;
	contactEmail?: string | null;
	serviceId?: number | null;
	ownerId?: string | null;
	executiveId?: string | null;
	category?: string | null;
	source?: string | null;
	notes?: string | null;
	status?: ProspectStatus;
	nextAttemptAt?: string | null;
	discardReason?: string | null;
};

export type BulkDealsInput = {
	ids: number[];
	action: "owner" | "standBy" | "expectedMonth" | "archive" | "reopen";
	ownerId?: string;
	expectedMonth?: string | null;
	until?: string | null;
	note?: string | null;
};

export const growthApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		// Carteira de clientes
		getPortfolio: build.query<
			ApiResponse<PortfolioCompany[]>,
			{ health?: string; ownerId?: string; mine?: boolean; search?: string }
		>({
			query: (params) => ({ url: "/portfolio", params: cleanParams(params) }),
			providesTags: ["Portfolio"],
		}),
		getHealthHistory: build.query<ApiResponse<HealthEvent[]>, number>({
			query: (id) => `/portfolio/${id}/history`,
			providesTags: ["Portfolio"],
		}),
		updateHealth: build.mutation<
			ApiResponse<unknown>,
			{
				companyId: number;
				health: CustomerHealth;
				healthAction?: string | null;
				nextStep?: string | null;
				nextStepAt?: string | null;
				note?: string | null;
				ownerId?: string | null;
			}
		>({
			query: ({ companyId, ...body }) => ({ url: `/portfolio/${companyId}`, method: "PATCH", body }),
			invalidatesTags: ["Portfolio", "Company"],
		}),
		markCustomer: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/portfolio/${id}`, method: "POST" }),
			invalidatesTags: ["Portfolio", "Company"],
		}),

		// Prospecção (SDR)
		getProspects: build.query<
			ApiResponse<{ prospects: Prospect[]; categories: string[] }>,
			{ status?: string; ownerId?: string; mine?: boolean; category?: string; search?: string }
		>({
			query: (params) => ({ url: "/prospects", params: cleanParams(params) }),
			providesTags: ["Prospect"],
		}),
		getProspect: build.query<ApiResponse<ProspectDetail>, number>({
			query: (id) => `/prospects/${id}`,
			providesTags: ["Prospect"],
		}),
		createProspect: build.mutation<ApiResponse<Prospect>, ProspectInput>({
			query: (body) => ({ url: "/prospects", method: "POST", body }),
			invalidatesTags: ["Prospect", "Company"],
		}),
		updateProspect: build.mutation<ApiResponse<Prospect>, ProspectInput & { id: number }>({
			query: ({ id, ...body }) => ({ url: `/prospects/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Prospect"],
		}),
		deleteProspect: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/prospects/${id}`, method: "DELETE" }),
			invalidatesTags: ["Prospect"],
		}),
		addAttempt: build.mutation<
			ApiResponse<unknown>,
			{
				id: number;
				channel: AttemptChannel;
				outcome: AttemptOutcome;
				note?: string | null;
				nextAttemptAt?: string | null;
			}
		>({
			query: ({ id, ...body }) => ({ url: `/prospects/${id}/attempts`, method: "POST", body }),
			invalidatesTags: ["Prospect"],
		}),
		handoffProspect: build.mutation<
			ApiResponse<{ dealId: number }>,
			{ id: number; executiveId: string; serviceId: number; note?: string | null }
		>({
			query: ({ id, ...body }) => ({ url: `/prospects/${id}/handoff`, method: "POST", body }),
			invalidatesTags: ["Prospect", "Deal", "Dashboard"],
		}),
		bulkProspects: build.mutation<
			ApiResponse<{ created: number; skipped: number }>,
			{ lines: string; category?: string | null; ownerId?: string | null }
		>({
			query: (body) => ({ url: "/prospects/bulk", method: "POST", body }),
			invalidatesTags: ["Prospect", "Company"],
		}),

		// Visões personalizadas
		getViewOptions: build.query<ApiResponse<Record<string, { measures: string[]; groups: string[] }>>, void>({
			query: () => "/views/options",
		}),
		runView: build.query<
			ApiResponse<ViewResult>,
			{ config: ViewConfig; drillKey?: string; drillSeries?: string; drillLimit?: number }
		>({
			query: (body) => ({ url: "/views/run", method: "POST", body }),
			providesTags: ["View", "Deal"],
		}),
		getSavedViews: build.query<ApiResponse<SavedView[]>, void>({
			query: () => "/views",
			providesTags: ["View"],
		}),
		saveView: build.mutation<
			ApiResponse<SavedView>,
			{ id?: string; name: string; shared: boolean; pinned: boolean; config: ViewConfig }
		>({
			query: ({ id, ...body }) => ({ url: id ? `/views/${id}` : "/views", method: id ? "PUT" : "POST", body }),
			invalidatesTags: ["View"],
		}),
		deleteView: build.mutation<ApiResponse<unknown>, string>({
			query: (id) => ({ url: `/views/${id}`, method: "DELETE" }),
			invalidatesTags: ["View"],
		}),

		// Dashboard: cascata do pipeline
		getCascade: build.query<ApiResponse<Cascade>, { month?: string; ownerId?: string; serviceId?: number }>({
			query: (params) => ({ url: "/dashboard/cascade", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),

		// Negócios: ações em lote, arquivar e restaurar
		bulkDeals: build.mutation<ApiResponse<{ done: number; errors: { id: number; message: string }[] }>, BulkDealsInput>(
			{
				query: (body) => ({ url: "/deals/bulk", method: "POST", body }),
				invalidatesTags: ["Deal", "Activity", "Dashboard"],
			},
		),
		restoreDeal: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/deals/${id}/restore`, method: "POST" }),
			invalidatesTags: ["Deal", "Activity", "Dashboard"],
		}),
		purgeDeal: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/deals/${id}`, method: "DELETE", params: { definitivo: "true" } }),
			invalidatesTags: ["Deal", "Dashboard"],
		}),
	}),
});

export const {
	useGetPortfolioQuery,
	useGetHealthHistoryQuery,
	useUpdateHealthMutation,
	useMarkCustomerMutation,
	useGetProspectsQuery,
	useGetProspectQuery,
	useCreateProspectMutation,
	useUpdateProspectMutation,
	useDeleteProspectMutation,
	useAddAttemptMutation,
	useHandoffProspectMutation,
	useBulkProspectsMutation,
	useGetViewOptionsQuery,
	useRunViewQuery,
	useLazyRunViewQuery,
	useGetSavedViewsQuery,
	useSaveViewMutation,
	useDeleteViewMutation,
	useGetCascadeQuery,
	useBulkDealsMutation,
	useRestoreDealMutation,
	usePurgeDealMutation,
} = growthApi;
