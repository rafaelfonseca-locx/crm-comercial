import { apiService } from "./apiService";
import type {
	ApiResponse,
	CadenceSummary,
	Commission,
	CommissionStatus,
	DealPlaybook,
	DealTrial,
	EventInput,
	EventItem,
	Partner,
	PartnerInput,
	PlaybookItem,
	TouchMessage,
	TrialStatus,
} from "./types";

export const salesApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		// Cadências
		getCadences: build.query<ApiResponse<CadenceSummary>, number>({
			query: (dealId) => `/deals/${dealId}/cadences`,
			providesTags: ["Cadence"],
		}),
		startCadence: build.mutation<ApiResponse<unknown>, { dealId: number; key: string; reason?: string | null }>({
			query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/cadences`, method: "POST", body }),
			invalidatesTags: ["Cadence", "Activity", "Deal"],
		}),
		getTouchMessage: build.query<ApiResponse<TouchMessage>, string>({
			query: (id) => `/cadences/${id}/message`,
			providesTags: ["Cadence"],
		}),
		skipTouch: build.mutation<ApiResponse<unknown>, string>({
			query: (id) => ({ url: `/cadences/${id}/skip`, method: "POST" }),
			invalidatesTags: ["Cadence", "Activity"],
		}),
		postponeTouch: build.mutation<ApiResponse<unknown>, { id: string; dueAt: string }>({
			query: ({ id, dueAt }) => ({ url: `/cadences/${id}/postpone`, method: "POST", body: { dueAt } }),
			invalidatesTags: ["Cadence", "Activity"],
		}),
		resumeCadence: build.mutation<ApiResponse<unknown>, string>({
			query: (id) => ({ url: `/cadences/${id}/resume`, method: "POST" }),
			invalidatesTags: ["Cadence", "Activity"],
		}),
		respondCadence: build.mutation<
			ApiResponse<unknown>,
			{ id: string; note?: string | null; nextStep: { title: string; dueAt: string; type: string } }
		>({
			query: ({ id, ...body }) => ({ url: `/cadences/${id}/respond`, method: "POST", body }),
			invalidatesTags: ["Cadence", "Activity", "Deal"],
		}),
		cancelCadence: build.mutation<ApiResponse<unknown>, { id: string; reason?: string | null }>({
			query: ({ id, reason }) => ({ url: `/cadences/${id}/cancel`, method: "POST", body: { reason } }),
			invalidatesTags: ["Cadence", "Activity"],
		}),

		// Trial
		getTrial: build.query<ApiResponse<DealTrial | null>, number>({
			query: (dealId) => `/deals/${dealId}/trial`,
			providesTags: ["Trial"],
		}),
		startTrial: build.mutation<ApiResponse<DealTrial>, { dealId: number; days: number; startsAt?: string | null }>({
			query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/trial`, method: "POST", body }),
			invalidatesTags: ["Trial", "Activity"],
		}),
		updateTrial: build.mutation<
			ApiResponse<DealTrial>,
			{
				id: number;
				accessed?: boolean;
				usersCount?: number | null;
				endsAt?: string;
				status?: TrialStatus;
				notes?: string | null;
			}
		>({
			query: ({ id, ...body }) => ({ url: `/trials/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Trial", "Activity"],
		}),

		// Feiras e eventos
		// biome-ignore lint/suspicious/noConfusingVoidType: permite chamar o hook sem argumentos (padrão do RTK Query)
		getEvents: build.query<ApiResponse<EventItem[]>, { year?: number; search?: string } | void>({
			query: (params) => ({ url: "/events", params: params ?? {} }),
			providesTags: ["Event"],
		}),
		saveEvent: build.mutation<ApiResponse<EventItem>, EventInput & { id?: number }>({
			query: ({ id, ...body }) => ({ url: id ? `/events/${id}` : "/events", method: id ? "PUT" : "POST", body }),
			invalidatesTags: ["Event"],
		}),
		deleteEvent: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/events/${id}`, method: "DELETE" }),
			invalidatesTags: ["Event"],
		}),

		// Parceiros e comissões
		// biome-ignore lint/suspicious/noConfusingVoidType: permite chamar o hook sem argumentos (padrão do RTK Query)
		getPartners: build.query<ApiResponse<Partner[]>, { all?: boolean } | void>({
			query: (params) => ({ url: "/partners", params: params?.all ? { all: "true" } : {} }),
			providesTags: ["Partner"],
		}),
		savePartner: build.mutation<ApiResponse<Partner>, PartnerInput & { id?: number }>({
			query: ({ id, ...body }) => ({ url: id ? `/partners/${id}` : "/partners", method: id ? "PUT" : "POST", body }),
			invalidatesTags: ["Partner"],
		}),
		// biome-ignore lint/suspicious/noConfusingVoidType: permite chamar o hook sem argumentos (padrão do RTK Query)
		getCommissions: build.query<ApiResponse<Commission[]>, { status?: string } | void>({
			query: (params) => ({ url: "/partners/commissions", params: params ?? {} }),
			providesTags: ["Partner"],
		}),
		updateCommission: build.mutation<
			ApiResponse<unknown>,
			{ id: number; status?: CommissionStatus; dueAt?: string | null; paidAt?: string | null; notes?: string | null }
		>({
			query: ({ id, ...body }) => ({ url: `/partners/commissions/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Partner"],
		}),

		// Playbook
		// biome-ignore lint/suspicious/noConfusingVoidType: permite chamar o hook sem argumentos (padrão do RTK Query)
		getPlaybook: build.query<ApiResponse<PlaybookItem[]>, { all?: boolean } | void>({
			query: (params) => ({ url: "/playbook", params: params?.all ? { all: "true" } : {} }),
			providesTags: ["Playbook"],
		}),
		getDealPlaybook: build.query<ApiResponse<DealPlaybook>, number>({
			query: (dealId) => `/deals/${dealId}/playbook`,
			providesTags: ["Playbook", "Deal"],
		}),
		savePlaybookItem: build.mutation<
			ApiResponse<PlaybookItem>,
			Omit<PlaybookItem, "id" | "service" | "_count"> & { id?: number }
		>({
			query: ({ id, ...body }) => ({ url: id ? `/playbook/${id}` : "/playbook", method: id ? "PUT" : "POST", body }),
			invalidatesTags: ["Playbook"],
		}),
		deletePlaybookItem: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/playbook/${id}`, method: "DELETE" }),
			invalidatesTags: ["Playbook"],
		}),
		addObjection: build.mutation<
			ApiResponse<unknown>,
			{ dealId: number; playbookItemId?: number | null; text?: string | null }
		>({
			query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/objections`, method: "POST", body }),
			invalidatesTags: ["Playbook", "Dashboard"],
		}),
		updateObjection: build.mutation<ApiResponse<unknown>, { id: string; resolved: boolean }>({
			query: ({ id, resolved }) => ({ url: `/objections/${id}`, method: "PATCH", body: { resolved } }),
			invalidatesTags: ["Playbook", "Dashboard"],
		}),
		deleteObjection: build.mutation<ApiResponse<unknown>, string>({
			query: (id) => ({ url: `/objections/${id}`, method: "DELETE" }),
			invalidatesTags: ["Playbook", "Dashboard"],
		}),

		// Modelo de proposta do serviço
		getProposalTemplate: build.query<
			ApiResponse<{ template: string; custom: boolean; fields: { key: string; label: string }[] }>,
			number
		>({
			query: (serviceId) => `/catalog/services/${serviceId}/proposal-template`,
			providesTags: ["Service"],
		}),
	}),
});

export const {
	useGetCadencesQuery,
	useStartCadenceMutation,
	useGetTouchMessageQuery,
	useSkipTouchMutation,
	usePostponeTouchMutation,
	useRespondCadenceMutation,
	useResumeCadenceMutation,
	useCancelCadenceMutation,
	useGetTrialQuery,
	useStartTrialMutation,
	useUpdateTrialMutation,
	useGetEventsQuery,
	useSaveEventMutation,
	useDeleteEventMutation,
	useGetPartnersQuery,
	useSavePartnerMutation,
	useGetCommissionsQuery,
	useUpdateCommissionMutation,
	useGetPlaybookQuery,
	useGetDealPlaybookQuery,
	useSavePlaybookItemMutation,
	useDeletePlaybookItemMutation,
	useAddObjectionMutation,
	useUpdateObjectionMutation,
	useDeleteObjectionMutation,
	useGetProposalTemplateQuery,
} = salesApi;
