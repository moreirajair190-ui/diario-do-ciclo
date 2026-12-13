# Lúnea nas lojas: Google Play e App Store

Guia passo a passo. O que dá para fazer em código **já está feito**. Sobram os passos que pedem a sua conta, pagamento ou verificação de identidade.

## O que já está pronto

| Item | Onde |
|---|---|
| Login com Google (site, Android) | já funcionando em produção |
| Login com a Apple (site, Android e iPhone) | `functions/api/auth/apple-*.js`, `lib/auth.js`. Fica escondido até você configurar as variáveis da Apple. |
| Exclusão de conta que também revoga o acesso à Apple (exigência da Apple) | `functions/api/account.js` + tabela `apple_tokens` (já criada no D1) |
| Projeto iPhone (Capacitor 9) com "Entrar com a Apple" e login Google nativos | `mobile/` (`app.lunea.tdpm`, Info.plist, entitlements, ícone e tela de abertura) |
| Modelo do arquivo de vínculo do Android | `lojas/google-play/assetlinks.modelo.json` |
| Ícones, imagem de destaque e capturas nos tamanhos oficiais | `lojas/google-play/`, `lojas/apple/` |
| Textos das lojas, Data safety, App Privacy e notas para a revisão | `lojas/textos-das-lojas.md` |
| Política de privacidade e termos já citando Google e Apple | `app/privacidade.html`, `app/termos.html` |

## Antes de tudo (vale para as duas lojas)

- [ ] **Contato e controlador.** A política e os termos usam os marcadores `[EMAIL_DE_CONTATO]` e `[NOME_DO_CONTROLADOR]` (seu nome completo ou a razão social). Preencha-os no build, sem editar os arquivos: `$env:LUNEA_EMAIL = "..."; $env:LUNEA_CONTROLADOR = "..."; python build.py`. Enquanto faltarem, o build imprime um AVISO: não publique nem envie para as lojas assim. O e-mail precisa ser lido de verdade: é por ele que chegam pedidos de exclusão de conta e de dados (a política promete resposta em até 15 dias).
- [ ] **Domínio próprio (recomendado, opcional).** Ex.: `lunea.app`. Se trocar de domínio **depois** de publicar, você terá de atualizar Google, Apple, o app iPhone e o vínculo do Android. Então decida antes. Os pontos a atualizar estão marcados com "domínio" neste guia.
- [ ] **Licença do DRSP.** O DRSP é de Endicott, Nee e Harrison (2006). Confirme com os autores ou com a Columbia University se o uso em um app distribuído nas lojas é livre. O C-PASS é um método publicado e pode ser aplicado.
- [ ] **LGPD.** Dados de saúde são dados sensíveis. Antes de liberar o login, o app pede um aceite específico e destacado para guardar os registros na nuvem, e permite excluir tudo (no app, pelo site ou por e-mail). A política nomeia o controlador como encarregado e declara a Cloudflare (operadora, com transferência internacional), o Google Fonts e o script de login do Google. Não há exclusão automática de contas paradas; se quiser prometer um prazo de retenção, primeiro implemente a rotina.

---

## 1. Contas de desenvolvedor (só você pode fazer)

| | Google Play Console | Apple Developer Program |
|---|---|---|
| Custo | **US$ 25, pagamento único** | **US$ 99 por ano** |
| Onde | play.google.com/console/signup | developer.apple.com/programs/enroll (pelo app "Apple Developer" no iPhone é mais rápido) |
| Pessoa física | documento com foto e comprovante de endereço; verificação do telefone | Apple ID com verificação em duas etapas; documento com foto |
| Empresa (CNPJ) | precisa de número **D-U-N-S** (gratuito, pela Dun & Bradstreet, leva de dias a semanas) | também precisa de **D-U-N-S**; o nome da empresa aparece na loja |
| Tempo de aprovação | de horas a alguns dias | de 1 a 2 dias (às vezes mais) |

Na conta pessoal, o seu **nome aparece como desenvolvedor** na loja. Com CNPJ aparece o nome da empresa.

---

## 2. Ligar o "Entrar com a Apple" (depois de ter a conta Apple)

Em developer.apple.com → **Certificates, Identifiers & Profiles**:

1. **Identifiers → + → App IDs → App.** Description: `Lunea`. Bundle ID (Explicit): `app.lunea.tdpm`. Marque **Sign In with Apple**. Salve.
2. **Identifiers → + → Services IDs.** Description: `Lunea Web`. Identifier: `app.lunea.tdpm.web`. Salve, abra de novo, marque **Sign In with Apple → Configure**:
   - Primary App ID: `app.lunea.tdpm`
   - Domains: `lunea-7uk.pages.dev` (domínio: troque se tiver o seu)
   - Return URLs: `https://lunea-7uk.pages.dev/api/auth/apple-redirect`
