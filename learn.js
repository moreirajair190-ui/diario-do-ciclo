// Conteúdo psicoeducativo — apresentação "TDPM e exacerbação pré-menstrual dos transtornos
// psiquiátricos" (A. Cantilino) e Henz et al., RBGO 2018.

export const ARTICLES = [
  {
    id: 'tdpm', tag: 'Básico', title: 'O que é o TDPM?', lead: 'Quando a semana antes da menstruação muda tudo.',
    html: `<p>O <strong>Transtorno Disfórico Pré-Menstrual (TDPM)</strong> é uma condição em que sintomas emocionais intensos aparecem na semana antes da menstruação, melhoram nos primeiros dias do fluxo e ficam mínimos ou ausentes na semana seguinte. Está no DSM-5-TR, o manual diagnóstico da Associação Americana de Psiquiatria.</p>
    <p>É diferente da <strong>síndrome pré-menstrual (SPM)</strong>, mais comum e geralmente menos incapacitante, e da <strong>exacerbação pré-menstrual</strong>: quando um transtorno que já existe (como depressão ou ansiedade) piora antes da menstruação, mas não desaparece depois.</p>`,
  },
  {
    id: 'criterios', tag: 'Diagnóstico', title: 'Os critérios do DSM-5-TR', lead: 'O que os profissionais avaliam, item por item.',
    html: `<p><strong>A. Padrão temporal.</strong> Na maioria dos ciclos do último ano, os sintomas estão presentes na última semana antes da menstruação, começam a melhorar nos primeiros dias do fluxo e ficam mínimos ou ausentes na semana pós-menstrual.</p>
    <p><strong>B. Pelo menos um sintoma afetivo central:</strong> labilidade afetiva (oscilações, choro súbito, sensibilidade à rejeição); irritabilidade ou raiva, ou mais conflitos; humor deprimido, desesperança ou autodepreciação; ansiedade ou tensão, sensação de estar “no limite”.</p>
    <p><strong>C. Sintomas adicionais até somar cinco:</strong> menos interesse, dificuldade de concentração, cansaço, mudança do apetite, insônia ou sono excessivo, sensação de sobrecarga, sintomas físicos (contam como um único item e não são obrigatórios).</p>
    <p><strong>D.</strong> Sofrimento ou interferência no trabalho, estudos, vida social ou relacionamentos. <strong>E.</strong> Não é apenas a piora de outro transtorno (mas pode coexistir). <strong>F.</strong> Confirmação com registros diários por pelo menos <strong>dois ciclos</strong>.</p>
    <p class="ref">American Psychiatric Association. DSM-5-TR. Washington, DC: APA; 2022.</p>`,
  },
  {
    id: 'registro', tag: 'Por que registrar', title: 'Por que todo dia — até nos dias bons?', lead: 'A memória engana; o registro diário, não.',
    html: `<p>Num estudo brasileiro com 127 mulheres, um questionário retrospectivo (PSST) classificou <strong>34,6%</strong> como TDPM, mas o registro diário por dois ciclos (DRSP) confirmou apenas <strong>3,9%</strong>. Os dias sem sintomas são justamente o que mostra a diferença entre as fases.</p>
    <div class="stat-row"><div><b>7,7%</b><span>diagnóstico sem registro diário</span></div><div><b>3,2%</b><span>confirmado prospectivamente</span></div><div><b>1,6%</b><span>em amostras comunitárias</span></div></div>
    <p>O mesmo estudo mostrou que mais da metade das participantes abandonou o diário em papel antes de dois ciclos. Por isso o check-in do Lúnea leva menos de 1 minuto.</p>
    <p class="ref">Henz A et al. Rev Bras Ginecol Obstet. 2018;40(1):20–25. · Reilly TJ et al. J Affect Disord. 2024;349:534–540.</p>`,
  },
  {
    id: 'cpass', tag: 'Como funciona', title: 'Como o app analisa seus dados', lead: 'O método C-PASS, passo a passo.',
    html: `<p>Usamos o <strong>DRSP</strong> (Registro Diário da Intensidade dos Problemas) e o sistema de pontuação <strong>C-PASS</strong>. Para cada sintoma, em cada ciclo, comparamos a <strong>semana pré-menstrual</strong> (dias −7 a −1) com a <strong>semana pós-menstrual</strong> (dias 4 a 10, sendo o dia 1 o início do fluxo):</p>
    <ul><li><strong>Intensidade:</strong> chega a 4 (média) ou mais antes da menstruação;</li>
    <li><strong>Duração:</strong> em pelo menos 2 dias;</li>
    <li><strong>Elevação:</strong> a média da semana pré-menstrual supera a da pós-menstrual em pelo menos 30% da faixa da escala que você costuma usar (sua maior nota menos 1);</li>
    <li><strong>Remissão:</strong> nenhuma nota acima de 3 (leve) depois da menstruação.</li></ul>
    <p>Cada sintoma precisa ter nota em pelo menos 2 dias de cada semana, e o ciclo, pelo menos 4 dias registrados em cada uma.</p>
    <p>Um ciclo é compatível com TDPM quando 5 ou mais grupos de sintomas cumprem isso, incluindo pelo menos 1 emocional central, e há <strong>impacto no dia a dia</strong>: pelo menos um dos três itens de prejuízo (trabalho ou estudos, atividades e lazer, relacionamentos) chega a 4 ou mais em 2 dias antes da menstruação. Isso precisa se repetir em pelo menos 2 ciclos e em mais da metade dos ciclos analisados.</p>
    <p>O resultado é um apoio para a consulta e <strong>não substitui o diagnóstico</strong> feito por profissional de saúde.</p>
    <p class="ref">Eisenlohr-Moul TA et al. Am J Psychiatry. 2017;174(1):51–59. · Endicott J et al. Arch Womens Ment Health. 2006;9:41–49.</p>`,
  },
  {
    id: 'cerebro', tag: 'Ciência', title: 'Por que isso acontece?', lead: 'Não são os hormônios — é a sensibilidade a eles.',
    html: `<p>Os hormônios oscilam de forma parecida em quase todas as mulheres. O que muda é a <strong>sensibilidade do cérebro a essas oscilações</strong>. Uma hipótese central envolve a <strong>alopregnanolona</strong>, um derivado da progesterona que atua nos receptores GABA-A, ligados à ansiedade e ao estresse.</p>
    <p>Na fase lútea, estudos de neuroimagem mostram mais reatividade da amígdala e da ínsula e menos recrutamento de áreas pré-frontais de regulação emocional. O sofrimento também se relaciona com a história, os vínculos e as condições de vida de cada mulher.</p>
    <p class="ref">Monteiro DC et al. J Psychiatr Res. 2024;175:205–210. · Gao Q et al. Front Psychiatry. 2023;14:1140796. · Bixo M et al. Br J Psychiatry. 2026;229(1):92–100.</p>`,
  },
  {
    id: 'tratamento', tag: 'Tratamento', title: 'Tratamentos com evidência', lead: 'O que conversar com seu médico.',
    html: `<p>Converse com seu médico ou sua médica — <strong>não se automedique</strong>.</p>
    <ul><li><strong>Primeira linha:</strong> antidepressivos ISRS (contínuos ou só na fase lútea) e o anticoncepcional etinilestradiol 20 µg + drospirenona 3 mg em esquema 24/4.</li>
    <li><strong>Psicoterapia:</strong> terapia cognitivo-comportamental (individual, em grupo, online ou com mindfulness).</li>
    <li><strong>Casos graves e refratários:</strong> agonistas do GnRH com reposição hormonal, com acompanhamento especializado.</li>
    <li><strong>Evidência limitada:</strong> adjuvantes, fitoterápicos, suplementos, estimulação magnética.</li>
    <li><strong>Ainda em pesquisa:</strong> dutasterida e sepranolona.</li></ul>
    <p>Registre seus tratamentos em <em>Mais → Tratamentos</em> para comparar os ciclos antes e depois.</p>
    <p class="ref">Carlini SV et al. Int J Womens Health. 2022;14:1783–1801. · Naheed B et al. Cochrane 2025;CD011330.</p>`,
  },
];

export const CRISIS_HTML = `<p>Se você tiver pensamentos de se machucar ou de que não vale a pena viver, procure ajuda agora — mesmo que pense que “vai passar quando a menstruação vier”.</p>
<p><a class="btn coral block" href="tel:188">Ligar para o CVV · 188</a></p>
<p>Ligação gratuita, 24 horas. <a href="https://cvv.org.br" target="_blank" rel="noopener">Chat do CVV em cvv.org.br</a> · <a href="tel:192"><strong>SAMU 192</strong></a> · ou o pronto-socorro mais próximo.</p>`;
