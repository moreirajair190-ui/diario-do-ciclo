# Textos e respostas para as lojas — Lúnea

Copie e cole nos formulários da Play Console e do App Store Connect.
Os itens marcados com **[PREENCHER]** dependem de você.

---

## Dados básicos (iguais nas duas lojas)

| Campo | Valor |
|---|---|
| Nome do app | Lúnea |
| Identificador (pacote / Bundle ID) | `app.lunea.tdpm` |
| Categoria | Saúde e fitness (Play) · Saúde e fitness (Apple). Na Apple, categoria secundária: Medicina |
| Preço | Gratuito |
| Idioma principal | Português (Brasil) |
| Política de privacidade | https://lunea-7uk.pages.dev/privacidade.html |
| Termos de uso | https://lunea-7uk.pages.dev/termos.html |
| Exclusão de conta (Play pede este link) | https://lunea-7uk.pages.dev/privacidade.html#exclusao |
| E-mail de suporte | **[PREENCHER]** (o mesmo e-mail vai na variável `LUNEA_EMAIL` do `build.py`, que preenche `[EMAIL_DE_CONTATO]` na política e nos termos; o nome do controlador vai em `LUNEA_CONTROLADOR`) |
| Site / URL de suporte | https://lunea-7uk.pages.dev |

---

## Google Play

**Título (até 30 caracteres):**
Lúnea: ciclo, humor e TDPM

**Descrição curta (até 80 caracteres):**
Registro diário de sintomas (DRSP), análise C-PASS e relatório para a consulta.

**Descrição completa (até 4000 caracteres):**

O Lúnea ajuda você a entender como seu humor e seu corpo mudam ao longo do ciclo menstrual e a descobrir se existe um padrão pré-menstrual.

Todo dia, um check-in rápido com os itens do DRSP (Daily Record of Severity of Problems), o diário de sintomas usado em pesquisas e na prática clínica para investigar o Transtorno Disfórico Pré-Menstrual (TDPM) e a Síndrome Pré-Menstrual (SPM). Depois de pelo menos dois ciclos, o app aplica o método C-PASS e mostra se o seu padrão é compatível com TDPM, com SPM ou com piora pré-menstrual de outra condição.

O QUE O LÚNEA FAZ
• Check-in diário em menos de 1 minuto: humor, sintomas físicos e impacto na rotina
• Registro de menstruação e previsão do próximo ciclo
• Calendário com as fases do ciclo
• Gráficos por ciclo e por grupo de sintomas
• Análise C-PASS automática, explicada em linguagem simples
• Relatório em PDF para levar à consulta
• Exportação em planilha e backup
• Caixa SOS: respiração guiada e técnicas de aterramento para momentos difíceis
• Lembrete diário

PRIVADO POR PADRÃO
Seus registros ficam no seu aparelho. Não pedimos cadastro. Se quiser, entre com Google ou Apple para guardar uma cópia protegida na nuvem e usar em mais de um aparelho. Você pode excluir a conta e todos os dados a qualquer momento. Não vendemos dados e não exibimos anúncios.

IMPORTANTE
O Lúnea organiza o seu autorregistro e não faz diagnóstico. Leve o relatório a um(a) profissional de saúde. Em crise, ligue para o CVV (188) ou o SAMU (192).

**Recursos gráficos** (pasta `lojas/google-play/`):
- Ícone 512×512: `icone-512.png`
- Imagem de destaque 1024×500: `imagem-destaque-1024x500.png`
- Capturas de telefone 1080×1920: `capturas/1-hoje.png` … `7-sos.png`

**Classificação de conteúdo (questionário IARC):** categoria "Utilitário, produtividade, comunicação ou outro"; responder "Não" a violência, sexo, drogas, apostas e compras. Resultado esperado: Livre / 3+.

**Público-alvo:** 18 anos ou mais (não marcar crianças).

**Anúncios:** Não contém anúncios.

**Declaração de apps de saúde:** marcar "Monitoramento de saúde menstrual / saúde da mulher" e "Saúde mental e comportamental". Não é dispositivo médico regulado.

**Segurança dos dados (Data safety):**
- O app coleta ou compartilha dados? **Sim, coleta** (só com login e depois do aceite no app). Compartilha com terceiros? **Não** (a Cloudflare guarda os dados como prestadora de serviço/operadora, o que o formulário não conta como compartilhamento).
- Os dados são criptografados em trânsito? **Sim**.
- A pessoa pode pedir a exclusão? **Sim** (dentro do app, pelo site sem instalar o app e por e-mail; o link acima descreve os três caminhos).
- Tipos coletados (todos **opcionais**, finalidade **Funcionalidade do app** e **Gerenciamento de conta**, sem uso para publicidade):
  - Informações pessoais → **Nome**, **Endereço de e-mail**, **IDs de usuário**
  - Saúde e condicionamento físico → **Informações de saúde**
  - Fotos → não. Localização → não. Contatos → não.

---

## App Store (Apple)

**Nome (até 30):** Lúnea: ciclo, humor e TDPM
**Subtítulo (até 30):** Diário DRSP e análise C-PASS
**Texto promocional (até 170):** Descubra se seus sintomas seguem um padrão pré-menstrual. Check-in diário, análise C-PASS e relatório em PDF para a consulta.
**Palavras-chave (até 100, separadas por vírgula):**
`TDPM,SPM,TPM,ciclo menstrual,humor,DRSP,diário,menstruação,sintomas,saúde mental,pré-menstrual`
**Descrição:** use a mesma descrição completa do Google Play.
**Direitos autorais:** © 2026 **[PREENCHER: seu nome ou empresa]**

**Recursos gráficos** (pasta `lojas/apple/`):
- Ícone 1024×1024 sem transparência: `icone-1024.png` (já está dentro do projeto iOS também)
- Capturas iPhone 6,9" (1290×2796): `capturas-6.9/1-hoje.png` … `7-sos.png`. A Apple reduz automaticamente para os outros tamanhos de iPhone.

**Classificação etária:** responder "Nenhum" para tudo; "Informações médicas ou de tratamento: Pouco frequente/leve" → resultado 12+ (ou o que o formulário indicar). Marcar que o app **não** é destinado a crianças.

**Privacidade do app ("rótulo nutricional"):**
- Dados coletados (só com login), **vinculados à identidade**, **não usados para rastreamento**:
  - Informações de contato → Nome, E-mail — finalidade: Funcionalidade do app
  - Saúde e condicionamento físico → Saúde — finalidade: Funcionalidade do app
  - Identificadores → ID do usuário — finalidade: Funcionalidade do app
- Rastreamento: **Não**.

**Informações para a revisão (App Review):**
- Login: **não é necessário**. Não forneça conta de teste; escreva nas notas:

> O Lúnea funciona sem login. Para ver todos os recursos com dados, na primeira tela toque em "Começar", avance e toque em "Explorar com dados de exemplo". O login (Google ou Apple) é opcional e serve apenas para guardar uma cópia dos registros na nuvem. A exclusão da conta está em Mais → Conta → "Excluir conta e dados da nuvem" e também solicita à Apple a revogação do acesso do app à conta Apple. O app não faz diagnóstico; ele organiza o diário DRSP e aplica o método C-PASS publicado (Eisenlohr-Moul et al., 2017), sempre orientando a avaliação por um profissional.

- Contato para a revisão: **[PREENCHER: nome, telefone, e-mail]**
