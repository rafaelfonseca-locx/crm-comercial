import { Dialog, DialogActions, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import Button from "@mui/material/Button";
import MobileStepper from "@mui/material/MobileStepper";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useNavigate } from "react-router";

type Step = { title: string; body: string; to: string; managerOnly?: boolean };

const STEPS: Step[] = [
	{
		title: "Bem-vindo ao CRM comercial da LocX",
		body: "Um card por negócio: empresa + serviço. Aqui ficam o funil, as tarefas, as propostas, os contratos e a carteira de clientes. Este tour leva 1 minuto.",
		to: "/",
	},
	{
		title: "Início",
		body: "Seu painel do dia: meta do mês, previsão, tarefas atrasadas e negócios sem contato. Gestores veem também a visão da equipe e da diretoria. Clique nos números para abrir a lista de negócios.",
		to: "/",
	},
	{
		title: "Funil",
		body: "Arraste o card entre as etapas: Novo lead, Pré-atendimento, Apresentação, Envio de proposta e Contrato. Se faltar algum campo obrigatório, o CRM avisa o que preencher.",
		to: "/funil",
	},
	{
		title: "Negócios",
		body: "A lista completa com filtros. Marque vários para transferir de responsável, colocar em stand by ou mudar o mês previsto de uma vez.",
		to: "/negocios",
	},
	{
		title: "Prospecção",
		body: "A fila do SDR: registre cada tentativa de contato e, quando houver interesse, passe o bastão ao executivo. O negócio nasce no pré-atendimento com o resumo.",
		to: "/prospeccao",
	},
	{
		title: "Contratos",
		body: "Peça a minuta ao jurídico direto do negócio e acompanhe a esteira até a assinatura. O farol avisa o que está parado.",
		to: "/contratos",
	},
	{
		title: "Carteira",
		body: "Clientes ativos com saúde, plano de ação e próximo passo. O CRM lembra aniversários de contatos e de parceria.",
		to: "/carteira",
	},
	{
		title: "Visões",
		body: "Monte seus próprios gráficos (por serviço, etapa, responsável, mês…), salve e compartilhe com o time.",
		to: "/visoes",
	},
];

/** Tour de primeiro acesso: aparece uma vez por pessoa (pode ser reaberto pelo menu do usuário). */
export function WelcomeTour() {
	const { user } = useAuth();
	const navigate = useNavigate();
	const [seen, setSeen] = usePersistentState<Record<string, boolean>>("comercial:tourSeen", {});
	const [step, setStep] = useState(0);
	if (!user || seen[user.id]) return null;
	const finish = () => setSeen({ ...seen, [user.id]: true });
	const go = (index: number) => {
		setStep(index);
		navigate(STEPS[index].to);
	};
	const current = STEPS[step];
	const last = step === STEPS.length - 1;
	return (
		<Dialog
			open
			onClose={finish}
			maxWidth="xs"
			hideBackdrop
			fullScreen={false}
			sx={{ "& .MuiDialog-container": { alignItems: "flex-end" } }}
		>
			<DialogTitle onClose={finish}>{current.title}</DialogTitle>
			<DialogContent>
				<Typography variant="body2">{current.body}</Typography>
			</DialogContent>
			<MobileStepper
				variant="dots"
				steps={STEPS.length}
				position="static"
				activeStep={step}
				backButton={
					<Button size="small" onClick={() => go(step - 1)} disabled={step === 0}>
						Voltar
					</Button>
				}
				nextButton={
					last ? (
						<Button size="small" variant="contained" onClick={finish}>
							Começar
						</Button>
					) : (
						<Button size="small" onClick={() => go(step + 1)}>
							Próximo
						</Button>
					)
				}
			/>
			<DialogActions>
				<Button size="small" onClick={finish}>
					Pular o tour
				</Button>
			</DialogActions>
		</Dialog>
	);
}

/** Reabre o tour (usado no menu do usuário). */
export function resetWelcomeTour() {
	localStorage.removeItem("comercial:tourSeen");
	window.location.assign("/");
}
