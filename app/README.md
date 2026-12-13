# Lúnea — ciclo, humor e TDPM

(antigo "Diário do Ciclo")

Aplicativo de celular (PWA instalável, funciona offline) para registro diário de sintomas ao longo do ciclo menstrual e identificação de padrão compatível com **Transtorno Disfórico Pré-Menstrual (TDPM)**, **SPM/MRMD** ou **exacerbação pré-menstrual (PME)**.

## Base científica

| Elemento | Fonte |
|---|---|
| Itens diários (24) e escala 1–6 | DRSP — Endicott, Nee & Harrison, *Arch Womens Ment Health* 2006; versão em português de Henz et al., *RBGO* 2018 (material suplementar 2) |
| Critérios diagnósticos A–F | DSM-5-TR (APA, 2022) — conforme apresentação de A. Cantilino |
| Algoritmo de análise | C-PASS — Eisenlohr-Moul et al., *Am J Psychiatry* 2017;174:51–59 e planilha oficial (UNC) |
| Necessidade de registro prospectivo | Henz et al. 2018 (PSST superestima TDPM: 34,6% vs 3,9% pelo DRSP); Reilly et al., *J Affect Disord* 2024 |

### Regras do C-PASS implementadas (`js/cpass.js`)
- Semana pré-menstrual = dias −7 a −1; pós-menstrual = dias 4 a 10 (dia 1 = início do fluxo, sem dia 0).
- Por item e por ciclo: máx. pré ≥ 4; ≥ 2 dias pré ≥ 4; (média pré − média pós) / (maior nota da paciente − 1) ≥ 30%; máx. pós ≤ 3.
- Domínio DSM-5 cumpre se algum item dele cumpre (dor de cabeça e itens de prejuízo não contam).
- Ciclo TDPM: ≥ 5 domínios com ≥ 1 central. Ciclo MRMD: ≥ 1 central e < 5. Resultado final exige ≥ 2 ciclos.
- PME: piora pré-menstrual (gravidade, duração e elevação) **sem** remissão pós-menstrual.
- Ciclo analisável: ≥ 4 dias registrados em cada janela.

## Telas
- **Hoje** — anel animado do ciclo, atalhos (fluxo, sintomas, padrões, SOS), cartão **"Hoje no seu ciclo"** (dica da fase, dia em que seus sintomas costumam começar, ovulação estimada, faixa provável da próxima menstruação), faixa da semana, check-in, progresso rumo aos 2 ciclos analisáveis e artigos.
- **Check-in por etapas** (botão + central) — sangramento → "dia tranquilo" ou 5 telas por tema com escala 1–6 por item, "Nada disso hoje", "Completar itens que faltam", fatores do dia (sono, cafeína, estresse, exercício…), anotação, edição a qualquer momento e alerta de crise (CVV 188).
- **Calendário** — menstruação registrada e prevista, ovulação estimada, semanas pré/pós, intensidade emocional por dia, folha do dia e histórico dos ciclos.
- **Padrões** — resultado C-PASS; abas Resumo, Ciclos, Sintomas (ciclos sobrepostos, ranking pré × pós e **fatores × sintomas**) e **Mapa do ciclo** (grupos de sintomas × dias −10 a 12, média ou ciclo a ciclo, toque para ver o valor). Toque/arraste nos gráficos de linha mostra o valor do dia.
- **Caixa SOS** — respiração guiada animada (4-4-6), aterramento 5-4-3-2-1, plano de autocuidado editável e contatos de crise.
- **Mais** — relatório para consulta, tratamentos, Caixa SOS, aprender, ajustes, lembrete, **bloqueio com PIN**, tema claro/escuro, instalar, exportar CSV, backup/restauração.
- Transições de página (View Transitions API), entrada escalonada, gráficos desenhados com animação; respeita "reduzir movimento".

## Como rodar
```powershell
cd app
python -m http.server 8080
```
Abra http://localhost:8080. Para testar no celular na mesma rede Wi-Fi, use o IP do computador (para instalar como app e usar offline é preciso HTTPS; a publicação oficial é no Cloudflare Pages, veja abaixo). Servido assim o app funciona sem a nuvem (não há `/api`); para testar login e sincronização use `wrangler pages dev` (seção Publicação).

Testes (algoritmo C-PASS e autenticação):
```powershell
cd app
node --test tests/
```

## Novidades da v5.3
- **Sincronização mais segura**: cada dia, cada tratamento e os ajustes levam a data da última alteração (`u`); exclusões ficam marcadas em `deleted`, e o servidor recusa (409) um envio feito sobre uma cópia desatualizada, para um aparelho não apagar o que o outro gravou.
- **Aceite destacado** para guardar dados de saúde na nuvem antes de liberar os botões de login; política de privacidade e termos revistos (LGPD).
- **Offline de verdade desde a primeira visita**: o service worker pré-carrega exatamente os arquivos publicados (com `?v=VERSÃO`), inclusive o gerador de PDF; o nome do cache acompanha `VERSION`.
- **Cabeçalhos de segurança** (Content-Security-Policy e HSTS) gerados pelo `build.py`.
- Acessibilidade: avisos lidos por leitor de tela sem reler a tela inteira; links diretos para CVV 188 e SAMU 192.

