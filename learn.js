// Conteúdo psicoeducativo — baseado na apresentação "TDPM e exacerbação pré-menstrual dos
// transtornos psiquiátricos" (A. Cantilino) e em Henz et al., RBGO 2018.

export const LEARN_HTML = `
<div class="card article">
  <h2>O que é o TDPM?</h2>
  <p>O <strong>Transtorno Disfórico Pré-Menstrual (TDPM)</strong> é uma condição em que sintomas emocionais intensos aparecem na semana antes da menstruação, melhoram nos primeiros dias do fluxo e ficam mínimos ou ausentes na semana seguinte. Ele está no DSM-5-TR, o manual diagnóstico da Associação Americana de Psiquiatria.</p>
  <p>Ele é diferente da <strong>síndrome pré-menstrual (SPM)</strong>, que é mais comum e geralmente menos incapacitante, e da <strong>exacerbação pré-menstrual</strong>, quando um transtorno já existente (como depressão ou ansiedade) piora antes da menstruação, mas não desaparece depois dela.</p>
</div>

<div class="card article">
  <h2>Critérios do DSM-5-TR</h2>
  <p><strong>A. Padrão temporal</strong> — na maioria dos ciclos do último ano, os sintomas:</p>
  <ul>
    <li>estão presentes na última semana antes da menstruação;</li>
    <li>começam a melhorar nos primeiros dias após o início do fluxo;</li>
    <li>tornam-se mínimos ou ausentes na semana pós-menstrual.</li>
  </ul>
  <p><strong>B. Pelo menos um sintoma afetivo central:</strong></p>
  <ul>
    <li>labilidade afetiva acentuada (oscilações de humor, choro súbito, sensibilidade à rejeição);</li>
    <li>irritabilidade ou raiva acentuadas, ou mais conflitos com as pessoas;</li>
    <li>humor deprimido acentuado, desesperança ou pensamentos autodepreciativos;</li>
    <li>ansiedade ou tensão acentuadas, sensação de estar “no limite”.</li>
  </ul>
  <p><strong>C. Sintomas adicionais até completar pelo menos cinco:</strong> menos interesse nas atividades, dificuldade de concentração, cansaço ou falta de energia, mudança do apetite ou desejo por alimentos, insônia ou sono excessivo, sensação de sobrecarga ou perda de controle, e sintomas físicos (seios doloridos, inchaço, dores musculares ou nas articulações). Os sintomas físicos contam como <em>um único item</em>, mesmo que sejam vários, e não são obrigatórios.</p>
  <p><strong>D.</strong> Sofrimento ou interferência significativa no trabalho, nos estudos, na vida social ou nos relacionamentos.</p>
  <p><strong>E.</strong> Não é apenas a piora de outro transtorno (mas pode coexistir com outros, se o padrão do TDPM for demonstrado de forma independente).</p>
  <p><strong>F. Confirmação prospectiva:</strong> avaliações diárias durante pelo menos <strong>dois ciclos sintomáticos</strong>. Antes disso, o diagnóstico é considerado provisório.</p>
  <p class="ref">American Psychiatric Association. DSM-5-TR. Washington, DC: APA; 2022.</p>
</div>

<div class="card article">
  <h2>Por que registrar todos os dias?</h2>
  <p>A memória do “mês passado” costuma superestimar ou subestimar os sintomas. Num estudo brasileiro com 127 mulheres, o questionário retrospectivo PSST classificou <strong>34,6%</strong> como TDPM, enquanto o registro diário (DRSP) por dois ciclos confirmou apenas <strong>3,9%</strong>. O PSST serve como triagem, mas o diagnóstico deve ser confirmado pelo registro diário.</p>
  <p>O mesmo estudo mostrou a principal dificuldade: mais da metade das participantes abandonou o diário em papel antes de completar dois ciclos, pelo tempo gasto. Este aplicativo tenta tornar esse registro rápido — leva cerca de 1 minuto por dia.</p>
  <table class="data" style="margin:10px 0">
    <thead><tr><th>Tipo de avaliação</th><th class="num">Prevalência de TDPM</th></tr></thead>
    <tbody>
      <tr><td>Diagnóstico provisório, sem registro prospectivo</td><td class="num">7,7%</td></tr>
      <tr><td>Confirmado prospectivamente (vários tipos de amostra)</td><td class="num">3,2%</td></tr>
      <tr><td>Confirmado em amostras comunitárias</td><td class="num">1,6%</td></tr>
    </tbody>
  </table>
  <p class="ref">Henz A et al. Rev Bras Ginecol Obstet. 2018;40(1):20–25. · Reilly TJ et al. J Affect Disord. 2024;349:534–540 (44 estudos, 50.659 participantes).</p>
</div>

<div class="card article">
  <h2>Como o app analisa seus registros (C-PASS)</h2>
  <p>Usamos o <strong>DRSP</strong> (Registro Diário da Intensidade dos Problemas, de Endicott e colaboradores) e o sistema de pontuação <strong>C-PASS</strong>, que padroniza o diagnóstico do DSM-5 a partir do registro diário. Para cada sintoma, em cada ciclo, compara-se a <strong>semana pré-menstrual</strong> (dias −7 a −1) com a <strong>semana pós-menstrual</strong> (dias 4 a 10, sendo o dia 1 o início do fluxo):</p>
  <ul>
    <li><strong>Gravidade:</strong> nota máxima pré-menstrual ≥ 4 (média);</li>
    <li><strong>Duração:</strong> pelo menos 2 dias pré-menstruais com nota ≥ 4;</li>
    <li><strong>Elevação relativa:</strong> a média pré-menstrual supera a pós-menstrual em ≥ 30% da faixa da escala que você usa;</li>
    <li><strong>Remissão:</strong> nenhuma nota acima de 3 (leve) na semana pós-menstrual.</li>
  </ul>
  <p>Um ciclo é compatível com TDPM quando 5 ou mais domínios cumprem esses critérios, incluindo pelo menos 1 emocional central. É preciso que isso aconteça em pelo menos 2 ciclos.</p>
  <p class="ref">Eisenlohr-Moul TA et al. Am J Psychiatry. 2017;174(1):51–59. · Endicott J, Nee J, Harrison W. Arch Womens Ment Health. 2006;9(1):41–49.</p>
</div>

<div class="card article">
  <h2>Por que isso acontece?</h2>
  <p>Os hormônios oscilam de forma parecida em quase todas as mulheres — o que muda é a <strong>sensibilidade do cérebro a essas oscilações</strong>. Uma hipótese central envolve a <strong>alopregnanolona</strong>, um metabólito da progesterona que atua nos receptores GABA-A, ligados à regulação da ansiedade e do estresse.</p>
  <p>Estudos de neuroimagem em TDPM mostram, na fase lútea, maior reatividade da amígdala e da ínsula a estímulos negativos e menor recrutamento de regiões pré-frontais envolvidas na regulação emocional. O sofrimento também se relaciona à história, aos vínculos e às condições de vida de cada mulher.</p>
  <p class="ref">Monteiro DC et al. J Psychiatr Res. 2024;175:205–210. · Gao Q et al. Front Psychiatry. 2023;14:1140796. · Bixo M et al. Br J Psychiatry. 2026;229(1):92–100.</p>
</div>

<div class="card article">
  <h2>Tratamentos com evidência</h2>
  <p>Converse com seu médico ou sua médica — <strong>não se automedique</strong>. Em linhas gerais:</p>
  <ul>
    <li><strong>Primeira linha:</strong> antidepressivos ISRS (podem ser usados de forma contínua ou apenas na fase lútea) e o anticoncepcional etinilestradiol 20 µg + drospirenona 3 mg em esquema 24/4.</li>
    <li><strong>Psicoterapia:</strong> terapia cognitivo-comportamental (individual, em grupo, pela internet ou baseada em mindfulness) tem resultados favoráveis.</li>
    <li><strong>Casos graves e refratários:</strong> agonistas do GnRH, com reposição hormonal (add-back) e acompanhamento especializado.</li>
    <li><strong>Outras opções</strong> (adjuvantes, fitoterápicos, suplementos, estimulação magnética) têm evidência mais limitada.</li>
    <li><strong>Em pesquisa, ainda não indicados:</strong> dutasterida e sepranolona.</li>
  </ul>
  <p>Seu registro diário também ajuda a acompanhar a resposta ao tratamento ao longo dos ciclos.</p>
  <p class="ref">Carlini SV et al. Int J Womens Health. 2022;14:1783–1801. · Naheed B et al. Cochrane 2025;CD011330. · Modzelewski S et al. Front Psychiatry. 2024;15:1363875.</p>
</div>

<div class="card article crisis">
  <h2>Quando procurar ajuda imediatamente</h2>
  <p>Se você tiver pensamentos de se machucar ou de que não vale a pena viver, procure ajuda agora, mesmo que pense que “vai passar quando a menstruação vier”.</p>
  <p><strong>CVV — 188</strong> (ligação gratuita, 24 horas) ou chat em cvv.org.br · <strong>SAMU — 192</strong> · ou o pronto-socorro mais próximo.</p>
</div>
`;
