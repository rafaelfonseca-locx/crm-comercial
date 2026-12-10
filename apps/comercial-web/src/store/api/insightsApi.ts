import { apiService, cleanParams } from "./apiService";
import type {
	AcquisitionDashboard,
	ApiResponse,
	ConcentrationDashboard,
	CoverageDashboard,
	ForecastDashboard,
	Handoff,
	HandoffDeliveryInput,
	HandoffPromiseInput,
	HandoffsDashboard,
	HygieneDashboard,
	Investment,
	InvestmentInput,
	LossesDashboard,
	SlaDashboard,
} from "./types";

type Scope = { period?: string; ownerId?: string; serviceId?: number };

/** Indicadores da lista de requisitos dos painéis, handoff e investimentos. */
export const insightsApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getSla: build.query<ApiResponse<SlaDashboard>, Scope>({
			query: (params) => ({ url: "/dashboard/sla", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getHygiene: build.query<ApiResponse<HygieneDashboard>, Scope>({
			query: (params) => ({ url: "/dashboard/hygiene", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getLosses: build.query<ApiResponse<LossesDashboard>, Scope>({
			query: (params) => ({ url: "/dashboard/losses", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getForecast: build.query<ApiResponse<ForecastDashboard>, Scope>({
			query: (params) => ({ url: "/dashboard/forecast", params: cleanParams(params) }),
			providesTags: ["Dashboard", "Goal"],
		}),
		getCoverage: build.query<ApiResponse<CoverageDashboard>, { scope?: string; serviceId?: number }>({
			query: (params) => ({ url: "/dashboard/coverage", params: cleanParams(params) }),
			providesTags: ["Dashboard", "Goal"],
		}),
		getAcquisition: build.query<ApiResponse<AcquisitionDashboard>, { year?: number }>({
			query: (params) => ({ url: "/dashboard/acquisition", params: cleanParams(params) }),
			providesTags: ["Dashboard", "Investment"],
		}),
		getConcentration: build.query<ApiResponse<ConcentrationDashboard>, { serviceId?: number }>({
			query: (params) => ({ url: "/dashboard/concentration", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getHandoffStats: build.query<ApiResponse<HandoffsDashboard>, Scope>({
			query: (params) => ({ url: "/dashboard/handoffs", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		saveHandoff: build.mutation<ApiResponse<Handoff>, { dealId: number } & HandoffPromiseInput>({
			query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/handoff`, method: "PUT", body }),
			invalidatesTags: ["Deal", "Dashboard"],
		}),
		saveHandoffDelivery: build.mutation<ApiResponse<Handoff>, { dealId: number } & HandoffDeliveryInput>({
			query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/handoff/delivery`, method: "PATCH", body }),
			invalidatesTags: ["Deal", "Dashboard"],
		}),
		getInvestments: build.query<
			ApiResponse<{ year: number; channels: string[]; rows: Investment[] }>,
			{ year: number }
		>({
			query: (params) => ({ url: "/investments", params }),
			providesTags: ["Investment"],
		}),
		saveInvestment: build.mutation<ApiResponse<Investment>, { id?: string } & InvestmentInput>({
			query: ({ id, ...body }) => ({
				url: id ? `/investments/${id}` : "/investments",
				method: id ? "PUT" : "POST",
				body,
			}),
			invalidatesTags: ["Investment"],
		}),
		deleteInvestment: build.mutation<unknown, string>({
			query: (id) => ({ url: `/investments/${id}`, method: "DELETE" }),
			invalidatesTags: ["Investment"],
		}),
	}),
});

export const {
	useGetSlaQuery,
	useGetHygieneQuery,
	useGetLossesQuery,
	useGetForecastQuery,
	useGetCoverageQuery,
	useGetAcquisitionQuery,
	useGetConcentrationQuery,
	useGetHandoffStatsQuery,
	useSaveHandoffMutation,
	useSaveHandoffDeliveryMutation,
	useGetInvestmentsQuery,
	useSaveInvestmentMutation,
	useDeleteInvestmentMutation,
} = insightsApi;
