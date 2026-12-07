/**
 * Exportação dos painéis sem dependências externas:
 * CSV (separador ";" e BOM, abre certo no Excel em português), Excel (.xlsx gerado aqui),
 * imagem PNG (a partir do SVG do gráfico) e PDF (impressão do navegador, "Salvar como PDF").
 */

export type ColumnType = "text" | "number" | "currency" | "percent";
export type ExportColumn = { key: string; label: string; type?: ColumnType };
export type ExportTable = {
	title: string;
	columns: ExportColumn[];
	rows: Record<string, unknown>[];
};

const today = () => new Date().toISOString().slice(0, 10);

/** Nome de arquivo seguro: "funil-de-conversao-2026-12-06". */
export function fileName(title: string) {
	const slug = title
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 60);
	return `${slug || "painel"}-${today()}`;
}

function download(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = name;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ------------------------------------------------------------------ CSV

const csvCell = (value: unknown, type?: ColumnType) => {
	if (value === null || value === undefined) return "";
	if (typeof value === "number") {
		const n = type === "percent" ? value * 100 : value;
		return String(Math.round(n * 100) / 100).replace(".", ",");
	}
	const text = String(value);
	return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv(table: ExportTable) {
	const header = table.columns.map((c) => csvCell(c.type === "percent" ? `${c.label} (%)` : c.label)).join(";");
	const lines = table.rows.map((row) => table.columns.map((c) => csvCell(row[c.key], c.type)).join(";"));
	return [header, ...lines].join("\r\n");
}

export function downloadCsv(table: ExportTable) {
	download(new Blob([`﻿${toCsv(table)}`], { type: "text/csv;charset=utf-8" }), `${fileName(table.title)}.csv`);
}

// ------------------------------------------------------------------ Excel (.xlsx)

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		table[n] = c >>> 0;
	}
	return table;
})();

