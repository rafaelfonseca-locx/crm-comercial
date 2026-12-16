# Contexto do projeto para agentes de IA

Leia antes de qualquer tarefa. Responda ao Rafael em português simples.

## O que é
CRM comercial da LocX para o produto **RE Patrimonial** (gestão de imóveis de holdings e famílias). Usado pelo time comercial (cerca de 7 pessoas: gestores Douglas, Rafael e Isabela; vendedores Cristian, Guilherme, Maria Teresa e Pedro).

Funil de 5 etapas: Novo lead → Pré-atendimento → Reunião → Trial (5 a 7 dias) → Venda (ganho/perdido).

## Repositórios e fluxo de trabalho
Existem dois repositórios:
- **`github.com/rafaelfonseca-locx/crm-comercial`** (privado, do Rafael): onde o desenvolvimento acontece. Trabalhe em branch própria e abra o PR para o **`main` deste repositório**. O Rafael testa localmente e mescla.
- **`github.com/Locx-Dev-s/crm-locx`** (privado, do TI da LocX): versão oficial, de onde sai a produção. Só recebe o que o Rafael já testou. A entrega é um branch `feat/...` enviado para lá e um PR para o **`develop`** (o TI promove `develop` → `main`). Não faça push nem abra PR no repositório do TI sem o Rafael pedir.

Regras para os dois:
- **Títulos de PR e mensagens de commit em Conventional Commits** (`feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`). O CI do TI recusa títulos fora do padrão.
- O CI (`.github/workflows/ci.yml`) roda lint, testes e build. Antes de abrir o PR, valide: `npx biome check apps`, `npx tsc --noEmit -p apps/api`, `npx tsc -b apps/web` e `npm test`.
- Deploy de produção é feito pelo TI ao publicar uma Release no repositório dele (`deploy_prod.yml`). Nunca dispare deploy nem altere `iac/` ou `.github/` sem pedido explícito.
- Para trazer as mudanças do TI para o repositório do Rafael: fazer merge de `Locx-Dev-s/crm-locx` `develop` no `main` do `crm-comercial`.

## Stack
- `apps/web`: React 19, Vite 6, MUI 6, Tailwind 4, Redux Toolkit/RTK Query, React Router 7, React Hook Form + Zod.
- `apps/api`: Node.js 22, Express 5, TypeScript, Zod, JWT, Prisma **6.19** (não atualizar para 7/8) e PostgreSQL.
- Tarefas agendadas (lembretes, resumo diário, transcrições, cadências) rodam **dentro do processo da API**: produção precisa ser instância única.
- Migrações versionadas em `apps/api/prisma/migrations`. Toda mudança de schema gera uma migração nova com timestamp posterior às existentes. Nunca edite migração já publicada.

