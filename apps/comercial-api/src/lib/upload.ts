import type { Request } from "express";
import { HttpError } from "./http.js";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_TYPES = [
	"application/pdf",
	"application/msword",
	"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"application/vnd.ms-powerpoint",
	"application/vnd.openxmlformats-officedocument.presentationml.presentation",
	"application/vnd.ms-excel",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"image/png",
	"image/jpeg",
];

/** Lê um arquivo enviado como corpo binário, com o nome no cabeçalho x-file-name (codificado). */
export function readUpload(req: Request, fallbackName: string, allowed = DOCUMENT_TYPES) {
	const data = req.body;
	if (!Buffer.isBuffer(data) || data.length === 0) throw new HttpError(400, "Envie o arquivo");
	const mimeType = String(req.headers["content-type"] ?? "").split(";")[0];
	if (!allowed.includes(mimeType))
		throw new HttpError(400, "Envie o arquivo em PDF, Word, Excel, PowerPoint ou imagem");
	const fileName = decodeURIComponent(String(req.headers["x-file-name"] ?? fallbackName)).slice(0, 200);
	return { data, mimeType, fileName, size: data.length };
}
