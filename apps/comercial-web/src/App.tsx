import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { LoadingContent } from "./components/feedback/LoadingContent";
import { MessageSnackbar } from "./components/feedback/MessageSnackbar";
import { AppLayout } from "./components/layout/AppLayout/AppLayout";
import { AskDialogProvider } from "./hooks/useAskDialog";
import { useAuth } from "./hooks/useAuth";
import { AgendaPage } from "./pages/AgendaPage";
import { CompaniesPage } from "./pages/CompaniesPage";
import { CompanyPage } from "./pages/CompanyPage";
import { ContractsPage } from "./pages/ContractsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DealPage } from "./pages/DealPage";
import { DealsPage } from "./pages/DealsPage";
import { EventsPage } from "./pages/EventsPage";
import { GoalsPage } from "./pages/GoalsPage";
import { LoginPage } from "./pages/LoginPage";
import { PartnersPage } from "./pages/PartnersPage";
import { PipelinePage } from "./pages/PipelinePage";
import { PlaybookPage } from "./pages/PlaybookPage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { ProspectsPage } from "./pages/ProspectsPage";
import { ServicesPage } from "./pages/ServicesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TeamPage } from "./pages/TeamPage";
import { ViewsPage } from "./pages/ViewsPage";
import { WeeklyReportPage } from "./pages/WeeklyReportPage";

function ProtectedRoutes() {
	const { token, user, isLoading } = useAuth();
	if (!token) return <Navigate to="/login" replace />;
	if (isLoading || !user) return <LoadingContent />;
	return <AppLayout />;
}

export function App() {
	return (
		<BrowserRouter>
			<AskDialogProvider>
				<Routes>
					<Route path="/login" element={<LoginPage />} />
					<Route element={<ProtectedRoutes />}>
						<Route index element={<DashboardPage />} />
						<Route path="funil" element={<PipelinePage />} />
						<Route path="negocios" element={<DealsPage />} />
						<Route path="negocios/:id" element={<DealPage />} />
						<Route path="empresas" element={<CompaniesPage />} />
						<Route path="empresas/:id" element={<CompanyPage />} />
						<Route path="agenda" element={<AgendaPage />} />
						<Route path="servicos" element={<ServicesPage />} />
						<Route path="metas" element={<GoalsPage />} />
						<Route path="equipe" element={<TeamPage />} />
						<Route path="contratos" element={<ContractsPage />} />
						<Route path="relatorio" element={<WeeklyReportPage />} />
						<Route path="configuracoes" element={<SettingsPage />} />
						<Route path="carteira" element={<PortfolioPage />} />
						<Route path="prospeccao" element={<ProspectsPage />} />
						<Route path="visoes" element={<ViewsPage />} />
						<Route path="eventos" element={<EventsPage />} />
						<Route path="parceiros" element={<PartnersPage />} />
						<Route path="playbook" element={<PlaybookPage />} />
						<Route path="*" element={<Navigate to="/" replace />} />
					</Route>
				</Routes>
				<MessageSnackbar />
			</AskDialogProvider>
		</BrowserRouter>
	);
}