function crc32(data: Uint8Array) {
	let crc = 0xffffffff;
	for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/** ZIP sem compressão ("store"): suficiente para o .xlsx, que é um ZIP de XMLs. */
export function zip(files: { name: string; content: string }[]) {
	const encoder = new TextEncoder();
	const chunks: Uint8Array[] = [];
	const central: Uint8Array[] = [];
	let offset = 0;
	for (const file of files) {
		const name = encoder.encode(file.name);
		const data = encoder.encode(file.content);
		const crc = crc32(data);
		const local = new Uint8Array(30 + name.length);
		const lv = new DataView(local.buffer);
		lv.setUint32(0, 0x04034b50, true);
		lv.setUint16(4, 20, true);
		lv.setUint16(6, 0x0800, true); // nomes em UTF-8
		lv.setUint16(8, 0, true);
		lv.setUint32(14, crc, true);
		lv.setUint32(18, data.length, true);
		lv.setUint32(22, data.length, true);
		lv.setUint16(26, name.length, true);
		local.set(name, 30);
		const entry = new Uint8Array(46 + name.length);
		const cv = new DataView(entry.buffer);
		cv.setUint32(0, 0x02014b50, true);
		cv.setUint16(4, 20, true);
		cv.setUint16(6, 20, true);
		cv.setUint16(8, 0x0800, true);
		cv.setUint32(16, crc, true);
		cv.setUint32(20, data.length, true);
		cv.setUint32(24, data.length, true);
		cv.setUint16(28, name.length, true);
		cv.setUint32(42, offset, true);
		entry.set(name, 46);
		chunks.push(local, data);
		central.push(entry);
		offset += local.length + data.length;
	}
	const centralSize = central.reduce((a, c) => a + c.length, 0);
	const end = new Uint8Array(22);
	const ev = new DataView(end.buffer);
	ev.setUint32(0, 0x06054b50, true);
	ev.setUint16(8, files.length, true);
	ev.setUint16(10, files.length, true);
	ev.setUint32(12, centralSize, true);
	ev.setUint32(16, offset, true);
	return new Blob([...chunks, ...central, end] as BlobPart[], {
		type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	});
}

const xml = (text: string) =>
	text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		// caracteres de controle não são aceitos no XML
		// biome-ignore lint/suspicious/noControlCharactersInRegex: remoção intencional
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

const columnName = (index: number) => {
	let name = "";
	let n = index + 1;
	while (n > 0) {
		const r = (n - 1) % 26;
		name = String.fromCharCode(65 + r) + name;
		n = Math.floor((n - 1) / 26);
	}
	return name;
};

/** Estilos: 0 normal, 1 cabeçalho em negrito, 2 moeda, 3 percentual, 4 número com 1 casa. */
const STYLE_FOR: Record<ColumnType, number> = { text: 0, number: 4, currency: 2, percent: 3 };

export function toXlsx(table: ExportTable) {
	const cols = table.columns;
	const cell = (ref: string, value: unknown, style: number) => {
		if (value === null || value === undefined || value === "") return "";
		if (typeof value === "number" && Number.isFinite(value)) return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
		return `<c r="${ref}" t="inlineStr" s="${style === 1 ? 1 : 0}"><is><t xml:space="preserve">${xml(String(value))}</t></is></c>`;
	};
	const header = `<row r="1">${cols.map((c, i) => cell(`${columnName(i)}1`, c.label, 1)).join("")}</row>`;
	const body = table.rows
		.map(
			(row, r) =>
				`<row r="${r + 2}">${cols.map((c, i) => cell(`${columnName(i)}${r + 2}`, row[c.key], STYLE_FOR[c.type ?? "text"])).join("")}</row>`,
		)
		.join("");
	const widths = cols
		.map((c, i) => {
			const longest = Math.max(c.label.length, ...table.rows.slice(0, 200).map((r) => String(r[c.key] ?? "").length));
			return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(10, longest + 2))}" customWidth="1"/>`;
		})
		.join("");
	const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${header}${body}</sheetData></worksheet>`;
	const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
	const sheetName = xml(table.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Dados");
	return zip([
		{
			name: "[Content_Types].xml",
			content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
		},
		{
			name: "_rels/.rels",
			content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
		},
		{
			name: "xl/workbook.xml",
			content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
		},
		{
			name: "xl/_rels/workbook.xml.rels",
			content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
		},
		{ name: "xl/worksheets/sheet1.xml", content: sheet },
		{ name: "xl/styles.xml", content: styles },
	]);
}

export function downloadXlsx(table: ExportTable) {
	download(toXlsx(table), `${fileName(table.title)}.xlsx`);
}

// ------------------------------------------------------------------ Imagem e PDF

const STYLE_PROPS = [
	"fill",
	"fill-opacity",
	"stroke",
	"stroke-width",
	"stroke-opacity",
	"stroke-dasharray",
	"opacity",
	"font-size",
	"font-family",
	"font-weight",
	"text-anchor",
	"dominant-baseline",
	"visibility",
	"display",
];

/** Copia o SVG com os estilos calculados embutidos (as classes do tema não vão junto no arquivo). */
function inlineSvg(svg: SVGSVGElement) {
	const clone = svg.cloneNode(true) as SVGSVGElement;
	const source = [svg, ...svg.querySelectorAll("*")];
	const target = [clone, ...clone.querySelectorAll("*")];
	source.forEach((el, i) => {
		const computed = getComputedStyle(el);
		const style = STYLE_PROPS.map((p) => `${p}:${computed.getPropertyValue(p)}`).join(";");
		// Mantém o estilo próprio do elemento (as barras guardam tamanho e posição nele)
		const own = el.getAttribute("style");
		(target[i] as SVGElement).setAttribute("style", own ? `${style};${own}` : style);
	});
	// Recortes com id gerado pelo React (":r1:") não funcionam no arquivo isolado e escondem as barras
	for (const el of clone.querySelectorAll("[clip-path]")) el.removeAttribute("clip-path");
	const { width, height } = svg.getBoundingClientRect();
	clone.setAttribute("width", String(width));
	clone.setAttribute("height", String(height));
	clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	return { markup: new XMLSerializer().serializeToString(clone), width, height };
}

/** Gráficos (SVG) dentro do elemento; o maior é o gráfico principal. */
export function chartSvgs(element: HTMLElement | null) {
	if (!element) return [];
	return [...element.querySelectorAll<SVGSVGElement>("svg")].filter((svg) => {
		const { width, height } = svg.getBoundingClientRect();
		return width > 120 && height > 80;
	});
}

export async function downloadPng(element: HTMLElement | null, title: string, dark: boolean) {
	const svgs = chartSvgs(element);
	if (!svgs.length) throw new Error("Este painel não tem gráfico para salvar como imagem");
	const parts = svgs.map(inlineSvg);
	const scale = 2;
	const pad = 24;
	const titleHeight = 40;
	const width = Math.max(...parts.map((p) => p.width)) + pad * 2;
	const height = parts.reduce((a, p) => a + p.height + 12, 0) + titleHeight + pad;
	const canvas = document.createElement("canvas");
	canvas.width = width * scale;
	canvas.height = height * scale;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Navegador sem suporte a imagem");
	ctx.scale(scale, scale);
	ctx.fillStyle = dark ? "#191919" : "#ffffff";
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = dark ? "#efefef" : "#191919";
	ctx.font = "bold 16px Inter, system-ui, sans-serif";
	ctx.fillText(title, pad, pad + 8);
	let y = titleHeight;
	for (const part of parts) {
		const img = new Image();
		img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(part.markup)}`;
		await img.decode();
		ctx.drawImage(img, pad, y, part.width, part.height);
		y += part.height + 12;
	}
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
	if (blob) download(blob, `${fileName(title)}.png`);
}

