import type { ApiResponse } from "../@types/common.types";
import type { WhatsappConsent } from "../@types/lead.types";
import { apiService } from "../apiService";

const leadTags = (id: number) => [
	{ type: "Lead" as const, id },
	{ type: "Lead" as const, id: "LIST" },
	{ type: "Activity" as const, id: `LEAD-${id}` },
];

/** Abordagem pelo WhatsApp com IA e aceite (opt-in) no lead. */
export const outreachApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getOutreachStatus: build.query<ApiResponse<{ aiEnabled: boolean }>, void>({
			query: () => "/outreach/status",
		}),
		generateOutreach: build.mutation<ApiResponse<{ research: string; message: string }>, number>({
			query: (id) => ({ url: `/leads/${id}/outreach/generate`, method: "POST", timeout: 180_000 }),
			invalidatesTags: (_r, _e, id) => leadTags(id),
		}),
		saveOutreachMessage: build.mutation<ApiResponse<unknown>, { id: number; message: string }>({
			query: ({ id, message }) => ({ url: `/leads/${id}/outreach/message`, method: "PUT", body: { message } }),
			invalidatesTags: (_r, _e, { id }) => [{ type: "Lead", id }],
		}),
		markOutreachSent: build.mutation<ApiResponse<{ sentAt: string }>, { id: number; phone: string; message: string }>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/outreach/sent`, method: "POST", body }),
			invalidatesTags: (_r, _e, { id }) => [...leadTags(id), "Dashboard"],
		}),
		setWhatsappConsent: build.mutation<
			ApiResponse<unknown>,
			{ id: number; consent: WhatsappConsent; text?: string | null }
		>({
			query: ({ id, ...body }) => ({ url: `/leads/${id}/whatsapp`, method: "PUT", body }),
			invalidatesTags: (_r, _e, { id }) => leadTags(id),
		}),
		classifyReply: build.mutation<ApiResponse<{ consent: WhatsappConsent | null }>, string>({
			query: (text) => ({ url: "/outreach/classify", method: "POST", body: { text } }),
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
} = outreachApi;