## Desde a v5.0
- **Relatório em PDF de verdade** (jsPDF, incluso em `js/vendor/`): até 4 páginas A4 — resumo e resultado C-PASS, domínios DSM-5 por ciclo, médias dos itens e mapa do ciclo, notas e espaço para o profissional. No celular abre o menu de compartilhar; no computador baixa o arquivo.
- **Tema claro como padrão**, com botão sol/lua na tela Hoje e opção "Igual ao celular" em Ajustes.
- **Saudação com o nome** ("Boa noite, Ana"); se não houver nome, um cartão pergunta como a pessoa quer ser chamada.
- **Conta Google ou Apple opcional** com cópia dos dados na nuvem (Cloudflare D1), sincronização automática entre aparelhos e exclusão de conta pelo próprio app.

## Arquitetura da nuvem
- Hospedagem: **Cloudflare Pages**, projeto `lunea` → https://lunea-7uk.pages.dev
- API: Pages Functions em `../functions/api/` (código comum em `../lib/auth.js`)
  - `GET /api/config` · `GET /api/me` · `POST /api/logout` · `GET/PUT /api/data` · `DELETE /api/account`
  - Google: `POST /api/auth/google-redirect` (site e Android) · `POST /api/auth/google` (app iPhone, login nativo)
  - Apple: `GET /api/auth/apple-start` e `POST /api/auth/apple-redirect` (site e Android) · `POST /api/auth/apple` (app iPhone, login nativo)
- Banco: **D1** `lunea-db` (tabelas em `../schema.sql`: users, sessions, user_data, apple_tokens)
- Login Google: Google Identity Services; o servidor confere a assinatura do ID token (JWKS do Google), `aud`, `iss`, validade e e-mail verificado. Sessão em cookie HttpOnly/Secure/SameSite=Lax de 60 dias (só o hash SHA-256 do token fica no banco).
- Login Apple ("Entrar com a Apple"): fica escondido até as variáveis `APPLE_*` serem configuradas (veja `../LOJAS.md`). O refresh token da Apple fica em `apple_tokens` só para pedir a revogação do acesso quando a conta é excluída.
- Dados: o app continua *local-first*; a nuvem guarda uma cópia JSON por usuária. Modelo: `{ settings, entries, deleted }`. Na junção (`mergeData` em `js/cloud.js`) vale a alteração mais recente (`u`) de cada dia, tratamento e dos ajustes, respeitando as marcas de exclusão em `deleted`. O PIN nunca sai do aparelho.
- Google Cloud: projeto `lunea-516801`, cliente OAuth "Lunea Web". Ao trocar de domínio, adicione a nova origem em *Origens JavaScript autorizadas* e `https://NOVO-DOMINIO/api/auth/google-redirect` em *URIs de redirecionamento*.

## Publicação
```powershell
python build.py
npx.cmd -y wrangler@latest pages deploy --project-name lunea --branch main --commit-dirty=true
```
(rodar na pasta raiz do projeto; `build.py` gera `site/` a partir de `app/`, adiciona `?v=VERSÃO` aos arquivos e grava o `_headers` com a Content-Security-Policy). Antes de cada versão, aumente só `VERSION` em `js/app.js`: o build grava o nome do cache (`lunea-VERSÃO`) e as URLs do precache em `site/sw.js` (no código-fonte o cache se chama `lunea-dev`).

Contato da política e dos termos: `privacidade.html` e `termos.html` usam os marcadores `[EMAIL_DE_CONTATO]` e `[NOME_DO_CONTROLADOR]`. Defina as variáveis de ambiente antes do build para preenchê-los em `site/` (sem elas o build imprime um AVISO e os marcadores vão para o ar):
```powershell
$env:LUNEA_EMAIL = "contato@seu-dominio"; $env:LUNEA_CONTROLADOR = "Nome completo ou razão social"
python build.py
```

Não vão para `site/`: este README, `package.json`, `tests/` e `icons/maskable.svg`. Ao carregar um recurso de outro domínio (script, fonte, imagem, iframe), inclua a origem na CSP em `build.py`; scripts embutidos no HTML (`<script>` sem `src`, `onclick=`) são bloqueados.

Teste local com a API: `npx.cmd wrangler pages dev site` (http://localhost:8788).

A cópia antiga no GitHub Pages ("Diário do Ciclo", sem nuvem e sem a política atual) deve ser retirada do ar ou redirecionada para o endereço acima.

## Privacidade
Sem login, todos os dados ficam no `localStorage` do aparelho. Com login (Google ou Apple), depois do aceite destacado no app, uma cópia vai para o Cloudflare D1, ligada à conta. Mesmo sem login o app baixa a fonte Manrope do Google Fonts e, nas telas de login, o script do botão do Google; a política declara isso. Política: `privacidade.html`; termos: `termos.html` (marcadores `[EMAIL_DE_CONTATO]` e `[NOME_DO_CONTROLADOR]`, veja Publicação).

## Próximos passos sugeridos
1. **Licença do DRSP**: o instrumento é de Endicott & Harrison (Columbia). Antes de distribuir em lojas/uso comercial, confirmar permissão de uso.
2. **Lojas**: ver `../LOJAS.md`.
3. Validação com usuárias e com a equipe clínica; revisão por comitê de ética se for usado em pesquisa.
4. Verificar no INPI a disponibilidade da marca "Lúnea" antes de divulgar.
