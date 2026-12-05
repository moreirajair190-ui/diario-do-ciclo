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
Abra http://localhost:8080. Para testar no celular na mesma rede Wi-Fi, use o IP do computador (para instalar como app e usar offline é preciso HTTPS — publique em GitHub Pages, Netlify, Cloudflare Pages etc.).

Testes do algoritmo:
```powershell
cd app
node --test tests/
```

## Publicação
- Site: https://moreirajair190-ui.github.io/diario-do-ciclo/ (GitHub Pages, branch `main`, raiz)
- Repositório: https://github.com/moreirajair190-ui/diario-do-ciclo
- O repositório recebe a versão "plana" da pasta `../site` (todos os arquivos na raiz, caminhos `css/`, `js/` e `icons/` removidos). Para atualizar: gere `site` de novo a partir de `app`, copie para um clone do repositório e faça commit/push.

## Privacidade
Todos os dados ficam no `localStorage` do aparelho. Nada é enviado a servidores.

## Próximos passos sugeridos
1. **Licença do DRSP**: o instrumento é de Endicott & Harrison (Columbia). Antes de distribuir em lojas/uso comercial, confirmar permissão de uso.
2. **Lojas (App Store / Google Play)**: empacotar com Capacitor (`npx cap add ios/android`) e usar `@capacitor/local-notifications` para lembretes diários reais (o PWA só mostra lembrete ao abrir o app).
3. Validação com usuárias e com a equipe clínica; revisão por comitê de ética se for usado em pesquisa.
4. Verificar no INPI a disponibilidade da marca "Lúnea" antes de divulgar.
