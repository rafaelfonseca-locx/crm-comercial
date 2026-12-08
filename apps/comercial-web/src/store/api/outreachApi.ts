import { apiService } from "./apiService";
import type {
	ApiResponse,
	Contact,
	OutreachResult,
	QueueImportSummary,
	RdStatus,
	SenderSummary,
	WhatsappConsent,
} from "./types";

export type OutreachKind = "deals" | "prospects";

const tagFor = (kind: OutreachKind, id: number) =>
	kind === "deals" ? [{ type: "Deal" as const, id }, "Company" as const] : ["Prospect" as const, "Company" as const];

export const outreachApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getOutreachStatus: build.query<ApiResponse<{ aiEnabled: boolean }>, void>({
			query: () => "/outreach/status",
		}),
		generateOutreach: build.mutation<ApiResponse<OutreachResult>, { kind: OutreachKind; id: number }>({
			query: ({ kind, id }) => ({ url: `/outreach/${kind}/${id}/generate`, method: "POST", timeout: 180_000 }),
			invalidatesTags: (_r, _e, { kind, id }) => tagFor(kind, id),
		}),
		saveOutreachMessage: build.mutation<ApiResponse<unknown>, { kind: OutreachKind; id: number; message: string }>({
			query: ({ kind, id, message }) => ({ url: `/outreach/${kind}/${id}/message`, method: "PUT", body: { message } }),
			invalidatesTags: (_r, _e, { kind, id }) => tagFor(kind, id),
		}),
		markOutreachSent: build.mutation<
			ApiResponse<{ sentAt: string }>,
			{ kind: OutreachKind; id: number; contactId: number; phone: string; message: string }
		>({
			query: ({ kind, id, ...body }) => ({ url: `/outreach/${kind}/${id}/sent`, method: "POST", body }),
			invalidatesTags: (_r, _e, { kind, id }) => [...tagFor(kind, id), "Activity"],
		}),
		setWhatsappConsent: build.mutation<
			ApiResponse<Contact>,
			{ contactId: number; consent: WhatsappConsent; text?: string | null; dealId?: number | null }
		>({
			query: ({ contactId, ...body }) => ({ url: `/contacts/${contactId}/whatsapp`, method: "PUT", body }),
			invalidatesTags: ["Deal", "Prospect", "Company", "Activity"],
		}),
		classifyReply: build.mutation<
			ApiResponse<{ consent: WhatsappConsent | null }>,
			{ text: string; contactName?: string | null }
		>({
			query: (body) => ({ url: "/outreach/classify", method: "POST", body }),
		}),
		importQueue: build.mutation<ApiResponse<QueueImportSummary>, { csv: string; apply: boolean }>({
			query: (body) => ({ url: "/outreach/queue/import", method: "POST", body }),
			invalidatesTags: ["Prospect"],
		}),
		getSenders: build.query<ApiResponse<{ dailyCap: number; senders: SenderSummary[] }>, void>({
			query: () => "/outreach/senders",
			providesTags: ["Prospect"],
		}),
		getRdStatus: build.query<ApiResponse<RdStatus>, void>({
			query: () => "/integrations/rd-station",
			providesTags: ["Settings"],
		}),
		connectRd: build.mutation<ApiResponse<{ url: string }>, void>({
			query: () => ({ url: "/integrations/rd-station/connect", method: "POST" }),
		}),
		disconnectRd: build.mutation<ApiResponse<unknown>, void>({
			query: () => ({ url: "/integrations/rd-station/connection", method: "DELETE" }),
			invalidatesTags: ["Settings"],
		}),
	}),
});

export const {
	useGetOutreachStatusQuery,
	useGenerateOutreachMutation,
	useSaveOutreachMessageMutation,
	useMarkOutreachSentMutation,
	useSetWhatsappConsentMutation,
	useClassifyReplyMutation,
	useImportQueueMutation,
	useGetSendersQuery,
	useGetRdStatusQuery,
	useConnectRdMutation,
	useDisconnectRdMutation,
} = outreachApi;
