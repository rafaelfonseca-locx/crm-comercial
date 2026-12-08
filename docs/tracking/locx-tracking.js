/*
 * Tracking LocX: um script só para o site inteiro (Webflow › Site settings › Custom code › Footer).
 *
 * O que faz em toda página:
 * 1. Guarda as UTMs da URL (primeiro e último toque) no navegador por 90 dias.
 * 2. Em todo formulário da página, cria (ou preenche) campos ocultos:
 *    cf_produto   patrimonial | corporativo | conteudo  (decide para qual CRM o lead vai)
 *    utm_source, utm_medium, utm_campaign, utm_content, utm_term  (último toque)
 *    cf_primeira_origem  (utm_source/utm_campaign do primeiro toque)
 *    page  (endereço da página onde o formulário foi enviado)
 *
 * Como o produto é decidido (nesta ordem):
 * a) atributo no formulário: no Webflow, selecione o Form Block › Custom attributes › data-produto = conteudo
 *    (ou patrimonial / corporativo). Use para e-books, calculadoras e exceções.
 * b) regras de endereço abaixo (REGRAS). Página nova que segue o padrão já sai certa.
 * c) se nada bater: PADRAO.
 *
 * Nada de dado pessoal fica guardado: só UTMs e endereços de página.
 */
(function () {
	// Ajuste aqui quando o site mudar. A primeira regra que bater vale.
	var REGRAS = [
		{ produto: "conteudo", padrao: /e-?book|material|calculadora|planilha|webinar|blog/i },
		{ produto: "patrimonial", padrao: /holding|patrimon|re-?patrimonial|familia/i },
		{ produto: "corporativo", padrao: /renegocia|recovery|expansao|laudo|broker|sistema|bi\b|gfi|professional|servicos|empresas/i },
	];
	var PADRAO = "corporativo";

	var CHAVE = "locx_tracking";
	var DIAS = 90;
	var UTMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];

	function ler() {
		try {
			var salvo = JSON.parse(localStorage.getItem(CHAVE) || "null");
			if (salvo && Date.now() - salvo.em < DIAS * 864e5) return salvo;
		} catch (e) {}
		return null;
	}

	function gravar(dados) {
		try {
			localStorage.setItem(CHAVE, JSON.stringify(dados));
		} catch (e) {}
	}

	// 1. UTMs da URL atual
	var params = new URLSearchParams(window.location.search);
	var agora = {};
	var temUtm = false;
	UTMS.forEach(function (k) {
		var v = params.get(k);
		if (v) {
			agora[k] = v.trim().toLowerCase();
			temUtm = true;
		}
	});
	if (!temUtm && document.referrer && document.referrer.indexOf(window.location.hostname) === -1) {
		// Sem UTM, vindo de outro site: registra o site de origem (google, linkedin...) como orgânico
		try {
			var host = new URL(document.referrer).hostname.replace(/^www\./, "").split(".")[0];
			agora = { utm_source: host, utm_medium: "organico" };
			temUtm = true;
		} catch (e) {}
	}
	var salvo = ler();
	var dados = {
		em: Date.now(),
		primeiro: salvo && salvo.primeiro ? salvo.primeiro : temUtm ? agora : null,
		ultimo: temUtm ? agora : salvo ? salvo.ultimo : null,
	};
	gravar(dados);

	function produtoDo(form) {
		var marcado = form.getAttribute("data-produto");
		if (marcado) return marcado.trim().toLowerCase();
		var endereco = window.location.pathname + " " + (form.getAttribute("name") || "") + " " + (form.id || "");
		for (var i = 0; i < REGRAS.length; i++) if (REGRAS[i].padrao.test(endereco)) return REGRAS[i].produto;
		return PADRAO;
	}

	function campo(form, nome, valor) {
		if (valor == null || valor === "") return;
		var input = form.querySelector('input[name="' + nome + '"]');
		if (!input) {
			input = document.createElement("input");
			input.type = "hidden";
			input.name = nome;
			form.appendChild(input);
		}
		if (!input.value || input.type === "hidden") input.value = valor;
	}

	function preencher(form) {
		campo(form, "cf_produto", produtoDo(form));
		var ultimo = dados.ultimo || {};
		UTMS.forEach(function (k) {
			campo(form, k, ultimo[k]);
		});
		if (dados.primeiro) {
			campo(
				form,
				"cf_primeira_origem",
				[dados.primeiro.utm_source, dados.primeiro.utm_campaign].filter(Boolean).join(" / "),
			);
		}
		campo(form, "page", window.location.href.split("?")[0]);
	}

	function todos() {
		var forms = document.querySelectorAll("form");
		for (var i = 0; i < forms.length; i++) preencher(forms[i]);
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", todos);
	else todos();
	// Formulários que aparecem depois (pop-ups, abas): preenche na hora do envio
	document.addEventListener(
		"submit",
		function (e) {
			if (e.target && e.target.tagName === "FORM") preencher(e.target);
		},
		true,
	);
})();
