import type { UserSummary } from "@/store/api/types";
import { initials } from "@/utils/formatters";
import Avatar from "@mui/material/Avatar";
import Tooltip from "@mui/material/Tooltip";

type UserAvatarProps = { user: Pick<UserSummary, "name" | "color"> | null; size?: number; tooltip?: string | false };

export function UserAvatar({ user, size = 28, tooltip }: UserAvatarProps) {
	const avatar = (
		<Avatar
			sx={{
				width: size,
				height: size,
				fontSize: size < 28 ? 10 : 12,
				bgcolor: user ? user.color : "action.disabledBackground",
				color: user ? "#fff" : "text.secondary",
			}}
			alt={user?.name ?? "Sem responsável"}
		>
			{user ? initials(user.name) : "?"}
		</Avatar>
	);
	if (tooltip === false) return avatar;
	return <Tooltip title={tooltip ?? user?.name ?? "Sem responsável"}>{avatar}</Tooltip>;
}
