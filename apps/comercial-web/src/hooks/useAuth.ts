import { MANAGER_ROLES } from "@/features/deals/constants";
import { useGetMeQuery } from "@/store/api/endpoints";
import { useAppSelector } from "@/store/hooks";

export function useAuth() {
	const token = useAppSelector((s) => s.auth.token);
	const { data, isLoading, isError } = useGetMeQuery(undefined, { skip: !token });
	const user = data?.data ?? null;
	return {
		token,
		user,
		isLoading: !!token && isLoading,
		isError,
		isManager: !!user && MANAGER_ROLES.includes(user.role),
		isAdmin: user?.role === "ADMIN",
	};
}
