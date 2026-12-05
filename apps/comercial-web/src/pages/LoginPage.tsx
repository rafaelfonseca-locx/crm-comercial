import { RHFTextField } from "@/components/form/fields";
import { LocxLogo } from "@/components/layout/AppLayout/Brand";
import { getApiErrorMessage } from "@/store/api/apiService";
import { useLoginMutation } from "@/store/api/endpoints";
import { setToken } from "@/store/authSlice";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useForm } from "react-hook-form";
import { Navigate } from "react-router";
import { z } from "zod/v3";

const loginSchema = z.object({
	email: z.string().trim().min(1, "E-mail é obrigatório").email("E-mail inválido"),
	password: z.string().min(1, "Senha é obrigatória"),
});
type LoginSchema = z.infer<typeof loginSchema>;

export function LoginPage() {
	const dispatch = useAppDispatch();
	const token = useAppSelector((s) => s.auth.token);
	const [login, { isLoading, error }] = useLoginMutation();
	const {
		control,
		handleSubmit,
		formState: { errors },
	} = useForm<LoginSchema>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

	if (token) return <Navigate to="/" replace />;

	const handleLogin = async (values: LoginSchema) => {
		try {
			const result = await login(values).unwrap();
			dispatch(setToken(result.data.token));
		} catch {
			// O erro é exibido pelo Alert abaixo
		}
	};

	return (
		<div className="flex min-h-full items-center justify-center p-6">
			<div className="w-full max-w-sm space-y-8">
				<div className="flex justify-center">
					<LocxLogo height={34} />
				</div>
				<form onSubmit={handleSubmit(handleLogin)} className="space-y-5" noValidate>
					<div>
						<Typography component="h1" className="text-2xl font-bold">
							Entrar
						</Typography>
						<Typography variant="body2" color="text.secondary">
							CRM do time comercial (serviços B2B). Use seu e-mail corporativo; no primeiro acesso você cria sua própria
							senha.
						</Typography>
					</div>
					{error && <Alert severity="error">{getApiErrorMessage(error)}</Alert>}
					<RHFTextField
						control={control}
						name="email"
						label="E-mail"
						type="email"
						autoComplete="email"
						autoFocus
						error={!!errors.email}
						helperText={errors.email?.message}
					/>
					<RHFTextField
						control={control}
						name="password"
						label="Senha"
						type="password"
						autoComplete="current-password"
						error={!!errors.password}
						helperText={errors.password?.message}
					/>
					<Button type="submit" fullWidth size="large" loading={isLoading} data-cy="login-submit">
						Entrar
					</Button>
				</form>
			</div>
		</div>
	);
}
