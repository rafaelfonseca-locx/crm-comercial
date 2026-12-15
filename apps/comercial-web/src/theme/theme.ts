import { createTheme } from "@mui/material/styles";
import type {} from "@mui/material/themeCssVarsAugmentation";
import type {} from "@mui/x-charts/themeAugmentation";
import type {} from "@mui/x-date-pickers/themeAugmentation";

/**
 * Tema MUI a partir do design system LocX: amarelo LocX como cor principal,
 * neutros em grafite (sem o marrom) e raios do DS.
 *
 * Padrão de tipografia (o mesmo vale para as classes text-* do Tailwind em styles/index.css):
 *   12px  legenda mínima (text-xs, overline)      16px  título de card (subtitle1, text-lg)
 *   13px  texto secundário (caption, text-sm)     18px  título de seção e de diálogo (h6, text-xl)
 *   14px  texto, campos, tabelas, botões (body)   22px  título da página (h5, text-2xl)
 * Hierarquia vem de peso e cor (text.secondary), não de fontes cada vez menores.
 * Espaçamento em múltiplos de 4px: 8 entre itens, 12 dentro de linhas, 16 dentro de cards, 24 entre blocos.
 */

type SidebarPalette = {
	background: string;
	border: string;
	text: string;
	muted: string;
	hover: string;
	active: string;
	activeText: string;
};

declare module "@mui/material/styles" {
	interface Palette {
		sidebar: SidebarPalette;
		surface: { subtle: string; column: string };
	}
	interface PaletteOptions {
		sidebar?: SidebarPalette;
		surface?: { subtle: string; column: string };
	}
}

const primary = { main: "#FFCC00", dark: "#F2B705", light: "#FFE066", contrastText: "#111111" };
const secondary = { main: "#27272A", dark: "#18181B", light: "#52525B", contrastText: "#FFFFFF" };

