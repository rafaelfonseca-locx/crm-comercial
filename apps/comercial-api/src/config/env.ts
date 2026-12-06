import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
	NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
	PORT: z.coerce.number().default(3334),
	// Banco próprio do CRM comercial (não é o banco do RE Patrimonial)
	DATABASE_URL: z.string().min(1, "DATABASE_URL é obrigatória"),
	JWT_SECRET: z.string().min(8, "JWT_SECRET deve ter pelo menos 8 caracteres"),
	WEB_ORIGIN: z.string().default("http://localhost:5174"),
	PUBLIC_API_URL: z.string().default("http://localhost:3334"),
	// E-mail (SMTP), opcional
	SMTP_HOST: z.string().optional(),
	SMTP_PORT: z.coerce.number().default(587),
	SMTP_SECURE: z.enum(["true", "false"]).default("false"),
	SMTP_USER: z.string().optional(),
	SMTP_PASS: z.string().optional(),
	SMTP_FROM: z.string().default("LocX CRM Comercial <crm@locx.com.br>"),
	// Google (Agenda, Meet e transcrições), opcional
	GOOGLE_CLIENT_ID: z.string().optional(),
	GOOGLE_CLIENT_SECRET: z.string().optional(),
	// App do RD Station Marketing (OAuth), opcional: devolve ao RD a situação de cada negócio
	RD_CLIENT_ID: z.string().optional(),
	RD_CLIENT_SECRET: z.string().optional(),
	// IA para resumir transcrições, pesquisar empresas e sugerir mensagens, opcional
	ANTHROPIC_API_KEY: z.string().optional(),
	// Token do webhook de entrada de leads (site, RD Station). Vazio = entrada desligada
	INBOUND_LEADS_TOKEN: z.string().optional(),
	APP_TIMEZONE: z.string().default("America/Sao_Paulo"),
	// Pasta do front já compilado (dist). Quando definida, a API também entrega o site (versão de teste num só serviço)
	WEB_DIST_DIR: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
	console.error("Variáveis de ambiente inválidas:", parsed.error.flatten().fieldErrors);
	process.exit(1);
}

export const env = parsed.data;

export const webUrl = (path = "") => `${env.WEB_ORIGIN.split(",")[0].trim()}${path}`;
