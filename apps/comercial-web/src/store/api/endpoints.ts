import { apiService, cleanParams } from "./apiService";
import type {
	Activity,
	AgendaItem,
	ApiResponse,
	AppNotification,
	Arrivals,
	ClientsDashboard,
	Company,
	CompanyListItem,
	Contact,
	CurrentUser,
	CycleDashboard,
	DealDetail,
	DealListItem,
	DealStage,
	DealStatus,
	DeclineReason,
	DirectorDashboard,
	Goal,
	GoalHistory,
	HandoffPromiseInput,
	ManagerDashboard,
	MeetingsDashboard,
	PricingModelInfo,
	ProbabilityMode,
	Proposal,
	ProposalStatus,
	SellerDashboard,
	Service,
	ServicesDashboard,
	StageEventItem,
	StageProbabilities,
	StageProbabilityInfo,
	TeamUser,
} from "./types";

export type DealFilters = {
	status?: string;
	ownerId?: string;
	serviceId?: number;
	line?: string;
	temperature?: string;
	search?: string;
	companyId?: number;
	mine?: boolean;
	archived?: boolean;
	stage?: string;
};

export type DealInput = {
	companyId?: number;
	serviceId?: number;
	contactId?: number | null;
	ownerId?: string | null;
	stage?: DealStage;
	temperature?: string | null;
	customerType?: string;
	source?: string | null;
	expectedMonth?: string | null;
	assumptions?: string | null;
	pricing?: Record<string, unknown>;
	baseReceivedAt?: string | null;
	kickoffAt?: string | null;
};

export type CompanyInput = Partial<
	Pick<
		Company,
		| "name"
		| "legalName"
		| "cnpj"
		| "segment"
		| "contractsQty"
		| "isFranchisee"
		| "city"
		| "state"
		| "website"
		| "notes"
		| "ownerId"
	>
> & { contact?: ContactInput };

export type ContactInput = Partial<Omit<Contact, "id" | "companyId">>;

export type ActivityInput = {
	type?: string;
	title?: string | null;
	body?: string | null;
	dueAt?: string | null;
	assigneeId?: string | null;
	completed?: boolean;
	meetingChannel?: string | null;
	meetingKind?: string | null;
	durationMin?: number | null;
	meetingUrl?: string | null;
	syncGoogle?: boolean;
	/** Reunião: o cliente não apareceu */
	noShow?: boolean;
};

const dealTags = (id: number) => [{ type: "Deal" as const, id }, "Dashboard" as const];