export const theme = createTheme({
	cssVariables: { colorSchemeSelector: "class" },
	colorSchemes: {
		light: {
			palette: {
				primary,
				secondary,
				error: { main: "#D32F2F", dark: "#C62828", light: "#EF5350" },
				warning: { main: "#E65100", dark: "#BF360C", light: "#FF9800" },
				info: { main: "#0277BD", dark: "#01579B", light: "#03A9F4" },
				success: { main: "#2E7D32", dark: "#1B5E20", light: "#4CAF50" },
				text: { primary: "rgba(17,17,17,0.92)", secondary: "rgba(17,17,17,0.60)", disabled: "rgba(17,17,17,0.38)" },
				background: { default: "#F6F6F7", paper: "#FFFFFF" },
				divider: "rgba(17,17,17,0.09)",
				action: { hover: "rgba(17,17,17,0.04)", selected: "rgba(17,17,17,0.07)" },
				sidebar: {
					background: "#FFFFFF",
					border: "rgba(17,17,17,0.08)",
					text: "rgba(17,17,17,0.80)",
					muted: "rgba(17,17,17,0.45)",
					hover: "rgba(17,17,17,0.045)",
					active: "rgba(255,204,0,0.20)",
					activeText: "#111111",
				},
				surface: { subtle: "#FAFAFA", column: "#F0F0F2" },
			},
		},
		dark: {
			palette: {
				primary: { ...primary, light: "#FFEE58", contrastText: "#111111" },
				secondary: { main: "#E4E4E7", dark: "#D4D4D8", light: "#F4F4F5", contrastText: "#111111" },
				error: { main: "#F44336", dark: "#D32F2F", light: "#E57373" },
				warning: { main: "#FFA726", dark: "#F57C00", light: "#FFB74D" },
				info: { main: "#29B6F6", dark: "#0288D1", light: "#4FC3F7" },
				success: { main: "#66BB6A", dark: "#388E3C", light: "#81C784" },
				text: { primary: "#F4F4F5", secondary: "rgba(244,244,245,0.66)", disabled: "rgba(244,244,245,0.38)" },
				background: { default: "#0F0F10", paper: "#18181B" },
				divider: "rgba(255,255,255,0.09)",
				sidebar: {
					background: "#141416",
					border: "rgba(255,255,255,0.07)",
					text: "rgba(244,244,245,0.86)",
					muted: "rgba(244,244,245,0.45)",
					hover: "rgba(255,255,255,0.05)",
					active: "rgba(255,204,0,0.14)",
					activeText: "#FFCC00",
				},
				surface: { subtle: "#1C1C1F", column: "#131315" },
			},
		},
	},
	breakpoints: { values: { xs: 0, sm: 600, md: 960, lg: 1280, xl: 1920 } },
	shape: { borderRadius: 6 },
	typography: {
		fontFamily: '"Inter", Roboto, "Helvetica", Arial, sans-serif',
		htmlFontSize: 16,
		fontSize: 14,
		h1: { fontSize: 34, fontWeight: 700, lineHeight: 1.2 },
		h2: { fontSize: 30, fontWeight: 700, lineHeight: 1.2 },
		h3: { fontSize: 28, fontWeight: 700, lineHeight: 1.25 },
		h4: { fontSize: 26, fontWeight: 700, lineHeight: 1.25 },
		h5: { fontSize: 22, fontWeight: 700, lineHeight: 1.3 },
		h6: { fontSize: 18, fontWeight: 600, lineHeight: 1.35 },
		subtitle1: { fontSize: 16, fontWeight: 600, lineHeight: 1.4 },
		subtitle2: { fontSize: 14, fontWeight: 600, lineHeight: 1.45 },
		body1: { fontSize: 14, lineHeight: 1.55 },
		body2: { fontSize: 14, lineHeight: 1.5 },
		caption: { fontSize: 13, lineHeight: 1.45 },
		overline: { fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", lineHeight: 1.5 },
		button: { fontSize: 14, fontWeight: 600, textTransform: "none", letterSpacing: 0 },
	},
	components: {
		MuiButtonBase: { defaultProps: { disableRipple: true } },
		MuiButton: {
			defaultProps: { variant: "contained", color: "primary", disableElevation: true },
			styleOverrides: {
				root: { borderRadius: 8, boxShadow: "none", whiteSpace: "nowrap", paddingInline: 14 },
				sizeSmall: { height: 32, paddingInline: 12, fontSize: 13 },
				sizeMedium: { height: 38 },
				sizeLarge: { height: 44 },
				containedPrimary: { "&:hover": { backgroundColor: primary.dark } },
				// Botão secundário: borda suave e texto neutro. O amarelo LocX não tem contraste
				// como cor de texto em fundo claro, então só aparece como preenchimento.
				outlined: ({ theme }) => ({
					"&.MuiButton-colorInherit, &.MuiButton-colorPrimary, &.MuiButton-colorSecondary": {
						color: theme.vars.palette.text.primary,
						borderColor: theme.vars.palette.divider,
						backgroundColor: theme.vars.palette.background.paper,
						"&:hover": {
							backgroundColor: theme.vars.palette.action.hover,
							borderColor: theme.vars.palette.text.disabled,
						},
					},
				}),
				// Botão de texto (links de ação): neutro, sublinha no hover
				text: ({ theme }) => ({
					"&.MuiButton-colorPrimary, &.MuiButton-colorSecondary": {
						color: theme.vars.palette.text.primary,
						"&:hover": { backgroundColor: theme.vars.palette.action.hover },
					},
				}),
			},
		},
		MuiIconButton: { styleOverrides: { root: { borderRadius: 8 } } },
		MuiPaper: {
			defaultProps: { elevation: 0 },
			styleOverrides: { rounded: { borderRadius: 12 } },
		},
		MuiDialog: { styleOverrides: { paper: { borderRadius: 14 } } },
		MuiDialogTitle: {
			styleOverrides: { root: { minHeight: 60, display: "flex", alignItems: "center", fontSize: 18, fontWeight: 600 } },
		},
		MuiDialogActions: { styleOverrides: { root: { minHeight: 60, padding: "12px 24px", gap: 8 } } },
		MuiChip: {
			styleOverrides: {
				root: { borderRadius: 6, fontWeight: 500, fontSize: 13 },
				sizeSmall: { height: 24, fontSize: 12 },
				// Etiquetas coloridas em tom suave (fundo claro, texto escuro): o mesmo estilo em todo o CRM,
				// em vez de umas cheias e outras só com borda.
				filled: ({ theme }) => ({
					"&.MuiChip-colorSuccess, &.MuiChip-colorWarning, &.MuiChip-colorError, &.MuiChip-colorInfo": {
						fontWeight: 600,
					},
					"&.MuiChip-colorSuccess": {
						backgroundColor: `rgba(${theme.vars.palette.success.mainChannel} / 0.14)`,
						color: theme.vars.palette.success.dark,
					},
					"&.MuiChip-colorWarning": {
						backgroundColor: `rgba(${theme.vars.palette.warning.mainChannel} / 0.14)`,
						color: theme.vars.palette.warning.dark,
					},
					"&.MuiChip-colorError": {
						backgroundColor: `rgba(${theme.vars.palette.error.mainChannel} / 0.12)`,
						color: theme.vars.palette.error.dark,
					},
					"&.MuiChip-colorInfo": {
						backgroundColor: `rgba(${theme.vars.palette.info.mainChannel} / 0.12)`,
						color: theme.vars.palette.info.dark,
					},
					...theme.applyStyles("dark", {
						"&.MuiChip-colorSuccess": { color: theme.vars.palette.success.light },
						"&.MuiChip-colorWarning": { color: theme.vars.palette.warning.light },
						"&.MuiChip-colorError": { color: theme.vars.palette.error.light },
						"&.MuiChip-colorInfo": { color: theme.vars.palette.info.light },
					}),
				}),
				outlined: ({ theme }) => ({
					borderColor: theme.vars.palette.divider,
					"&.MuiChip-colorPrimary": {
						color: theme.vars.palette.text.primary,
						borderColor: theme.vars.palette.primary.main,
						backgroundColor: "rgba(255,204,0,0.10)",
					},
				}),
			},
		},
		MuiAvatar: { styleOverrides: { root: { fontSize: 12, fontWeight: 600 } } },
		MuiTab: {
			styleOverrides: {
				root: ({ theme }) => ({
					minHeight: 40,
					textTransform: "none",
					fontSize: 14,
					fontWeight: 500,
					color: theme.vars.palette.text.secondary,
					"&.Mui-selected": { fontWeight: 600, color: theme.vars.palette.text.primary },
				}),
			},
		},
		MuiTabs: {
			styleOverrides: {
				root: ({ theme }) => ({ minHeight: 40, borderBottom: `1px solid ${theme.vars.palette.divider}` }),
				indicator: { height: 2, borderRadius: 2 },
			},
		},
		MuiOutlinedInput: {
			styleOverrides: {
				root: ({ theme }) => ({
					borderRadius: 8,
					backgroundColor: theme.vars.palette.background.paper,
					"& .MuiOutlinedInput-notchedOutline": { borderColor: theme.vars.palette.divider },
					"&:hover .MuiOutlinedInput-notchedOutline": { borderColor: theme.vars.palette.text.disabled },
				}),
			},
		},
		MuiTextField: { defaultProps: { size: "small", fullWidth: true } },
		// Rótulo que sobe para a borda do campo: 0.75 deixava o texto com 10px; 0.86 fica com 12px.
		MuiInputLabel: {
			styleOverrides: {
				shrink: { "&.MuiInputLabel-outlined": { transform: "translate(14px, -9px) scale(0.86)" } },
			},
		},
		MuiMenuItem: { styleOverrides: { root: { fontSize: 14, minHeight: 36 } } },
		MuiListItemText: { styleOverrides: { primary: { fontSize: 14 }, secondary: { fontSize: 13 } } },
		MuiTableCell: {
			styleOverrides: {
				root: ({ theme }) => ({ fontSize: 14, padding: "10px 12px", borderColor: theme.vars.palette.divider }),
				sizeSmall: { padding: "8px 12px" },
				head: ({ theme }) => ({
					fontSize: 13,
					fontWeight: 600,
					color: theme.vars.palette.text.secondary,
					whiteSpace: "nowrap",
				}),
			},
		},
		MuiCardHeader: { styleOverrides: { title: { fontSize: 16, fontWeight: 600 }, root: { padding: "16px 16px 8px" } } },
		MuiCardContent: { styleOverrides: { root: { padding: 16, "&:last-child": { paddingBottom: 16 } } } },
		MuiFormControl: { defaultProps: { size: "small" } },
		MuiToggleButton: {
			styleOverrides: {
				root: ({ theme }) => ({
					textTransform: "none",
					fontWeight: 600,
					borderColor: theme.vars.palette.divider,
					color: theme.vars.palette.text.secondary,
					backgroundColor: theme.vars.palette.background.paper,
					"&.Mui-selected": {
						backgroundColor: theme.vars.palette.action.selected,
						color: theme.vars.palette.text.primary,
					},
				}),
			},
		},
		MuiTooltip: {
			defaultProps: { arrow: true, enterDelay: 250 },
			styleOverrides: {
				tooltip: { fontSize: 13, lineHeight: 1.45, padding: "6px 10px", maxWidth: 300, backgroundColor: "#18181B" },
				arrow: { color: "#18181B" },
			},
		},
		MuiLink: { defaultProps: { color: "info.main" } },
		MuiMenu: { styleOverrides: { paper: { borderRadius: 10 } } },
		MuiPopover: { styleOverrides: { paper: { borderRadius: 10 } } },
		MuiAlert: { styleOverrides: { root: { borderRadius: 8 } } },
		MuiLinearProgress: {
			styleOverrides: {
				root: ({ theme }) => ({ borderRadius: 4, height: 6, backgroundColor: theme.vars.palette.action.selected }),
				bar: { borderRadius: 4 },
			},
		},
		MuiCheckbox: {
			styleOverrides: { root: ({ theme }) => ({ "&.Mui-checked": { color: theme.vars.palette.text.primary } }) },
		},
	},
});
