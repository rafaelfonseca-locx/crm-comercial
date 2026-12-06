import { LocxLogo } from "@/components/layout/AppLayout/Brand";
import { useDealDialogs } from "@/features/deals/DealDialogsProvider";
import { useAuth } from "@/hooks/useAuth";
import { usePersistentState } from "@/hooks/usePersistentState";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { ArrowLeft, ArrowRight, Check, ExternalLink, KanbanSquare, MousePointer2, Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { type Box as Rect, TOUR_SHOTS, TOUR_STEPS, type TourStep } from "./tour/steps";

const STORAGE_KEY = "comercial:tourSeen";
const shotUrl = (id: string) => `/tour/${id}.jpg`;

/** Pré-carrega os prints para a troca de passo não piscar. */
function usePreloadShots(steps: TourStep[]) {
	useEffect(() => {
		for (const step of steps) {
			if (!step.shot) continue;
			const img = new Image();
			img.src = shotUrl(step.shot);
		}
	}, [steps]);
}

/** Janela de navegador com o print da tela, zoom suave no destaque e, no funil, a animação de arrastar. */
function ScreenPreview({ step }: { step: TourStep }) {
	if (!step.shot) return null;
	const { hotspot, drag } = TOUR_SHOTS[step.shot];
	const center = hotspot ? { x: hotspot.x + hotspot.w / 2, y: hotspot.y + hotspot.h / 2 } : { x: 50, y: 50 };
	// Quanto menor o destaque, mais perto a câmera chega (sem cortar o contexto)
	const zoom = hotspot ? Math.min(1.45, Math.max(1, 55 / Math.max(hotspot.w, hotspot.h * 1.6))) : 1;
	const pathname = step.to ?? "/";
	return (
		<Box
			className="tour-frame rounded-xl overflow-hidden border shadow-xl"
			sx={{ bgcolor: "background.paper", borderColor: "divider" }}
			aria-hidden
		>
			<Box className="flex items-center gap-1.5 h-7 px-3 border-b" sx={{ bgcolor: "surface.column" }}>
				<span className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
				<span className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
				<span className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
				<Box
					className="ml-3 flex-1 max-w-72 h-4.5 rounded px-2 text-[10px] leading-[18px] truncate"
					sx={{ bgcolor: "background.paper", color: "text.secondary" }}
				>
					comercial.locxre.com{pathname === "/" ? "" : pathname}
				</Box>
			</Box>
			<div className="relative overflow-hidden" style={{ aspectRatio: "1440 / 900" }}>
				<div
					key={step.id}
					className="tour-zoom absolute inset-0"
					style={
						{
							"--tour-zoom": zoom,
							transformOrigin: `${center.x}% ${center.y}%`,
						} as React.CSSProperties
					}
				>
					<img src={shotUrl(step.shot)} alt="" className="block w-full h-full object-cover" draggable={false} />
					{hotspot && <Spotlight box={hotspot} />}
					{hotspot && drag && <DragDemo from={hotspot} to={drag} />}
				</div>
			</div>
		</Box>
	);
}

function Spotlight({ box }: { box: Rect }) {
	return (
		<div
			className="tour-spotlight absolute rounded-lg pointer-events-none"
			style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }}
		/>
	);
}

/** Card fantasma + cursor indo da coluna atual para a próxima, em loop. */
function DragDemo({ from, to }: { from: Rect; to: Rect }) {
	const style = {
		left: `${from.x}%`,
		top: `${from.y}%`,
		width: `${from.w}%`,
		height: `${from.h}%`,
		"--tour-dx": `${((to.x + to.w / 2 - (from.x + from.w / 2)) / from.w) * 100}%`,
		"--tour-dy": `${((to.y + 4 - from.y) / from.h) * 100}%`,
	} as React.CSSProperties;
	return (
		<div className="tour-drag absolute pointer-events-none" style={style}>
			<div className="tour-drag-card absolute inset-0 rounded-md" />
			<MousePointer2
				className="tour-drag-cursor absolute left-1/2 top-1/2"
				size={18}
				fill="#111"
				stroke="#fff"
				strokeWidth={1.5}
			/>
		</div>
	);
}