export const api = apiService.injectEndpoints({
	endpoints: (build) => ({
		// Login e perfil
		login: build.mutation<ApiResponse<{ token: string; user: CurrentUser }>, { email: string; password: string }>({
			query: (body) => ({ url: "/auth/login", method: "POST", body }),
		}),
		getMe: build.query<ApiResponse<CurrentUser>, void>({ query: () => "/auth/me", providesTags: ["Me"] }),
		updateMe: build.mutation<
			ApiResponse<CurrentUser>,
			{ name?: string; color?: string; currentPassword?: string; newPassword?: string; emailOnAssigned?: boolean }
		>({
			query: (body) => ({ url: "/auth/me", method: "PATCH", body }),
			invalidatesTags: ["Me", "User"],
		}),

		// Equipe
		// biome-ignore lint/suspicious/noConfusingVoidType: permite chamar o hook sem argumentos (padrão do RTK Query)
		getUsers: build.query<ApiResponse<TeamUser[]>, { includeInactive?: boolean } | void>({
			query: (params) => ({ url: "/users", params: params ?? {} }),
			providesTags: ["User"],
		}),
		createUser: build.mutation<ApiResponse<TeamUser>, Record<string, unknown>>({
			query: (body) => ({ url: "/users", method: "POST", body }),
			invalidatesTags: ["User"],
		}),
		updateUser: build.mutation<ApiResponse<TeamUser>, { id: string } & Record<string, unknown>>({
			query: ({ id, ...body }) => ({ url: `/users/${id}`, method: "PATCH", body }),
			invalidatesTags: ["User"],
		}),

		// Empresas e contatos
		getCompanies: build.query<ApiResponse<CompanyListItem[]>, { search?: string; ownerId?: string }>({
			query: (params) => ({ url: "/companies", params: cleanParams(params) }),
			providesTags: ["Company"],
		}),
		getCompany: build.query<
			ApiResponse<Company & { contacts: Contact[]; deals: (DealListItem & { service: Service })[] }>,
			number
		>({
			query: (id) => `/companies/${id}`,
			providesTags: (_r, _e, id) => [{ type: "Company", id }],
		}),
		createCompany: build.mutation<ApiResponse<Company & { contacts: Contact[] }>, CompanyInput>({
			query: (body) => ({ url: "/companies", method: "POST", body }),
			invalidatesTags: ["Company"],
		}),
		updateCompany: build.mutation<ApiResponse<Company>, { id: number } & CompanyInput>({
			query: ({ id, ...body }) => ({ url: `/companies/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Company", "Deal"],
		}),
		deleteCompany: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/companies/${id}`, method: "DELETE" }),
			invalidatesTags: ["Company"],
		}),
		createContact: build.mutation<ApiResponse<Contact>, { companyId: number } & ContactInput>({
			query: ({ companyId, ...body }) => ({ url: `/companies/${companyId}/contacts`, method: "POST", body }),
			invalidatesTags: ["Company", "Deal"],
		}),
		updateContact: build.mutation<ApiResponse<Contact>, { id: number } & ContactInput>({
			query: ({ id, ...body }) => ({ url: `/contacts/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Company", "Deal"],
		}),
		deleteContact: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/contacts/${id}`, method: "DELETE" }),
			invalidatesTags: ["Company", "Deal"],
		}),

		// Catálogo
		getServices: build.query<
			ApiResponse<{ services: Service[]; lines: string[] }>,
			// biome-ignore lint/suspicious/noConfusingVoidType: permite chamar o hook sem argumentos (padrão do RTK Query)
			{ includeInactive?: boolean } | void
		>({
			query: (params) => ({ url: "/catalog/services", params: params ?? {} }),
			providesTags: ["Service"],
		}),
		getPricingModels: build.query<ApiResponse<PricingModelInfo[]>, void>({ query: () => "/catalog/pricing-models" }),
		saveService: build.mutation<ApiResponse<Service>, { id?: number } & Partial<Omit<Service, "id">>>({
			query: ({ id, ...body }) =>
				id
					? { url: `/catalog/services/${id}`, method: "PATCH", body }
					: { url: "/catalog/services", method: "POST", body },
			invalidatesTags: ["Service", "Deal"],
		}),

		// Negócios
		getDeals: build.query<ApiResponse<DealListItem[]>, DealFilters>({
			query: (params) => ({ url: "/deals", params: cleanParams(params) }),
			providesTags: ["Deal"],
		}),
		getDeal: build.query<ApiResponse<DealDetail>, number>({
			query: (id) => `/deals/${id}`,
			providesTags: (_r, _e, id) => [{ type: "Deal", id }],
		}),
		getDealHistory: build.query<ApiResponse<StageEventItem[]>, number>({
			query: (id) => `/deals/${id}/history`,
			providesTags: (_r, _e, id) => [{ type: "Deal", id }],
		}),
		createDeal: build.mutation<ApiResponse<{ id: number }>, DealInput>({
			query: (body) => ({ url: "/deals", method: "POST", body }),
			invalidatesTags: ["Deal", "Company", "Dashboard", "Activity"],
		}),
		updateDeal: build.mutation<ApiResponse<unknown>, { id: number } & DealInput>({
			query: ({ id, ...body }) => ({ url: `/deals/${id}`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { id }) => [...dealTags(id), "Deal", "Activity"],
		}),
		moveDealStage: build.mutation<ApiResponse<unknown>, { id: number; stage: DealStage }>({
			query: ({ id, stage }) => ({ url: `/deals/${id}/stage`, method: "POST", body: { stage } }),
			invalidatesTags: (_r, _e, { id }) => [...dealTags(id), "Deal", "Activity"],
		}),
		setDealStatus: build.mutation<
			ApiResponse<unknown>,
			{
				id: number;
				status: DealStatus;
				reason?: DeclineReason;
				note?: string | null;
				until?: string | null;
				closedOn?: string | null;
				handoff?: HandoffPromiseInput;
			}
		>({
			query: ({ id, ...body }) => ({ url: `/deals/${id}/status`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => [...dealTags(id), "Deal", "Activity", "Company"],
		}),
		deleteDeal: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/deals/${id}`, method: "DELETE" }),
			invalidatesTags: ["Deal", "Company", "Dashboard"],
		}),

		// Atividades
		getDealActivities: build.query<ApiResponse<Activity[]>, number>({
			query: (id) => `/deals/${id}/activities`,
			providesTags: ["Activity"],
		}),
		getAgenda: build.query<ApiResponse<AgendaItem[]>, { scope?: "mine" | "all"; userId?: string }>({
			query: (params) => ({ url: "/agenda", params: cleanParams(params) }),
			providesTags: ["Activity"],
		}),
		createActivity: build.mutation<ApiResponse<Activity>, { dealId: number } & ActivityInput>({
			query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/activities`, method: "POST", body }),
			invalidatesTags: (_r, _e, { dealId }) => [...dealTags(dealId), "Activity", "Deal"],
		}),
		updateActivity: build.mutation<ApiResponse<Activity>, { id: string } & ActivityInput>({
			query: ({ id, ...body }) => ({ url: `/activities/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Activity", "Deal", "Dashboard"],
		}),
		deleteActivity: build.mutation<ApiResponse<unknown>, string>({
			query: (id) => ({ url: `/activities/${id}`, method: "DELETE" }),
			invalidatesTags: ["Activity", "Deal", "Dashboard"],
		}),
		syncTranscript: build.mutation<ApiResponse<{ message: string }>, string>({
			query: (id) => ({ url: `/integrations/google/transcripts/${id}`, method: "POST" }),
			invalidatesTags: ["Activity"],
		}),

		// Propostas
		uploadProposal: build.mutation<ApiResponse<Proposal>, { dealId: number; file: File }>({
			query: ({ dealId, file }) => ({
				url: `/deals/${dealId}/proposals`,
				method: "POST",
				body: file,
				headers: {
					"content-type": file.type || "application/octet-stream",
					"x-file-name": encodeURIComponent(file.name),
				},
			}),
			invalidatesTags: (_r, _e, { dealId }) => [...dealTags(dealId), "Activity", "Deal"],
		}),
		updateProposal: build.mutation<
			ApiResponse<Proposal>,
			{
				id: string;
				dealId: number;
				status?: ProposalStatus;
				sentAt?: string;
				amount?: number | null;
				installments?: number;
				conditions?: string | null;
			}
		>({
			query: ({ id, dealId: _dealId, ...body }) => ({ url: `/proposals/${id}`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { dealId }) => [...dealTags(dealId), "Activity", "Deal"],
		}),
		deleteProposal: build.mutation<ApiResponse<unknown>, { id: string; dealId: number }>({
			query: ({ id }) => ({ url: `/proposals/${id}`, method: "DELETE" }),
			invalidatesTags: (_r, _e, { dealId }) => [...dealTags(dealId), "Deal"],
		}),

		// Painéis e metas
		getSellerDashboard: build.query<
			ApiResponse<SellerDashboard>,
			{ serviceId?: number; userId?: string; month?: string }
		>({
			query: (params) => ({ url: "/dashboard/seller", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getManagerDashboard: build.query<
			ApiResponse<ManagerDashboard>,
			{ serviceId?: number; period?: string; ownerId?: string }
		>({
			query: (params) => ({ url: "/dashboard/manager", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getDirectorDashboard: build.query<
			ApiResponse<DirectorDashboard>,
			{ serviceId?: number; year?: number; month?: string }
		>({
			query: (params) => ({ url: "/dashboard/director", params: cleanParams(params) }),
			providesTags: ["Dashboard", "Goal"],
		}),
		getMeetingsDashboard: build.query<
			ApiResponse<MeetingsDashboard>,
			{ serviceId?: number; period?: string; ownerId?: string }
		>({
			query: (params) => ({ url: "/dashboard/meetings", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getArrivals: build.query<ApiResponse<Arrivals>, { serviceId?: number; period?: string; ownerId?: string }>({
			query: (params) => ({ url: "/dashboard/arrivals", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getClientsDashboard: build.query<ApiResponse<ClientsDashboard>, { serviceId?: number }>({
			query: (params) => ({ url: "/dashboard/clients", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getServicesDashboard: build.query<
			ApiResponse<ServicesDashboard>,
			{ serviceId?: number; year?: number; ownerId?: string }
		>({
			query: (params) => ({ url: "/dashboard/services", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getCycleDashboard: build.query<
			ApiResponse<CycleDashboard>,
			{ serviceId?: number; period?: string; ownerId?: string }
		>({
			query: (params) => ({ url: "/dashboard/cycle", params: cleanParams(params) }),
			providesTags: ["Dashboard"],
		}),
		getGoalHistory: build.query<ApiResponse<GoalHistory>, { years: string; serviceId?: number; ownerId?: string }>({
			query: (params) => ({ url: "/dashboard/goal-history", params: cleanParams(params) }),
			providesTags: ["Dashboard", "Goal"],
		}),
		getGoals: build.query<ApiResponse<{ year: number; goals: Goal[] }>, number>({
			query: (year) => ({ url: "/goals", params: { year } }),
			providesTags: ["Goal"],
		}),
		saveGoals: build.mutation<
			ApiResponse<unknown>,
			{
				items: {
					month: string;
					line: string;
					userId: string;
					serviceId?: number;
					amount?: number | null;
					count?: number | null;
				}[];
			}
		>({
			query: (body) => ({ url: "/goals", method: "PUT", body }),
			invalidatesTags: ["Goal", "Dashboard"],
		}),
		getStageProbabilities: build.query<ApiResponse<StageProbabilityInfo>, void>({
			query: () => "/goals/stage-probabilities",
			providesTags: ["Goal"],
		}),
		saveStageProbabilities: build.mutation<
			ApiResponse<StageProbabilityInfo>,
			{ mode: ProbabilityMode; values?: StageProbabilities }
		>({
			query: (body) => ({ url: "/goals/stage-probabilities", method: "PUT", body }),
			invalidatesTags: ["Goal", "Dashboard"],
		}),

		// Notificações e Google
		getNotifications: build.query<ApiResponse<{ items: AppNotification[]; unread: number }>, void>({
			query: () => "/notifications",
			providesTags: ["Notification"],
		}),
		markNotificationsRead: build.mutation<ApiResponse<unknown>, { ids?: string[] }>({
			query: (body) => ({ url: "/notifications/read", method: "POST", body }),
			invalidatesTags: ["Notification"],
		}),
		getGoogleStatus: build.query<
			ApiResponse<{
				configured: boolean;
				connected: boolean;
				email: string | null;
				aiSummaries: boolean;
				freeBusy?: boolean;
				gmail?: boolean;
			}>,
			void
		>({ query: () => "/integrations/google/status", providesTags: ["Google"] }),
		getGoogleConnectUrl: build.mutation<ApiResponse<{ url: string }>, { gmail?: boolean }>({
			query: (body) => ({ url: "/integrations/google/connect", method: "POST", body }),
		}),
		getFreeBusy: build.query<
			ApiResponse<{ connected: boolean; needsReconnect: boolean; busy: { start: string; end: string }[] }>,
			{ start: string; end: string }
		>({
			query: (params) => ({ url: "/integrations/google/freebusy", params }),
		}),
		syncGmail: build.mutation<ApiResponse<{ saved: number }>, void>({
			query: () => ({ url: "/integrations/google/gmail/sync", method: "POST" }),
			invalidatesTags: ["Activity", "Deal"],
		}),
		disconnectGoogle: build.mutation<ApiResponse<unknown>, void>({
			query: () => ({ url: "/integrations/google", method: "DELETE" }),
			invalidatesTags: ["Google", "Me"],
		}),
	}),
});

export const {
	useLoginMutation,
	useGetMeQuery,
	useUpdateMeMutation,
	useGetUsersQuery,
	useCreateUserMutation,
	useUpdateUserMutation,
	useGetCompaniesQuery,
	useGetCompanyQuery,
	useCreateCompanyMutation,
	useUpdateCompanyMutation,
	useDeleteCompanyMutation,
	useCreateContactMutation,
	useUpdateContactMutation,
	useDeleteContactMutation,
	useGetServicesQuery,
	useGetPricingModelsQuery,
	useSaveServiceMutation,
	useGetDealsQuery,
	useGetDealQuery,
	useGetDealHistoryQuery,
	useCreateDealMutation,
	useUpdateDealMutation,
	useMoveDealStageMutation,
	useSetDealStatusMutation,
	useDeleteDealMutation,
	useGetDealActivitiesQuery,
	useGetAgendaQuery,
	useCreateActivityMutation,
	useUpdateActivityMutation,
	useDeleteActivityMutation,
	useSyncTranscriptMutation,
	useUploadProposalMutation,
	useUpdateProposalMutation,
	useDeleteProposalMutation,
	useGetSellerDashboardQuery,
	useGetManagerDashboardQuery,
	useGetDirectorDashboardQuery,
	useGetGoalsQuery,
	useSaveGoalsMutation,
	useGetStageProbabilitiesQuery,
	useGetArrivalsQuery,
	useGetMeetingsDashboardQuery,
	useGetClientsDashboardQuery,
	useGetServicesDashboardQuery,
	useGetCycleDashboardQuery,
	useGetGoalHistoryQuery,
	useSaveStageProbabilitiesMutation,
	useGetNotificationsQuery,
	useMarkNotificationsReadMutation,
	useGetGoogleStatusQuery,
	useGetFreeBusyQuery,
	useSyncGmailMutation,
	useGetGoogleConnectUrlMutation,
	useDisconnectGoogleMutation,
} = api;

/** Baixa o arquivo da proposta com o token do usuário. */
export async function downloadProposal(proposal: Proposal, token: string | null) {
	const res = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api/proposals/${proposal.id}/file`, {
		headers: token ? { authorization: `Bearer ${token}` } : {},
	});
	if (!res.ok) throw new Error("Não foi possível baixar a proposta");
	const url = URL.createObjectURL(await res.blob());
	const link = document.createElement("a");
	link.href = url;
	link.download = proposal.fileName;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
