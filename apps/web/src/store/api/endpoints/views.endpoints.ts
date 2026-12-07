import type { ApiResponse } from "../@types/common.types";
import type { SavedView, ViewConfig, ViewResult } from "../@types/views.types";
import { apiService } from "../apiService";

type RunArgs = { config: ViewConfig; drillKey?: string; drillSeries?: string; drillLimit?: number };

/** Visões personalizadas e "Meus gráficos". */
export const viewsApi = apiService.injectEndpoints({
	endpoints: (build) => ({
		getViewOptions: build.query<ApiResponse<Record<string, { measures: string[]; groups: string[] }>>, void>({
			query: () => "/views/options",
		}),
		runView: build.query<ApiResponse<ViewResult>, RunArgs>({
			query: (body) => ({ url: "/views/run", method: "POST", body }),
			providesTags: ["View", "Lead"],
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
	}),
});

export const {
	useGetViewOptionsQuery,
	useRunViewQuery,
	useLazyRunViewQuery,
	useGetSavedViewsQuery,
	useSaveViewMutation,
	useDeleteViewMutation,
} = viewsApi;