3. **Keys → +.** Nome `Lunea Sign in`, marque **Sign In with Apple → Configure → App ID `app.lunea.tdpm`**. Baixe o arquivo **`AuthKey_XXXXXXXXXX.p8`**. Ele só pode ser baixado **uma vez**, então guarde em local seguro. Anote o **Key ID**.
4. O **Team ID** fica em **Membership details** (10 letras/números).

Depois, na pasta do projeto:

1. Em `wrangler.toml`, descomente e preencha `APPLE_CLIENT_ID`, `APPLE_BUNDLE_ID`, `APPLE_TEAM_ID` e `APPLE_KEY_ID`.
2. Guarde a chave como segredo. Cole o conteúdo inteiro do `.p8` quando for pedido:
   ```powershell
   npx.cmd -y wrangler@latest pages secret put APPLE_PRIVATE_KEY --project-name lunea
   ```
3. Publique:
   ```powershell
   python build.py
   ```
   ```powershell
   npx.cmd -y wrangler@latest pages deploy --project-name lunea --branch main --commit-dirty=true
   ```

Pronto: o botão preto **"Continuar com a Apple"** aparece sozinho no app (Mais → Conta e no fim do cadastro inicial).

---

## 3. Android: Google Play (TWA pelo PWABuilder)

O app Android é uma **TWA (Trusted Web Activity)**: abre o Lúnea em tela cheia usando o Chrome do aparelho. Os logins com Google e Apple funcionam igual ao site, e as atualizações chegam quando você publica o site, sem mandar versão nova para a loja.

1. Acesse **pwabuilder.com**, cole `https://lunea-7uk.pages.dev` → **Package for stores → Android → Generate**. Opções:
   - Package ID: `app.lunea.tdpm`
   - App name: `Lúnea` · Launcher name: `Lúnea`
   - Version: `1.0.0` · Version code: `1`
   - Signing key: **Create new** (o PWABuilder cria a chave)
2. Baixe o .zip. Dentro dele estão o **`.aab`** (o que vai para a loja), a **chave de assinatura (`signing.keystore`) e as senhas (`signing-key-info.txt`)**. **Guarde esses dois com muito cuidado**: sem eles você não consegue atualizar o app.
3. Na Play Console: **Criar app** → nome Lúnea, idioma pt-BR, App, Gratuito.
4. Preencha **Painel → Configurar o app** com as respostas de `lojas/textos-das-lojas.md` (privacidade, anúncios, acesso, classificação, público-alvo, Data safety, apps de saúde, exclusão de conta).
5. **Teste → Teste fechado** → crie a faixa, envie o `.aab`, adicione testadores (e-mails ou um Grupo do Google).
6. **Vínculo do site com o app** (tira a barra do navegador):
   - Play Console → **Testar e lançar → Integridade do app → Assinatura de apps** → copie a **impressão digital SHA-256 da chave de assinatura do app**.
   - Copie `lojas/google-play/assetlinks.modelo.json` para `app/.well-known/assetlinks.json`, cole essa impressão e também a SHA-256 da chave de upload (está no `signing-key-info.txt` ou no assetlinks que o PWABuilder gerou).
   - Rode `python build.py` e publique o site. Confira se abre: `https://lunea-7uk.pages.dev/.well-known/assetlinks.json`.
7. **Regra das contas pessoais novas:** antes de publicar em produção, o Google exige **teste fechado com pelo menos 12 testadores ativos por 14 dias seguidos**. Depois disso aparece o botão **Solicitar acesso à produção**, com um questionário curto sobre o teste.
8. Produção → enviar para revisão. A primeira revisão costuma levar **de 1 a 7 dias**.

---

## 4. iPhone: App Store (Capacitor)

A Apple **não aceita** um app que só abre um site (diretriz 4.2). Por isso o Lúnea iOS é um app Capacitor com **login nativo da Apple e do Google**, funciona offline depois da primeira abertura e tem ícone e tela de abertura próprios.

### 4.1 Login Google no iPhone (uma vez)
O Google bloqueia login dentro de app sem o SDK nativo. Crie o cliente iOS:
1. console.cloud.google.com → projeto `lunea-516801` → **Google Auth Platform → Clientes → Criar cliente → iOS**. Bundle ID: `app.lunea.tdpm`.
2. Copie o **ID do cliente** e o **esquema de URL do iOS** (`com.googleusercontent.apps....`).
3. Em `wrangler.toml`, descomente `GOOGLE_IOS_CLIENT_ID` com o ID e publique o site.
4. Em `mobile/ios/App/App/Info.plist`, troque `com.googleusercontent.apps.TROCAR-PELO-CLIENTE-IOS` pelo esquema.

### 4.2 Compilar: precisa de macOS com Xcode
Escolha uma das opções:
- **Mac próprio ou emprestado** (Xcode é gratuito na Mac App Store), ou
- **Mac na nuvem**: Codemagic (tem plano gratuito e suporta Capacitor), MacinCloud ou similar.