const htmlEscape = (text: string) =>
	text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const formatForPrint = (value: unknown, type?: ColumnType) => {
	if (value === null || value === undefined) return "";
	if (typeof value !== "number") return String(value);
	if (type === "currency")
		return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
	if (type === "percent") return value.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 });
	return value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
};

/** Abre a impressão do navegador com o gráfico e a tabela; o usuário escolhe "Salvar como PDF". */
export function printPdf(element: HTMLElement | null, table: ExportTable, subtitle?: string) {
	const charts = chartSvgs(element)
		.map((svg) => inlineSvg(svg).markup)
		.join("");
	const head = table.columns
		.map((c) => `<th class="${c.type && c.type !== "text" ? "n" : ""}">${htmlEscape(c.label)}</th>`)
		.join("");
	const body = table.rows
		.map(
			(row) =>
				`<tr>${table.columns
					.map(
						(c) =>
							`<td class="${c.type && c.type !== "text" ? "n" : ""}">${htmlEscape(formatForPrint(row[c.key], c.type))}</td>`,
					)
					.join("")}</tr>`,
		)
		.join("");
	const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${htmlEscape(table.title)}</title>
<style>
body{font-family:Inter,system-ui,sans-serif;color:#191919;margin:24px}
h1{font-size:18px;margin:0 0 4px}p{color:#666;font-size:12px;margin:0 0 16px}
svg{max-width:100%;height:auto;display:block;margin:0 auto 16px}
table{border-collapse:collapse;width:100%;font-size:11px}th,td{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}
th{background:#f4f4f4}.n{text-align:right}tr{break-inside:avoid}
</style></head><body><h1>${htmlEscape(table.title)}</h1><p>${htmlEscape(subtitle ?? "")} Gerado em ${new Date().toLocaleString("pt-BR")}</p>${charts}<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`;
	const frame = document.createElement("iframe");
	frame.setAttribute("aria-hidden", "true");
	frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
	document.body.appendChild(frame);
	const doc = frame.contentDocument;
	if (!doc || !frame.contentWindow) return;
	doc.open();
	doc.write(html);
	doc.close();
	setTimeout(() => {
		frame.contentWindow?.focus();
		frame.contentWindow?.print();
		setTimeout(() => frame.remove(), 1000);
	}, 250);
}