## CRM do time comercial LocX (segundo app, fases 1 a 4)
Outro produto no mesmo repositório: o CRM que o próprio time comercial da LocX usa para vender serviços B2B (Renegociação, Recovery, Expansão, Laudos e Broker, Sistema, BI, GFI, Professional Services). Escopo e tarefas no Claude Doc "CRM do time comercial LocX: escopo e tarefas".
- `apps/comercial-api` (porta 3334) e `apps/comercial-web` (porta 5174). Mesma stack do CRM RE Patrimonial, mas **banco, usuários e JWT_SECRET separados**. Endereço previsto: `comercial.locxre.com`.
- O Prisma deste app gera o client em `apps/comercial-api/generated/prisma` (ignorado pelo Git) para não colidir com o `@prisma/client` do `apps/api`. Importe tipos por `src/lib/db.ts`.
- Um card por negócio (empresa/CNPJ + serviço). Etapas: Novo lead → Pré-atendimento → Apresentação → Envio de proposta → Contrato; situações Em andamento, Stand by, Ganho, Declinado. Regras de campos obrigatórios em `src/modules/deals/stage-rules.ts`.
- Modelos de preço do catálogo em `src/modules/catalog/pricing.ts`; catálogo inicial em `catalog.defaults.ts` (o seed só cria o que ainda não existe).
- Mudanças no CRM RE Patrimonial (`apps/api`, `apps/web`) não devem afetar este app e vice-versa.
- Rodar localmente: `npm run dev:comercial`. Banco: `npm run comercial:db:deploy` (aplica migrações) e `npm run comercial:db:seed -- --admin email@locx.com.br "Nome"` (cria o primeiro administrador com senha temporária mostrada no terminal; `--exemplos` cria negócios fictícios para teste). Variáveis em `apps/comercial-api/.env` (modelo em `.env.example`).
- Módulos além do funil: contratos e jurídico (pedido de minuta por e-mail, esteira e farol), relatório semanal, carteira de clientes (saúde e próximo passo), prospecção do SDR com passagem de bastão, entrada automática de leads (`POST /api/integrations/leads` com o cabeçalho `x-webhook-token` = `INBOUND_LEADS_TOKEN`), visões personalizadas, cadências de follow-up (`src/modules/cadences`, um toque por vez), trial do Sistema LocX RE, feiras e eventos, parceiros e comissões, playbook com objeções e proposta gerada do modelo do serviço (`src/modules/proposals/proposal-models.ts`, extraído dos modelos .docx).
- RD Station Marketing (`src/modules/rdstation`): app OAuth (`RD_CLIENT_ID`/`RD_CLIENT_SECRET`), conectado em Configurações. Toda mudança de situação ou etapa (inclusive em lote) atualiza o contato no RD: campo `cf_situacao_crm_comercial` (+ `_motivo`, `_servico`; valores em-andamento, nutricao, cliente, declinado), tags `crm-comercial-*` (nutrição x declinado com motivo), funil e eventos de venda/perda. Registro em `IntegrationLog`; falha no RD nunca trava o CRM.
- Abordagem pelo WhatsApp (`src/modules/outreach`): pesquisa da empresa e mensagem com Claude (`ANTHROPIC_API_KEY`, busca na web; só dados da empresa e primeiro nome vão para a IA), link com UTMs, "Abrir no WhatsApp" registra o envio, aceite (opt-in) com data e texto em `Contact.whatsappConsent`; "pediu para sair" bloqueia envios. Fila do OpenBot por CSV (`GET /api/outreach/queue.csv`, importação com simulação). O OpenBot roda no computador do Rafael, fora do código.
- Tracking (`src/modules/inbound/tracking.ts`): a entrada de leads aceita UTMs/página ou o webhook do RD (`{ "leads": [...] }`) e grava `LeadTouch` (primeiro e último toque); conversão repetida no mesmo serviço não duplica o negócio. Convenção de UTMs documentada no topo do arquivo; painel "Origem por campanha".
- Negócio não é apagado: "Excluir" arquiva (`Deal.archivedAt`) e o gestor restaura em Negócios › Ver arquivados. O client do Prisma (`src/lib/prisma.ts`) esconde arquivados de listas e contagens; para vê-los, cite `archivedAt` no filtro.
- Data de fechamento: escolhida ao ganhar (padrão hoje, sem data futura) e corrigível por gestores; metas e painéis usam `wonAt`.
- Importar a planilha CONTROLE COMERCIAL: `npm run comercial:db:import -- planilha.xlsx` (simula) e depois com `--aplicar`. Lê empresas, negócios, contratos, SDR, CLIENTES e FEIRAS E EVENTOS; reimportar não duplica. A planilha tem dados pessoais: nunca no repositório.
- Painéis (Início) seguem a lista de requisitos da gestão: Vendedor (Meu dia, performance x meta), Gestor (funil, esforço, forecast, perdas, origem, higiene, SLA) e Diretoria (receita por tipo e forecast 3/6/12, cobertura, win rate/ciclo, CAC/payback, margem e handoff, concentração, portfólio, reuniões). Cálculos puros e testados em `src/modules/dashboard` (`revenue.ts`, `sla.ts`, `hygiene.ts`, `coverage.ts`, `acquisition.ts`, `concentration.ts`, `portfolio-decision.ts`); rotas novas em `insights.routes.ts`. Receita por tipo sai do modelo de cobrança (`revenueSplit`): success fee é potencial e fica sempre à parte.
- Handoff ao ganhar (`src/modules/handoffs`): escopo, prazo prometido, success fee estimado, condições e responsável pela entrega são pedidos no "Ganho"; a operação registra o realizado no card do negócio. Ganho por contrato assinado avisa o responsável para registrar. Investimentos mensais (`src/modules/investments`, tela em Metas) alimentam CAC e payback; margem prevista fica no serviço. SLA do lead em Configurações. Reunião tem no-show (`Activity.noShow`).
- Tour de primeiro acesso (`src/components/ui/WelcomeTour.tsx`, passos em `src/components/ui/tour/steps.ts`): usa prints reais em `apps/comercial-web/public/tour`. Quando as telas mudarem, regenere com `apps/comercial-web/scripts/tour-screenshots.mjs` (banco local com `--exemplos`, nunca produção).
- Pendente para produção (TI): nova instância da API, novo banco no mesmo RDS, subdomínio `comercial.locxre.com` e URI de callback do Google `https://comercial.locxre.com/api/integrations/google/callback` e, para o RD Station, `https://comercial.locxre.com/api/integrations/rd-station/callback` no app do RD.

