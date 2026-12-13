# Lúnea

Aplicativo (PWA instalável, em português do Brasil) para registro diário de sintomas ao longo do ciclo menstrual, com o questionário DRSP e análise pelo método C-PASS, para apoiar a investigação de Transtorno Disfórico Pré-Menstrual (TDPM), SPM e exacerbação pré-menstrual.

> **Aviso.** O Lúnea **não é um dispositivo médico** e não faz diagnóstico, prescrição nem tratamento. Ele organiza o autorregistro e indica se os registros são compatíveis com determinados padrões; a avaliação cabe a um(a) profissional de saúde. Em crise, ligue para o CVV (188) ou o SAMU (192).

## O que há no repositório

| Caminho | Conteúdo |
|---|---|
| `app/` | Código-fonte do app: HTML, CSS e JavaScript puro (módulos ES, sem framework e sem empacotador). `app/js/` tem os módulos, `app/tests/` os testes, `app/sw.js` o service worker. Detalhes em [`app/README.md`](app/README.md). |
| `functions/` | API (Cloudflare Pages Functions) em `functions/api/`: configuração, login com Google e Apple, sessão, dados e exclusão de conta. |
| `lib/` | Código comum da API (`lib/auth.js`: sessão, verificação dos tokens do Google e da Apple). |
| `schema.sql` | Tabelas do banco Cloudflare D1 (usuários, sessões, cópia dos dados, tokens da Apple). |
| `build.py` | Gera `site/` (a versão publicada) a partir de `app/`. |
| `wrangler.toml` | Configuração do Cloudflare Pages e do D1. |
| `mobile/` | Casca nativa para iPhone (Capacitor), com login nativo. |
| `lojas/` e `LOJAS.md` | Ícones, capturas, textos e passo a passo para Google Play e App Store. |
| `site/` | Saída do build. Não é versionada. |

O app é *local-first*: sem login, tudo fica no `localStorage` do aparelho. A conta (Google ou Apple) é opcional e guarda uma cópia dos registros no D1, depois de um aceite específico no app.

## Rodar localmente

Só o app, sem a nuvem (precisa de Python 3):

```powershell
cd app
python -m http.server 8080
```

Abra http://localhost:8080.

Com a API e o banco locais (precisa de Node.js; o `wrangler` é baixado pelo `npx`):

```powershell
python build.py
npx wrangler d1 execute lunea-db --local --file schema.sql
npx wrangler pages dev site
```

Abra http://localhost:8788. O login depende das credenciais configuradas em `wrangler.toml` e das origens autorizadas no Google e na Apple.

## Testes

Precisa de Node.js 18 ou mais novo. Não há dependências para instalar.

```powershell
cd app
node --test tests/
```

## Gerar `site/` e publicar no Cloudflare Pages

1. Aumente `VERSION` em `app/js/app.js`. Não é preciso mexer no service worker: o build grava o nome do cache (`lunea-VERSÃO`) e as URLs do precache.
2. Gere o site, na raiz do repositório. Informe o contato que aparece na política de privacidade e nos termos:

   ```powershell
   $env:LUNEA_EMAIL = "contato@seu-dominio"
   $env:LUNEA_CONTROLADOR = "Nome completo ou razão social"
   python build.py
   ```

   Sem essas variáveis, os marcadores `[EMAIL_DE_CONTATO]` e `[NOME_DO_CONTROLADOR]` ficam em `site/` e o build imprime um AVISO. Não publique nesse estado.
3. Publique:

   ```powershell
   npx wrangler pages deploy --project-name lunea --branch main
   ```

O build:

- achata `css/`, `js/` e `icons/` na raiz de `site/` e acrescenta `?v=VERSÃO` ao CSS e aos módulos, para o aparelho nunca misturar arquivos de versões diferentes;
- deixa de fora documentação, `package.json` e testes;
- grava `site/_headers` com os cabeçalhos de segurança, entre eles a Content-Security-Policy. Ao carregar algo de outro domínio, inclua a origem na CSP em `build.py`. Scripts embutidos no HTML são bloqueados.

Na primeira publicação, crie o banco e as tabelas (`npx wrangler d1 create lunea-db`, depois `npx wrangler d1 execute lunea-db --remote --file schema.sql`) e ajuste o `database_id` em `wrangler.toml`. A configuração do login com a Apple e a publicação nas lojas estão em [`LOJAS.md`](LOJAS.md).

## Base científica

- DRSP: Endicott, Nee e Harrison, *Arch Womens Ment Health*, 2006; versão em português de Henz et al., *RBGO*, 2018.
- C-PASS: Eisenlohr-Moul et al., *Am J Psychiatry*, 2017;174:51-59.
- Critérios diagnósticos: DSM-5-TR (APA, 2022).

Antes de distribuir o app em lojas ou em uso comercial, confirme com os autores a permissão de uso do DRSP.
