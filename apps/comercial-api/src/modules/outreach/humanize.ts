/**
 * Tira vícios de texto de IA da mensagem de WhatsApp antes de o vendedor ver.
 * Não inventa nada: só corta abertura de chatbot, frase de efeito e palavras típicas de IA.
 * Preserva o marcador {{link}}, as quebras de linha e o aviso de "sair".
 *
 * Adaptado de server/humanize.mjs do ZapFlow OS (https://github.com/matheusmongarde/zapflow):
 *
 * MIT License
 * Copyright (c) 2026 Matheus Mongarde
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/** Aberturas de chatbot no começo de uma linha ("Claro! Perfeito!"). */
const OPENERS = /^(?:(?:claro|com prazer|perfeito|com certeza|ótima pergunta|otima pergunta)[!.,]?[ \t]*)+/gim;

/** Muletas de introdução no começo de uma linha ("Olha, ...", "Na verdade, ..."). */
const RUNUP = /^(?:olha|vejamos|aqui vai|vamos l[aá]|honestamente|na verdade|o ponto [eé])[,:]?[ \t]+/gim;

/** Frases de efeito e despedidas de chatbot no fim. */
const CLOSERS = [
	/\n?[^\n]*(?:espero (?:que )?isso (?:ajude|tenha ajudado))[^\n]*$/i,
	/[ \t]*(?:simples assim|é isso)[.!]?[ \t]*$/gim,
];

/** Palavras e expressões típicas de IA, trocadas por algo simples. */
const AI_WORDS: [RegExp, string][] = [
	[/\bmergulhar\b/gi, "olhar"],
	[/\bno final do dia,?[ \t]*/gi, ""],
	[/\bno fim das contas,?[ \t]*/gi, ""],
	[/\bem sua ess[eê]ncia,?[ \t]*/gi, ""],
	[/\buma nova forma de\b/gi, "um jeito de"],
	[/\balavancar\b/gi, "aumentar"],
	[/\bpotencializar\b/gi, "melhorar"],
];

/** Primeira letra maiúscula depois de cortar o começo da linha. */
const capitalize = (line: string) =>
	line.replace(/^(\s*)(\p{Ll})/u, (_, space: string, ch: string) => space + ch.toUpperCase());

export function humanizeText(input: string): string {
	let s = (input ?? "").replace(/\r\n/g, "\n");
	if (!s.trim()) return s;

	s = s.replace(OPENERS, "");
	s = s.replace(RUNUP, "");
	for (const re of CLOSERS) s = s.replace(re, "");
	for (const [re, to] of AI_WORDS) s = s.replace(re, to);

	return s
		.split("\n")
		.map((line) =>
			capitalize(
				line
					.replace(/^[,;: \t]+/, "")
					.replace(/[ \t]{2,}/g, " ")
					.replace(/[ \t]+$/, ""),
			),
		)
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}
