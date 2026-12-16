import { WelcomeTour } from "@/components/ui/WelcomeTour";
import { DealDialogsProvider } from "@/features/deals/DealDialogsProvider";
import { ChangePasswordDialog } from "@/features/layout/AccountDialogs";
import { useAuth } from "@/hooks/useAuth";
import { useNotify } from "@/hooks/useNotify";
import { usePersistentState } from "@/hooks/usePersistentState";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import useMediaQuery from "@mui/material/useMediaQuery";
import { Menu as MenuIcon, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Outlet, useSearchParams } from "react-router";
import { LocxLogo } from "./Brand";
import { CommandPalette } from "./CommandPalette";
import { Sidebar } from "./Sidebar";

/** Estrutura do app: barra lateral e conteúdo. */
export function AppLayout() {
	const { user } = useAuth();
	const isDesktop = useMediaQuery((theme) => theme.breakpoints.up("lg"), { noSsr: true });
	const [mobileOpen, setMobileOpen] = useState(false);
	const [prefs, setPrefs] = usePersistentState("comercialLayoutPrefs", { collapsed: false });
	const [searchParams, setSearchParams] = useSearchParams();
	const notify = useNotify();
	const [searchOpen, setSearchOpen] = useState(false);

	// Ctrl/⌘ + K abre a busca de qualquer tela
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setSearchOpen(true);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	// Volta do consentimento do Google
	useEffect(() => {
		const google = searchParams.get("google");
		if (!google) return;
		if (google === "conectado")
			notify.success("Google Agenda conectado. As próximas reuniões já vão para a sua agenda");
		else notify.apiError(null, "Não foi possível conectar o Google. Tente de novo em Preferências");
		searchParams.delete("google");
		setSearchParams(searchParams, { replace: true });
	}, [searchParams, setSearchParams, notify]);

	return (
		<DealDialogsProvider>
			<div className="flex h-full">
				{isDesktop ? (
					<aside className="sticky top-0 h-screen shrink-0">
						<Sidebar
							collapsed={prefs.collapsed}
							onToggleCollapsed={() => setPrefs({ collapsed: !prefs.collapsed })}
							onOpenSearch={() => setSearchOpen(true)}
						/>
					</aside>
				) : (
					<Drawer open={mobileOpen} onClose={() => setMobileOpen(false)}>
						<Sidebar onNavigate={() => setMobileOpen(false)} onOpenSearch={() => setSearchOpen(true)} />
					</Drawer>
				)}
				<div className="flex flex-col flex-1 min-w-0 h-screen overflow-y-auto">
					{!isDesktop && (
						<Box
							component="header"
							className="sticky top-0 z-20 flex items-center gap-2 h-14 px-3 border-b"
							sx={{ bgcolor: "background.paper" }}
						>
							<IconButton onClick={() => setMobileOpen(true)} aria-label="Abrir menu">
								<MenuIcon size={20} strokeWidth={1.75} />
							</IconButton>
							<LocxLogo height={20} />
							<IconButton className="!ml-auto" onClick={() => setSearchOpen(true)} aria-label="Buscar">
								<Search size={20} strokeWidth={1.75} />
							</IconButton>
						</Box>
					)}
					<Box component="main" id="conteudo" className="flex-1" sx={{ bgcolor: "background.default" }}>
						<Outlet />
					</Box>
				</div>
			</div>
			<CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
			<ChangePasswordDialog open={!!user?.mustChangePassword} />
			{!user?.mustChangePassword && <WelcomeTour />}
		</DealDialogsProvider>
	);
}
