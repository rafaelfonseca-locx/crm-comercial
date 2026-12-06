import { useColorScheme } from "@mui/material/styles";

export function useIsDarkMode() {
	const { mode, systemMode } = useColorScheme();
	return (mode === "system" ? systemMode : mode) === "dark";
}