## Padrão visual (os dois apps)
- Kit único em `src/components/ui/Panel.tsx` de cada app: `Panel` (cartão com título, `info`, `subtitle`, ações e exportação), indicador (`Kpi` no comercial, `KpiTile`/`Stat` no RE), `Delta` (variação compacta, comercial), `Group` e `Figure` (grupo de cartões com título e número sem borda dentro de cartão, comercial) e `Section` (páginas de configuração). Não crie cartão, indicador ou seção local em módulo novo: use o kit e, se faltar algo, estenda o kit.
- Regra do texto: no cartão ficam título, número e variação. O título precisa se explicar sozinho ("Ganho em dezembro", não "Ganho (R$)" + ícone). O `info` (ícone "i", `InfoTip`) só entra quando a conta não cabe no título (ex.: previsão ponderada, cobertura); frase de motivação ou que repete o título não vira "i". Comparação com período anterior vai no tooltip da variação. Nada de parágrafo cinza solto embaixo de gráfico. Em formulários e configurações, a orientação de preenchimento pode ficar escrita (`Section hint`). Antes de explicar, pergunte se dá para remover.
- Gráficos com `@mui/x-charts` (já instalado; segue o tema claro/escuro e tem tooltip). Não instale outra biblioteca de gráficos. No comercial: `ChartView` para séries e `StackedBars` para barras horizontais empilhadas com clique.

## Produção (mantida pelo TI)
- AWS us-east-1: Elastic Beanstalk single instance (API) + RDS PostgreSQL + S3/CloudFront (front) em **`crm.locxre.com`**. Detalhes em `iac/production/README.md`.
- Variáveis de ambiente ficam no AWS Secrets Manager (`Production/crm-locx/app`), lidas a cada deploy. Modelo comentado em `apps/api/.env.example`.
- Integrações: RD Station (webhook de leads + app OAuth da API, callback `https://crm.locxre.com/api/integrations/rd-station/callback`), Google Agenda/Meet (OAuth por usuário, callback `https://crm.locxre.com/api/integrations/google/callback`), Cal.com (webhook), SMTP e Anthropic (resumo de reuniões, opcional).
- Documentação técnica e de segurança: `docs/TECNICO-E-SEGURANCA.md`.

## Versão de teste online (Render)
- `render.yaml` + `scripts/render-start.sh`: CRM comercial e RE em dois serviços gratuitos do Render, um banco gratuito (schemas `comercial` e `re`), dados fictícios do seed. Login `rafael.fonseca@locx.com.br` com a senha definida em `SEED_PASSWORD` no Render. Não é produção e nunca deve apontar para o banco de produção. O start roda o seed com `--exemplos --historico`: dois anos de histórico fictício (`apps/comercial-api/prisma/demo-history.ts`, 4 executivos e 40 empresas inventados) para os painéis não abrirem vazios; roda uma vez só.

