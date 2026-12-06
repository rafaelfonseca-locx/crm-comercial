import { apiService, cleanParams } from "./apiService";
import type {
	ApiResponse,
	AppSettings,
	Contract,
	ContractDetail,
	ContractStage,
	DocumentFile,
	DocumentKind,
	DraftRequestInfo,
	WeeklyReport,
} from "./types";

export type ContractFilters = {
	stage?: string;
	ownerId?: string;
	mine?: boolean;
	registered?: string;
	search?: string;
};

export type ContractInput = {
	companyId?: number;
	dealId?: number | null;
	documentType?: string;
	solution?: string | null;
	platform?: string | null;
	ownerId?: string | null;
	legalId?: string | null;
	notes?: string | null;
	stage?: ContractStage;
	statusDetail?: string | null;
	registeredInLocxRe?: boolean;
	signedAt?: string | null;
	note?: string | null;
};

const upload = (url: string, file: File, kind: DocumentKind) => ({
	url,
	method: "POST",
	body: file,
	headers: {
		"content-type": file.type || "application/octet-stream",
		"x-file-name": encodeURIComponent(file.name),
		"x-document-kind": kind,
	},
});

export const contractsApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getContracts: build.query<ApiResponse<Contract[]>, ContractFilters>({
			query: (params) => ({ url: "/contracts", params: cleanParams(params) }),
			providesTags: ["Contract"],
		}),
		getContract: build.query<ApiResponse<ContractDetail>, number>({
			query: (id) => `/contracts/${id}`,
			providesTags: (_r, _e, id) => [{ type: "Contract", id }],
		}),
		getContractOptions: build.query<ApiResponse<{ platforms: string[]; documentTypes: string[] }>, void>({
			query: () => "/contracts/options",
		}),
		createContract: build.mutation<ApiResponse<Contract>, ContractInput>({
			query: (body) => ({ url: "/contracts", method: "POST", body }),
			invalidatesTags: ["Contract", "Deal"],
		}),
		updateContract: build.mutation<ApiResponse<Contract>, { id: number } & ContractInput>({
			query: ({ id, ...body }) => ({ url: `/contracts/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Contract", "Deal", "Activity", "Dashboard"],
		}),
		deleteContract: build.mutation<ApiResponse<unknown>, number>({
			query: (id) => ({ url: `/contracts/${id}`, method: "DELETE" }),
			invalidatesTags: ["Contract", "Deal"],
		}),
		getDraftRequest: build.query<ApiResponse<DraftRequestInfo>, number>({
			query: (dealId) => `/deals/${dealId}/draft-request`,
			providesTags: ["Contract", "Document", "Deal"],
		}),
		requestDraft: build.mutation<
			ApiResponse<{ contractId: number; emailed: boolean; recipients: string[]; subject: string }>,
			{ dealId: number; note?: string | null }
		>({
			query: ({ dealId, note }) => ({ url: `/deals/${dealId}/draft-request`, method: "POST", body: { note } }),
			invalidatesTags: ["Contract", "Activity", "Deal"],
		}),
		getCompanyDocuments: build.query<ApiResponse<DocumentFile[]>, number>({
			query: (companyId) => `/companies/${companyId}/documents`,
			providesTags: ["Document"],
		}),
		uploadCompanyDocument: build.mutation<
			ApiResponse<DocumentFile>,
			{ companyId: number; file: File; kind: DocumentKind }
		>({
			query: ({ companyId, file, kind }) => upload(`/companies/${companyId}/documents`, file, kind),
			invalidatesTags: ["Document", "Contract"],
		}),
		uploadContractDocument: build.mutation<
			ApiResponse<DocumentFile>,
			{ contractId: number; file: File; kind: DocumentKind }
		>({
			query: ({ contractId, file, kind }) => upload(`/contracts/${contractId}/documents`, file, kind),
			invalidatesTags: ["Document", "Contract", "Activity"],
		}),
		deleteDocument: build.mutation<ApiResponse<unknown>, string>({
			query: (id) => ({ url: `/documents/${id}`, method: "DELETE" }),
			invalidatesTags: ["Document", "Contract"],
		}),
		getSettings: build.query<ApiResponse<AppSettings>, void>({
			query: () => "/settings",
			providesTags: ["Settings"],
		}),
		saveSettings: build.mutation<ApiResponse<AppSettings>, Partial<AppSettings>>({
			query: (body) => ({ url: "/settings", method: "PUT", body }),
			invalidatesTags: ["Settings", "Contract"],
		}),
		getWeeklyReport: build.query<ApiResponse<WeeklyReport>, { userId?: string }>({
			query: (params) => ({ url: "/reports/weekly", params: cleanParams(params) }),
			providesTags: ["Report"],
		}),
		sendWeeklyReports: build.mutation<ApiResponse<{ users: number; emailed: number }>, void>({
			query: () => ({ url: "/reports/weekly/send", method: "POST" }),
		}),
	}),
});

export const {
	useGetContractsQuery,
	useGetContractQuery,
	useGetContractOptionsQuery,
	useCreateContractMutation,
	useUpdateContractMutation,
	useDeleteContractMutation,
	useGetDraftRequestQuery,
	useRequestDraftMutation,
	useGetCompanyDocumentsQuery,
	useUploadCompanyDocumentMutation,
	useUploadContractDocumentMutation,
	useDeleteDocumentMutation,
	useGetSettingsQuery,
	useSaveSettingsMutation,
	useGetWeeklyReportQuery,
	useSendWeeklyReportsMutation,
} = contractsApi;

/** Baixa um arquivo protegido (precisa do token) e salva com o nome original. */
export async function downloadFile(path: string, fileName: string, token: string | null) {
	const res = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api${path}`, {
		headers: token ? { authorization: `Bearer ${token}` } : {},
	});
	if (!res.ok) throw new Error("Não foi possível baixar o arquivo");
	const url = URL.createObjectURL(await res.blob());
	const link = document.createElement("a");
	link.href = url;
	link.download = fileName;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
