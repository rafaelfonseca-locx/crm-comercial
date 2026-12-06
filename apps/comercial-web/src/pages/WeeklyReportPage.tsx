import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { SimpleSelect } from "@/features/deals/components";
import { useAuth } from "@/hooks/useAuth";
import { useGetWeeklyReportQuery } from "@/store/api/contractsApi";
import { useGetUsersQuery } from "@/store/api/endpoints";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { ClipboardList } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

/** O mesmo relatório que vai por e-mail toda segunda (T21), para consultar a qualquer momento. */
export function WeeklyReportPage() {
	const { isManager } = useAuth();
	const [userId, setUserId] = useState<string | null>(null);
	const { data: users } = useGetUsersQuery(undefined, { skip: !isManager });
	const { data, isLoading, isFetching } = useGetWeeklyReportQuery({ userId: userId ?? undefined });
	const report = data?.data;
	const toPath = (href?: string) => (href ? new URL(href).pathname + new URL(href).search : null);

	return (
		<PageSimple
			header={
				<PageHeader>
					<PageTitle title="Relatório semanal" icon={<ClipboardList size={18} />} subInfo={report?.title} />
					{isManager && (
						<SimpleSelect
							label="Pessoa"
							value={userId}
							onChange={setUserId}
							options={(users?.data ?? []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))}
							emptyLabel="Eu"
							className="w-56"
							fullWidth={false}
						/>
					)}
				</PageHeader>
			}
			content={
				isLoading || isFetching || !report ? (
					<LoadingContent />
				) : (
					<div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
						{report.sections.map((section) => (
							<Paper key={section.title} variant="outlined" className="p-4 space-y-2">
								<Typography variant="subtitle2" className="font-bold">
									{section.title}
								</Typography>
								{section.items.length === 0 && (
									<Typography variant="body2" color="text.secondary">
										{section.empty}
									</Typography>
								)}
								<div className="divide-y divide-gray-500/15">
									{section.items.map((item, i) => {
										const path = toPath(item.href);
										return (
											<div key={`${item.label}-${i}`} className="py-1.5 text-sm flex justify-between gap-3">
												{path ? (
													<Link to={path} className="hover:underline font-medium break-words min-w-0">
														{item.label}
													</Link>
												) : (
													<span className="font-medium">{item.label}</span>
												)}
												<span className="opacity-70 text-right shrink-0">{item.detail}</span>
											</div>
										);
									})}
								</div>
							</Paper>
						))}
					</div>
				)
			}
		/>
	);
}
