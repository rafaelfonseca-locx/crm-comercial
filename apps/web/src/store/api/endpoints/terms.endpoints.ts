import type { ApiResponse } from "../@types/common.types";
import type {
	CampaignPrice,
	CampaignPrices,
	CommercialTerms,
	DocumentKey,
	DocumentVersionPayload,
	PlanTerms,
	PlanTermsPayload,
	TermsDocument,
	TermsOverview,
} from "../@types/terms.types";
import { apiService } from "../apiService";

export const termsApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		// Depende de "Campaign": campanha nova aparece para receber preço especial
		getTerms: build.query<ApiResponse<TermsOverview>, void>({
			query: () => "/terms",
			providesTags: ["Terms", "Campaign"],
		}),
		publishTermsVersion: build.mutation<ApiResponse<TermsDocument>, DocumentVersionPayload>({
			query: ({ key, ...body }) => ({ url: `/terms/documents/${key}/versions`, method: "POST", body }),
			invalidatesTags: ["Terms"],
		}),
		deleteTermsVersion: build.mutation<ApiResponse<{ id: string }>, { key: DocumentKey; id: string }>({
			query: ({ key, id }) => ({ url: `/terms/documents/${key}/versions/${id}`, method: "DELETE" }),
			invalidatesTags: ["Terms"],
		}),
		updatePlanTerms: build.mutation<ApiResponse<PlanTerms>, PlanTermsPayload>({
			query: ({ name, ...body }) => ({ url: `/terms/plans/${encodeURIComponent(name)}`, method: "PUT", body }),
			invalidatesTags: ["Terms"],
		}),
		updateCommercialTerms: build.mutation<ApiResponse<TermsOverview["commercial"]>, CommercialTerms>({
			query: (body) => ({ url: "/terms/commercial", method: "PUT", body }),
			invalidatesTags: ["Terms"],
		}),
		updateCampaignPrices: build.mutation<ApiResponse<CampaignPrices>, { campaignId: number; prices: CampaignPrice[] }>({
			query: ({ campaignId, prices }) => ({
				url: `/terms/campaigns/${campaignId}/prices`,
				method: "PUT",
				body: { prices },
			}),
			invalidatesTags: ["Terms"],
		}),
	}),
});