/** Capa: três telas reais flutuando atrás do logo. */
function WelcomeHero() {
	return (
		<Box
			className="relative overflow-hidden rounded-xl"
			sx={{ aspectRatio: "1440 / 930", background: "linear-gradient(135deg, #FFE066 0%, #FFCC00 55%, #F2B705 100%)" }}
			aria-hidden
		>
			{(["funil", "inicio", "carteira"] as const).map((id, index) => (
				<img
					key={id}
					src={shotUrl(id)}
					alt=""
					className={`tour-float tour-float-${index} absolute w-[62%] rounded-lg shadow-2xl border border-black/10`}
					draggable={false}
				/>
			))}
			<div className="tour-hero-badge absolute left-1/2 top-1/2 flex items-center gap-2 whitespace-nowrap rounded-2xl bg-white px-5 py-3 shadow-2xl">
				<LocxLogo height={26} />
			</div>
		</Box>
	);
}

/** Último passo: atalhos para começar de verdade. */
function FinalActions({ onCreate, onPipeline }: { onCreate: () => void; onPipeline: () => void }) {
	const items = [
		{ icon: Plus, title: "Cadastrar meu primeiro negócio", onClick: onCreate },
		{ icon: KanbanSquare, title: "Abrir o funil", onClick: onPipeline },
	];
	return (
		<div className="grid gap-2 mt-4">
			{items.map(({ icon: Icon, title, onClick }, index) => (
				<ButtonBase
					key={title}
					onClick={onClick}
					className="tour-in flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left justify-start"
					sx={{
						borderColor: "divider",
						animationDelay: `${120 + index * 80}ms`,
						"&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
					}}
				>
					<Box
						className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0"
						sx={{ bgcolor: "primary.main", color: "primary.contrastText" }}
					>
						<Icon size={16} />
					</Box>
					<Typography variant="body2" className="font-semibold flex-1">
						{title}
					</Typography>
					<ArrowRight size={16} />
				</ButtonBase>
			))}
		</div>
	);
}

/**
 * Tour de primeiro acesso: aparece uma vez por pessoa (reabre pelo menu do usuário).
 * Cada passo mostra o print real da tela com o ponto principal destacado.
 */
