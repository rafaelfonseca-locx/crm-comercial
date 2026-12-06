import type { ApiResponse } from "../@types/common.types";
import type {
	CadenceStep,
	LeadPlaybook,
	ObjectionPayload,
	Playbook,
	PlaybookCadence,
	PlaybookObjection,
	PlaybookScript,
	ScriptItem,
} from "../@types/playbook.types";
import { apiService } from "../apiService";

const leadTouched = (leadId: number) => [
	{ type: "Playbook" as const, id: `LEAD-${leadId}` },
	{ type: "Lead" as const, id: leadId },
	{ type: "Lead" as const, id: "LIST" },
	{ type: "Activity" as const, id: `LEAD-${leadId}` },
	{ type: "Activity" as const, id: "AGENDA" },
	"Dashboard" as const,
];

export const playbookApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getPlaybook: build.query<ApiResponse<Playbook>, void>({
			query: () => "/playbook",
			providesTags: ["Playbook"],
		}),
		updatePlaybookCadence: build.mutation<
			ApiResponse<PlaybookCadence>,
			{ id: number; name?: string; description?: string | null; active?: boolean; steps?: CadenceStep[] }
		>({
			query: ({ id, ...body }) => ({ url: `/playbook/cadences/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Playbook"],
		}),
		updatePlaybookScript: build.mutation<
			ApiResponse<PlaybookScript>,
			{ id: number; title?: string; items?: ScriptItem[] }
		>({
			query: ({ id, ...body }) => ({ url: `/playbook/scripts/${id}`, method: "PATCH", body }),
			invalidatesTags: ["Playbook"],
		}),
		savePlaybookObjection: build.mutation<ApiResponse<PlaybookObjection>, ObjectionPayload & { id?: number }>({
			query: ({ id, ...body }) =>
				id
					? { url: `/playbook/objections/${id}`, method: "PATCH", body }
					: { url: "/playbook/objections", method: "POST", body },
			invalidatesTags: ["Playbook"],
		}),
		deletePlaybookObjection: build.mutation<ApiResponse<{ id: number }>, number>({
			query: (id) => ({ url: `/playbook/objections/${id}`, method: "DELETE" }),
			invalidatesTags: ["Playbook"],
		}),
		getLeadPlaybook: build.query<ApiResponse<LeadPlaybook>, number>({
			query: (leadId) => `/playbook/leads/${leadId}`,
			providesTags: (_r, _e, leadId) => [{ type: "Playbook", id: `LEAD-${leadId}` }, "Playbook"],
		}),
		toggleLeadScriptItem: build.mutation<
			ApiResponse<{ checked: string[] }>,
			{ leadId: number; itemId: string; done: boolean }
		>({
			query: ({ leadId, ...body }) => ({ url: `/playbook/leads/${leadId}/checklist`, method: "POST", body }),
			invalidatesTags: (_r, _e, { leadId }) => [{ type: "Playbook", id: `LEAD-${leadId}` }],
		}),
		logLeadObjection: build.mutation<ApiResponse<{ objectionId: number }>, { leadId: number; objectionId: number }>({
			query: ({ leadId, objectionId }) => ({
				url: `/playbook/leads/${leadId}/objections`,
				method: "POST",
				body: { objectionId },
			}),
			invalidatesTags: (_r, _e, { leadId }) => [...leadTouched(leadId), "Playbook"],
		}),
		/** "Feito": `message` é o texto como foi enviado (pode ter sido ajustado). */
		completeCadenceTouch: build.mutation<
			ApiResponse<{ activityId: string }>,
			{ leadId: number; message?: string | null }
		>({
			query: ({ leadId, ...body }) => ({ url: `/playbook/leads/${leadId}/cadence/done`, method: "POST", body }),
			invalidatesTags: (_r, _e, { leadId }) => leadTouched(leadId),
		}),
		skipCadenceTouch: build.mutation<ApiResponse<{ activityId: string }>, number>({
			query: (leadId) => ({ url: `/playbook/leads/${leadId}/cadence/skip`, method: "POST" }),
			invalidatesTags: (_r, _e, leadId) => leadTouched(leadId),
		}),
		postponeCadenceTouch: build.mutation<ApiResponse<{ activityId: string }>, { leadId: number; dueAt: string }>({
			query: ({ leadId, ...body }) => ({ url: `/playbook/leads/${leadId}/cadence/postpone`, method: "POST", body }),
			invalidatesTags: (_r, _e, { leadId }) => leadTouched(leadId),
		}),
	}),
});
