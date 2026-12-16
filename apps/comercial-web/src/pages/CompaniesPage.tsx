import { LoadingContent } from "@/components/feedback/LoadingContent";
import { PageHeader, PageSimple, PageTitle } from "@/components/layout/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { CompanyDialog } from "@/features/companies/CompanyDialogs";
import { useGetCompaniesQuery } from "@/store/api/endpoints";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Building2, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

export const formatCnpj = (cnpj: string | null) =>
	cnpj ? cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : "Sem CNPJ";

const WIDE = { display: { xs: "none", md: "table-cell" } } as const;

export function CompaniesPage() {
	const navigate = useNavigate();
	const [input, setInput] = useState("");
	const [search, setSearch] = useState("");
	const [creating, setCreating] = useState(false);
	const { data, isLoading } = useGetCompaniesQuery({ search });
	const companies = data?.data ?? [];

	useEffect(() => {
		const timer = setTimeout(() => setSearch(input), 300);
		return () => clearTimeout(timer);
	}, [input]);

	return (
		<>
			{creating && <CompanyDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(`/empresas/${id}`)} />}
			<PageSimple
				header={
					<div className="space-y-3">
						<PageHeader>
							<PageTitle
								title="Empresas"
								icon={<Building2 size={18} />}
								subInfo={`${companies.length} empresa(s) · ${companies.filter((c) => c.isCustomer).length} cliente(s)`}
							/>
							<Button startIcon={<Plus size={16} />} onClick={() => setCreating(true)}>
								Nova empresa
							</Button>
						</PageHeader>
						<TextField
							size="small"
							fullWidth
							placeholder="Nome, razão social, CNPJ ou contato"
							value={input}
							onChange={(e) => setInput(e.target.value)}
							slotProps={{
								input: {
									startAdornment: (
										<InputAdornment position="start">
											<Search size={16} />
										</InputAdornment>
									),
								},
							}}
						/>
					</div>
				}
				content={
					isLoading ? (
						<LoadingContent />
					) : companies.length === 0 ? (
						<EmptyState title="Nenhuma empresa encontrada" description="Confira a grafia ou busque pelo CNPJ." />
					) : (
						<TableContainer component={Paper} variant="outlined">
							<Table size="small">
								<TableHead>
									<TableRow>
										<TableCell>Empresa</TableCell>
										<TableCell sx={WIDE}>CNPJ</TableCell>
										<TableCell sx={WIDE}>Segmento</TableCell>
										<TableCell sx={WIDE}>Contato principal</TableCell>
										<TableCell align="center">Negócios abertos</TableCell>
										<TableCell sx={WIDE}>Carteira</TableCell>
									</TableRow>
								</TableHead>
								<TableBody>
									{companies.map((c) => (
										<TableRow key={c.id} hover className="cursor-pointer" onClick={() => navigate(`/empresas/${c.id}`)}>
											<TableCell>
												<div className="flex items-center gap-2">
													<Typography variant="body2" className="font-semibold">
														{c.name}
													</Typography>
													{c.isCustomer && <Chip size="small" color="success" label="Cliente" />}
													{c.isFranchisee && <Chip size="small" variant="outlined" label="Franqueado" />}
												</div>
											</TableCell>
											<TableCell sx={WIDE}>{formatCnpj(c.cnpj)}</TableCell>
											<TableCell sx={WIDE}>{c.segment ?? "N/A"}</TableCell>
											<TableCell sx={WIDE}>
												{c.primaryContact ? (
													<>
														<div className="text-sm">{c.primaryContact.name}</div>
														<Typography variant="caption" color="text.secondary">
															{c.primaryContact.phone ?? c.primaryContact.email ?? ""}
														</Typography>
													</>
												) : (
													"N/A"
												)}
											</TableCell>
											<TableCell align="center">{c.openDeals}</TableCell>
											<TableCell sx={WIDE}>
												<UserAvatar user={c.owner} size={24} />
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</TableContainer>
					)
				}
			/>
		</>
	);
}