export function WelcomeTour() {
	const { user, isManager } = useAuth();
	const navigate = useNavigate();
	const { openCreateDeal } = useDealDialogs();
	const theme = useTheme();
	const phone = useMediaQuery(theme.breakpoints.down("sm"));
	const [seen, setSeen] = usePersistentState<Record<string, boolean>>(STORAGE_KEY, {});
	const [index, setIndex] = useState(0);
	const [direction, setDirection] = useState<1 | -1>(1);
	const steps = useMemo(() => TOUR_STEPS.filter((s) => !s.managerOnly || isManager), [isManager]);
	const open = !!user && !seen[user.id];
	usePreloadShots(open ? steps : []);

	const finish = useCallback(() => {
		if (user) setSeen({ ...seen, [user.id]: true });
	}, [user, seen, setSeen]);
	const go = useCallback(
		(next: number) => {
			if (next < 0 || next >= steps.length) return;
			setDirection(next > index ? 1 : -1);
			setIndex(next);
		},
		[index, steps.length],
	);

	useEffect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "ArrowRight") go(index + 1);
			if (e.key === "ArrowLeft") go(index - 1);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open, go, index]);

	if (!open) return null;
	const step = steps[index];
	const first = index === 0;
	const last = index === steps.length - 1;
	const Icon = step.icon;
	const leaveTo = (to: string) => {
		finish();
		navigate(to);
	};

	return (
		<Dialog
			open
			onClose={finish}
			fullScreen={phone}
			fullWidth
			maxWidth="lg"
			aria-labelledby="tour-title"
			slotProps={{ paper: { sx: { overflow: "hidden", maxWidth: 1080 } } }}
		>
			{/* Progresso: um segmento por passo, clicável */}
			<div className="flex gap-1 px-4 pt-3" role="tablist" aria-label="Passos do tour">
				{steps.map((s, i) => (
					<ButtonBase
						key={s.id}
						role="tab"
						aria-selected={i === index}
						aria-label={s.label}
						title={s.label}
						onClick={() => go(i)}
						className="flex-1 h-4 flex items-center"
					>
						<Box
							className="w-full h-1 rounded-full transition-colors duration-300"
							sx={{ bgcolor: i <= index ? "primary.main" : "action.selected" }}
						/>
					</ButtonBase>
				))}
			</div>
			<IconButton
				aria-label="Fechar o tour"
				onClick={finish}
				size="small"
				className="!absolute right-2 top-6 z-10"
				sx={{ bgcolor: "background.paper" }}
			>
				<X size={18} />
			</IconButton>

			<div className="grid md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-5 md:gap-7 p-4 md:p-6 md:pt-5 flex-1 overflow-y-auto">
				<div key={`media-${step.id}`} className={`tour-in tour-dir-${direction} self-center min-w-0`}>
					{step.shot ? <ScreenPreview step={step} /> : <WelcomeHero />}
				</div>

				<div key={`text-${step.id}`} className={`tour-in tour-dir-${direction} flex flex-col min-w-0`}>
					<div className="flex items-center gap-2 mb-3">
						<Box
							className="flex items-center justify-center w-8 h-8 rounded-lg"
							sx={{ bgcolor: "primary.main", color: "primary.contrastText" }}
						>
							<Icon size={17} />
						</Box>
						<Typography variant="caption" color="text.secondary" className="font-semibold uppercase tracking-wide">
							{first ? "Tour rápido" : `${index} de ${steps.length - 1} · ${step.label}`}
						</Typography>
					</div>
					<Typography id="tour-title" component="h2" className="text-xl md:text-2xl font-bold leading-tight mb-2">
						{first && user ? `Olá, ${user.name.split(" ")[0]}! ${step.title}` : step.title}
					</Typography>
					<Typography variant="body2" color="text.secondary" className="!text-[14px] leading-relaxed">
						{step.body}
					</Typography>
					{step.tips && (
						<ul className="mt-4 space-y-2">
							{step.tips.map((tip, i) => (
								<li
									key={tip}
									className="tour-in flex items-start gap-2 text-[13px]"
									style={{ animationDelay: `${150 + i * 90}ms` }}
								>
									<Box
										component="span"
										className="mt-0.5 flex items-center justify-center w-4 h-4 rounded-full shrink-0"
										sx={{ bgcolor: "rgba(255,204,0,0.25)", color: "text.primary" }}
									>
										<Check size={11} strokeWidth={3} />
									</Box>
									{tip}
								</li>
							))}
						</ul>
					)}
					{last && (
						<FinalActions
							onCreate={() => {
								finish();
								openCreateDeal();
							}}
							onPipeline={() => leaveTo("/funil")}
						/>
					)}

					<div className="flex-1 min-h-4" />
					{step.to && (
						<Button
							variant="text"
							size="small"
							endIcon={<ExternalLink size={14} />}
							onClick={() => leaveTo(step.to ?? "/")}
							className="self-start !px-1 mb-2"
						>
							Abrir esta tela agora
						</Button>
					)}
					<div className="flex items-center gap-2 pt-3 border-t" style={{ borderColor: "var(--mui-palette-divider)" }}>
						{first ? (
							<Button variant="text" color="inherit" onClick={finish}>
								Agora não
							</Button>
						) : (
							<Button variant="outlined" startIcon={<ArrowLeft size={16} />} onClick={() => go(index - 1)}>
								Voltar
							</Button>
						)}
						<div className="flex-1" />
						{last ? (
							<Button onClick={finish}>Começar a usar</Button>
						) : (
							<Button endIcon={<ArrowRight size={16} />} onClick={() => go(index + 1)} autoFocus>
								{first ? "Fazer o tour" : "Próximo"}
							</Button>
						)}
					</div>
				</div>
			</div>
		</Dialog>
	);
}

/** Reabre o tour (usado no menu do usuário). */
export function resetWelcomeTour() {
	localStorage.removeItem(STORAGE_KEY);
	window.location.assign("/");
}