## Ambiente local do Rafael
- Windows + PowerShell, projeto em `C:\Users\Admin\crm-locx`, banco de testes no Neon (`apps\api\.env`).
- Rodar: `npm run dev` (front em http://localhost:5173, API em http://localhost:3333).
- No computador do Rafael, o remote `origin` é o `crm-comercial` e o remote `locx` é o do TI.
- Atualizar: `git pull`, `npm install`, **`npm run db:deploy`**. Não use `npm run db:migrate` no banco de testes: ele detecta diferença e pede para resetar (apaga os dados).
- Comandos úteis: `npm run db:reset-password -- email@locx.com.br` (volta para a senha inicial e obriga a troca), `npm run db:apply-plan -- plano.json [--aplicar]`, `npm run db:migrate-tags -- [--aplicar]`, `npm run db:seed`, `npm run db:import -- arquivo.html`.
- Ao passar comandos para ele: um por bloco, explicando o que cada um faz.

## O que já existe
Leads do RD/Cal.com com rodízio, pipeline Kanban, trials com roteiro, agenda, notificações (sistema e e-mail), Google Agenda/Meet com transcrição e resumo, parceiros (acordo de desconto/remuneração, indicação interna, responsável padrão), campanhas, status "Em nutrição", motivo de perda padronizado e funcionalidades pedidas, cadências por situação e ações em lote, pós-venda (saúde do cliente e cancelamento), Playbook no lead (próximo passo, roteiros, objeções, passagem de bastão), Termos e condições padrão (Gestão › Termos), dashboard com metas, previsão, velocidade e drill-down. Também: lead arquivado em vez de apagado (aba Arquivados; exclusão definitiva só admin), histórico de alterações dos campos, data de fechamento editável, cadência um toque por vez (pular, adiar, mensagem editável, sugestão de troca, próximo passo obrigatório ao responder), travas por etapa (gestor pode mover mesmo assim), mês previsto de fechamento com adiamentos, tempo até o primeiro contato, parado por etapa, propostas por lead e exportação da lista em CSV. Também: Visões e "Meus gráficos" (`src/modules/views`), RD com campo `cf_situacao_crm_re` (+ `_motivo`, `_plano`) e tags `crm-re-*`, horário livre do Google ao marcar reunião e e-mails do Gmail no histórico (escopo opcional, sincroniza a cada 15 min). O funil padrão do RD é do RE: o CRM comercial só grava campo e tags, a menos que o gestor ligue a opção. O processo da API roda no fuso `APP_TIMEZONE`.

## Pendências conhecidas
1. **Condições negociadas por lead** (as propostas por lead já existem e são a base): ajustes sobre o termo padrão, aprovação do gestor quando sair da regra (desconto acima da campanha, pagamento fora do cartão, limite extra, módulo de plano superior, isenção), PDF do aditivo ao Anexo III e situação Rascunho → Aguardando aprovação → Aprovado → Enviado → Assinado.
2. Ranking de objeções no dashboard (o Playbook já registra objeções em `LeadObjection`).
3. Campo "Acessou o trial?" (hoje o dashboard infere pelo roteiro) e contatos múltiplos por lead.
4. Relatório por vendedor e entrada de leads da base fria.
5. Revisar com a gestão o conteúdo inicial do Playbook.
6. Termos: alinhar a descrição dos módulos do Basic com o Anexo III do site; o Anexo III não cita o Enterprise; a régua de inadimplência não é editável. Renovação anual é automática; pagamento preferencial no cartão, outras formas são negociáveis.

## Regras
- Nunca peça nem grave senhas, chaves, tokens ou o conteúdo de `.env` em chat, commits ou documentos.
- Dados pessoais de leads (planilhas de handoff, planos de reunião em JSON) nunca entram no repositório.
- Seja econômico: sem screenshots ou navegador, a menos que o Rafael peça. Leia só os arquivos que vai alterar.
- Planos e preços: Basic R$ 490/mês (anual R$ 392), Pro R$ 1.215 (anual R$ 972), Premium R$ 2.400 (anual R$ 1.920), Enterprise sob consulta. Fonte oficial: Gestão › Termos no CRM e https://www.locx.com.br/holding.
