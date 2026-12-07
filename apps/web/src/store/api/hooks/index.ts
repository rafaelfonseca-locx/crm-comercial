import { activitiesApi } from "../endpoints/activities.endpoints";
import { authApi } from "../endpoints/auth.endpoints";
import { dashboardApi } from "../endpoints/dashboard.endpoints";
import { googleApi } from "../endpoints/google.endpoints";
import { leadsApi } from "../endpoints/leads.endpoints";
import { notificationsApi } from "../endpoints/notifications.endpoints";
import { playbookApi } from "../endpoints/playbook.endpoints";
import { postsaleApi } from "../endpoints/postsale.endpoints";
import { termsApi } from "../endpoints/terms.endpoints";
import { trialsApi } from "../endpoints/trials.endpoints";
import { usersApi } from "../endpoints/users.endpoints";

export const { useLoginMutation, useGetMeQuery, useUpdateMeMutation } = authApi;
export const { useGetUsersQuery, useCreateUserMutation, useUpdateUserMutation } = usersApi;
export const {
	useGetLeadsQuery,
	useGetLeadSourcesQuery,
	useGetPartnersQuery,
	useUpdatePartnerAgreementMutation,
	useUpdateReferralCommissionMutation,
	useGetInternalReferrersQuery,
	useSaveInternalReferrerMutation,
	useSetLeadKindMutation,
	useGetLeadByIdQuery,
	useGetLeadHistoryQuery,
	useCreateLeadMutation,
	useUpdateLeadMutation,
	useArchiveLeadMutation,
	useRestoreLeadMutation,
	useDeleteLeadPermanentlyMutation,
	useSetWonDateMutation,
	useGetProposalsQuery,
	useSaveProposalMutation,
	useDeleteProposalMutation,
	useMoveLeadStageMutation,
	useWinLeadMutation,
	useLoseLeadMutation,
	useNurtureLeadMutation,
	useGetCampaignsQuery,
	useCreateCampaignMutation,
	useUpdateCampaignMutation,
	useReopenLeadMutation,
	useClaimLeadMutation,
	useTransferLeadMutation,
	useStartCadenceMutation,
	useReplyCadenceMutation,
	useCancelCadenceMutation,
	useBulkLeadActionMutation,
	useAddParticipantMutation,
	useRemoveParticipantMutation,
} = leadsApi;
export const {
	useGetLeadActivitiesQuery,
	useGetAgendaQuery,
	useCreateActivityMutation,
	useUpdateActivityMutation,
	useDeleteActivityMutation,
} = activitiesApi;
export const {
	useGetTrialsQuery,
	useStartTrialMutation,
	useUpdateTrialMutation,
	useToggleChecklistItemMutation,
	useAddChecklistItemMutation,
	useDeleteChecklistItemMutation,
} = trialsApi;
export const {
	useGetDashboardQuery,
	useGetDashboardGoalsQuery,
	useUpdateDashboardGoalsMutation,
	useUpdateStageProbabilitiesMutation,
	useGetRdIntegrationQuery,
	useUpdateAssignmentModeMutation,
	useSendRdTestLeadMutation,
	useSendCalTestBookingMutation,
	useUpdateLeadConversionsMutation,
	useConnectRdApiMutation,
	useDisconnectRdApiMutation,
} = dashboardApi;
export const { useGetNotificationsQuery, useMarkNotificationsReadMutation } = notificationsApi;
export const {
	useGetGoogleStatusQuery,
	useGetGoogleConnectUrlMutation,
	useDisconnectGoogleMutation,
	useSyncTranscriptMutation,
	useGetFreeBusyQuery,
	useSyncGmailMutation,
} = googleApi;
export const { useGetPostSaleQuery, useUpdateCustomerHealthMutation } = postsaleApi;
export const {
	useGetTermsQuery,
	usePublishTermsVersionMutation,
	useDeleteTermsVersionMutation,
	useUpdatePlanTermsMutation,
	useUpdateCommercialTermsMutation,
	useUpdateCampaignPricesMutation,
} = termsApi;
export const {
	useGetPlaybookQuery,
	useUpdatePlaybookCadenceMutation,
	useUpdatePlaybookScriptMutation,
	useSavePlaybookObjectionMutation,
	useDeletePlaybookObjectionMutation,
	useGetLeadPlaybookQuery,
	useToggleLeadScriptItemMutation,
	useLogLeadObjectionMutation,
	useCompleteCadenceTouchMutation,
	useSkipCadenceTouchMutation,
	usePostponeCadenceTouchMutation,
} = playbookApi;
