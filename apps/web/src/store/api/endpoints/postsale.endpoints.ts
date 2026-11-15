import type { ApiResponse } from "../@types/common.types";
import type { Lead } from "../@types/lead.types";
import type { CustomerHealthPayload, PostSaleOverview } from "../@types/postsale.types";
import { apiService } from "../apiService";

export const postsaleApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		// Também depende de "Dashboard": vendas e tarefas concluídas mudam o pós-venda
		getPostSale: build.query<ApiResponse<PostSaleOverview>, { mine?: boolean }>({
			query: ({ mine }) => ({ url: "/postsale", params: mine ? { mine: "true" } : {} }),
			providesTags: ["PostSale", "Dashboard"],
		}),
		updateCustomerHealth: build.mutation<ApiResponse<Lead>, CustomerHealthPayload>({
			query: ({ leadId, ...body }) => ({ url: `/postsale/${leadId}/health`, method: "PATCH", body }),
			invalidatesTags: (_r, _e, { leadId }) => [
				{ type: "Lead", id: leadId },
				{ type: "Lead", id: "LIST" },
				{ type: "Activity", id: `LEAD-${leadId}` },
				{ type: "Activity", id: "AGENDA" },
				"Dashboard",
				"PostSale",
			],
		}),
	}),
});