No Mac, dentro da pasta `mobile/`:
```bash
npm install
npx cap sync ios
npx cap open ios
```
No Xcode:
1. Clique no projeto **App** → aba **Signing & Capabilities** → **Team**: escolha a sua conta. Confira se a capability **Sign in with Apple** aparece (o arquivo de permissões já está no projeto).
2. Teste no simulador ou no seu iPhone (▶).
3. **Product → Archive → Distribute App → App Store Connect → Upload.**

### 4.3 App Store Connect
1. appstoreconnect.apple.com → **Apps → + → Novo app**: iOS, nome Lúnea, idioma Português (Brasil), Bundle ID `app.lunea.tdpm`, SKU `lunea-ios`.
2. Preencha a página com `lojas/textos-das-lojas.md`, envie as capturas de `lojas/apple/capturas-6.9/` e preencha **Privacidade do app**.
3. **TestFlight** (opcional, recomendado): teste com até 10.000 pessoas por link antes de lançar.
4. Escolha o build enviado → **Enviar para revisão**. A revisão costuma levar **de 24 a 48 horas**.

---

## 5. Como funciona a revisão (validação)

**Google Play**
- A revisão é feita em parte por sistemas automáticos e em parte por pessoas. Eles verificam as políticas, a política de privacidade, o Data safety, as permissões e o funcionamento básico.
- Apps de saúde preenchem uma **declaração de apps de saúde**. Apps que afirmam diagnosticar podem ser enquadrados como dispositivo médico, por isso o Lúnea sempre diz que **não faz diagnóstico**.
- Se recusarem, chega um e-mail com o motivo. Você corrige e reenvia.

**Apple**
- Revisão humana a cada versão. Os pontos que mais derrubam apps como o Lúnea:
  - **4.2 Funcionalidade mínima**: "é só um site". Já está mitigado (login nativo, funciona offline depois da primeira abertura com internet, recursos de app).
  - **5.1.1(v) Exclusão de conta**: se há criação de conta, precisa haver exclusão dentro do app. ✔ já existe e pede à Apple a revogação do token.
  - **4.8 Serviços de login**: quem oferece login com Google precisa oferecer uma opção como "Entrar com a Apple". ✔
  - **1.4.1 Saúde**: não prometer diagnóstico e citar a metodologia. ✔ (texto das notas de revisão já preparado)
  - **2.1 Completude**: nada de botões quebrados ou textos provisórios. Preencha o e-mail de contato e o nome do controlador (variáveis `LUNEA_EMAIL` e `LUNEA_CONTROLADOR` no build)!
- Se recusarem, você responde pelo Resolution Center ou corrige e envia de novo.

**Atualizações depois de publicado**
- Como os dois apps carregam o site, **mudanças no conteúdo do app chegam pelo deploy normal do site**, sem nova revisão.
- Só é preciso mandar uma versão nova para a loja quando mudar algo nativo: ícone, nome, plugins, permissões ou a versão do Capacitor. A Apple pede que mudanças grandes de funcionalidade também passem pela revisão. Não transforme o app em outra coisa sem enviar versão nova.

---

## 6. Pagamentos e dinheiro

- **App gratuito, sem vendas** (o caso do Lúnea hoje): você só paga as contas de desenvolvedor (US$ 25 uma vez + US$ 99/ano). As lojas não cobram mais nada.
- **Se um dia vender algo dentro do app** (assinatura premium, por exemplo), em regra é obrigatório usar o sistema de compras da loja (Google Play Billing / Apple In-App Purchase):
  - A loja fica com **15%** (programas para pequenos desenvolvedores, até US$ 1 milhão por ano; na Apple é preciso se inscrever no *App Store Small Business Program*) ou **30%** acima disso. Assinaturas no Google pagam 15%.
  - Você precisa preencher dados bancários e fiscais nas duas contas (Apple: *Agreements, Tax, and Banking*; Google: *Perfil de pagamentos*). Recebe em reais, por transferência mensal.
  - No Brasil, há discussões regulatórias sobre pagamentos alternativos. Confira as regras vigentes antes de montar a cobrança.
- **Cobrar fora do app** (por exemplo, para uma clínica ou universidade, por contrato) não passa pelas lojas, desde que o app não venda nem direcione para compra por dentro dele.

---

## 7. Se trocar de domínio (checklist)
1. Cloudflare Pages → Custom domains.
2. Google Cloud → cliente Web: origem + `https://NOVO/api/auth/google-redirect`.
3. Apple → Services ID: domínio + Return URL `https://NOVO/api/auth/apple-redirect`.
4. `mobile/capacitor.config.json` (`server.url`), `mobile/www/*.html` e `WKAppBoundDomains` no Info.plist → nova versão na App Store.
5. Gere o pacote Android de novo no PWABuilder com a nova URL (mesma chave de assinatura!) e coloque o `assetlinks.json` no novo domínio.
