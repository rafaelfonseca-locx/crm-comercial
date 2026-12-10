/**
 * Gera as imagens do tour de primeiro acesso (public/tour/*.jpg) e as posições dos destaques
 * (src/components/ui/tour/tour-shots.json) a partir do app rodando com dados fictícios.
 *
 * Como usar (só quando as telas mudarem):
 *   1. Banco local vazio + seed com exemplos:
 *        npm run comercial:db:deploy
 *        npm run comercial:db:seed -- --admin email@locx.com.br "Nome" --exemplos
 *   2. npm run dev:comercial
 *   3. Em outro terminal, com o Playwright disponível (npx playwright install chromium):
 *        TOUR_EMAIL=email@locx.com.br TOUR_PASSWORD=... node apps/comercial-web/scripts/tour-screenshots.mjs
 *
 * Nunca rode contra o banco de produção: as imagens vão para o repositório.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const WEB = process.env.TOUR_WEB_URL ?? "http://localhost:5174";
const API = process.env.TOUR_API_URL ?? "http://localhost:3334";
const OUT_DIR = resolve(here, "../public/tour");
const MANIFEST = resolve(here, "../src/components/ui/tour/tour-shots.json");
const VIEWPORT = { width: 1440, height: 900 };

const email = process.env.TOUR_EMAIL;
const password = process.env.TOUR_PASSWORD;
if (!email || !password) {
	console.error("Defina TOUR_EMAIL e TOUR_PASSWORD (usuário do banco de testes).");
	process.exit(1);
}

/** Caixa que envolve todos os elementos (para destacar um grupo de cards). */
async function union(...locators) {
	const boxes = (await Promise.all(locators.map((l) => l.boundingBox()))).filter(Boolean);
	if (!boxes.length) return null;
	const x = Math.min(...boxes.map((b) => b.x));
	const y = Math.min(...boxes.map((b) => b.y));
	const right = Math.max(...boxes.map((b) => b.x + b.width));
	const bottom = Math.max(...boxes.map((b) => b.y + b.height));
	return { x, y, width: right - x, height: bottom - y };
}
const paper = (page, text) =>
	page.getByText(text, { exact: false }).first().locator("xpath=ancestor::*[contains(@class,'MuiPaper-root')][1]");
const column = (page, label) =>
	page
		.locator("[data-stage-column]")
		.filter({ has: page.getByText(label, { exact: true }) })
		.first();

/** Uma imagem por passo do tour. `hotspot` devolve a área destacada; `drag`, o destino da animação de arrastar. */
const SHOTS = [
	{
		id: "inicio",
		path: "/",
		hotspot: (p) => union(paper(p, "Reuniões de hoje ("), paper(p, "Parados além do prazo da etapa")),
	},
	{
		id: "novo-negocio",
		path: "/",
		before: (p) => p.getByRole("navigation").getByRole("button", { name: "Novo negócio" }).click(),
		hotspot: (p) => p.locator(".MuiDialog-paper").first().boundingBox(),
	},
	{
		id: "funil",
		path: "/funil",
		hotspot: (p) => column(p, "Apresentação").locator("[data-cy^=deal-card]").first().boundingBox(),
		drag: (p) => column(p, "Envio de proposta").boundingBox(),
	},
	{
		id: "negocio",
		path: "/funil",
		before: async (p) => {
			await column(p, "Envio de proposta").locator("[data-cy^=deal-card]").first().click();
			await p.waitForURL(/negocios\/\d+/);
		},
		hotspot: (p) =>
			p.getByRole("tablist").first().locator("xpath=ancestor::*[contains(@class,'MuiPaper-root')][1]").boundingBox(),
	},
	{ id: "agenda", path: "/agenda", hotspot: (p) => paper(p, "Atrasadas").boundingBox() },
	{
		id: "negocios",
		path: "/negocios",
		before: async (p) => {
			const boxes = p.locator("tbody input[type=checkbox]");
			await boxes.nth(0).check();
			await boxes.nth(1).check();
		},
		hotspot: (p) => p.getByText("selecionado", { exact: false }).first().locator("xpath=..").boundingBox(),
	},
	{ id: "prospeccao", path: "/prospeccao", hotspot: (p) => paper(p, "Escolas Exemplo").boundingBox() },
	{ id: "contratos", path: "/contratos", hotspot: (p) => p.locator("[data-contract-column]").nth(1).boundingBox() },
	{ id: "carteira", path: "/carteira", hotspot: (p) => p.locator("tbody tr").first().boundingBox() },
	{ id: "visoes", path: "/visoes", hotspot: (p) => paper(p, "Total:").boundingBox() },
	{ id: "metas", path: "/metas", hotspot: (p) => p.locator("main .MuiPaper-root").first().boundingBox() },
];

const pct = (box) =>
	box && {
		x: +((box.x / VIEWPORT.width) * 100).toFixed(2),
		y: +((box.y / VIEWPORT.height) * 100).toFixed(2),
		w: +((box.width / VIEWPORT.width) * 100).toFixed(2),
		h: +((box.height / VIEWPORT.height) * 100).toFixed(2),
	};

const login = await fetch(`${API}/api/auth/login`, {
	method: "POST",
	headers: { "content-type": "application/json" },
	body: JSON.stringify({ email, password }),
});
if (!login.ok) throw new Error(`Login falhou (${login.status})`);
const token = (await login.json()).data.token;
const userId = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).sub;

await mkdir(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, colorScheme: "light" });
await context.addInitScript(
	([t, id]) => {
		localStorage.setItem("locx-comercial-token", t);
		localStorage.setItem("comercial:tourSeen", JSON.stringify({ [id]: true }));
		localStorage.setItem("comercialLayoutPrefs", JSON.stringify({ collapsed: false }));
	},
	[token, userId],
);
const page = await context.newPage();
const manifest = {};
for (const shot of SHOTS) {
	await page.goto(WEB + shot.path);
	await page.waitForLoadState("networkidle");
	await page.waitForTimeout(600);
	if (shot.before) {
		await shot.before(page);
		await page.waitForTimeout(800);
	}
	const hotspot = pct(await shot.hotspot(page).catch(() => null));
	const drag = shot.drag ? pct(await shot.drag(page).catch(() => null)) : undefined;
	await page.mouse.move(0, 0);
	await page.screenshot({ path: `${OUT_DIR}/${shot.id}.jpg`, type: "jpeg", quality: 82 });
	manifest[shot.id] = { hotspot, ...(drag && { drag }) };
	console.info(`${shot.id}: ${hotspot ? "ok" : "sem destaque"}`);
}
await browser.close();
await writeFile(MANIFEST, `${JSON.stringify(manifest, null, "\t")}\n`);
console.info(`Imagens em ${OUT_DIR}`);
