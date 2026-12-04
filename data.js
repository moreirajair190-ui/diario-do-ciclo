// Itens do DRSP (Daily Record of Severity of Problems — Endicott, Nee & Harrison, 2006),
// versão em português usada por Henz et al. (Rev Bras Ginecol Obstet 2018; material suplementar 2).
// A numeração 1–24 segue a planilha do C-PASS (Eisenlohr-Moul et al., Am J Psychiatry 2017).

export const SCALE = [
  { v: 1, label: 'Nenhuma' },
  { v: 2, label: 'Mínima' },
  { v: 3, label: 'Leve' },
  { v: 4, label: 'Média' },
  { v: 5, label: 'Forte' },
  { v: 6, label: 'Extrema' },
];

// Domínios de sintomas do DSM-5-TR (critérios B e C do TDPM)
export const DOMAINS = [
  { key: 'lab', name: 'Labilidade afetiva', core: true },
  { key: 'irr', name: 'Irritabilidade / raiva', core: true },
  { key: 'dep', name: 'Humor deprimido', core: true },
  { key: 'anx', name: 'Ansiedade / tensão', core: true },
  { key: 'int', name: 'Menor interesse', core: false },
  { key: 'conc', name: 'Dificuldade de concentração', core: false },
  { key: 'leth', name: 'Letargia / falta de energia', core: false },
  { key: 'app', name: 'Alteração do apetite', core: false },
  { key: 'sleep', name: 'Insônia ou hipersonia', core: false },
  { key: 'over', name: 'Sobrecarga / perda de controle', core: false },
  { key: 'phys', name: 'Sintomas físicos', core: false },
];

export const ITEMS = [
  { id: 1, code: '1a', domain: 'dep', short: 'Tristeza', text: 'Me senti deprimida, triste, “para baixo” ou “de baixo astral”' },
  { id: 2, code: '1b', domain: 'dep', short: 'Arrasada', text: 'Me senti arrasada' },
  { id: 3, code: '1c', domain: 'dep', short: 'Inútil / culpada', text: 'Me senti inútil ou culpada' },
  { id: 4, code: '2', domain: 'anx', short: 'Ansiedade', text: 'Me senti ansiosa, tensa, nervosa ou no limite' },
  { id: 5, code: '3a', domain: 'lab', short: 'Mudanças de humor', text: 'Tive mudanças de humor (ex.: de repente me senti triste ou com vontade de chorar)' },
  { id: 6, code: '3b', domain: 'lab', short: 'Sensível à rejeição', text: 'Estive mais sensível à rejeição ou meus sentimentos foram facilmente feridos' },
  { id: 7, code: '4a', domain: 'irr', short: 'Raiva / irritação', text: 'Senti raiva, me irritei com facilidade' },
  { id: 8, code: '4b', domain: 'irr', short: 'Conflitos', text: 'Tive conflitos ou problemas com as pessoas' },
  { id: 9, code: '5', domain: 'int', short: 'Menos interesse', text: 'Tive menos interesse nas atividades do dia a dia (ex.: trabalho, estudos, amigos, lazer)' },
  { id: 10, code: '6', domain: 'conc', short: 'Concentração', text: 'Tive dificuldade para me concentrar' },
  { id: 11, code: '7', domain: 'leth', short: 'Cansaço', text: 'Me senti mole, cansada ou sem disposição' },
  { id: 12, code: '8a', domain: 'app', short: 'Apetite aumentado', text: 'Meu apetite aumentou ou comi demais' },
  { id: 13, code: '8b', domain: 'app', short: 'Desejo por comidas', text: 'Tive desejo de comer determinadas comidas' },
  { id: 14, code: '9a', domain: 'sleep', short: 'Dormi mais', text: 'Dormi mais, tirei sonecas, tive dificuldade para acordar quando queria' },
  { id: 15, code: '9b', domain: 'sleep', short: 'Insônia', text: 'Tive dificuldade para pegar no sono ou para continuar dormindo' },
  { id: 16, code: '10a', domain: 'over', short: 'Sobrecarregada', text: 'Me senti sobrecarregada ou como se não fosse dar conta' },
  { id: 17, code: '10b', domain: 'over', short: 'Perdi o controle', text: 'Perdi o controle' },
  { id: 18, code: '11a', domain: 'phys', short: 'Seios doloridos', text: 'Fiquei com os seios doloridos' },
  { id: 19, code: '11b', domain: 'phys', short: 'Inchaço', text: 'Meus seios aumentaram, me senti “inchada” ou engordei' },
  { id: 20, code: '11c', domain: null, short: 'Dor de cabeça', text: 'Tive dor de cabeça' }, // não entra nos critérios do DSM-5
  { id: 21, code: '11d', domain: 'phys', short: 'Dor muscular', text: 'Tive dor nas juntas ou nos músculos' },
  { id: 22, code: 'P1', domain: 'impair', short: 'Produtividade', text: 'No trabalho, nos estudos, em casa ou no dia a dia, pelo menos um dos problemas acima causou redução da produtividade ou ineficiência' },
  { id: 23, code: 'P2', domain: 'impair', short: 'Lazer / social', text: 'Pelo menos um dos problemas acima interferiu no meu lazer ou nas minhas atividades sociais (ex.: evitei ou fiz menos)' },
  { id: 24, code: 'P3', domain: 'impair', short: 'Relacionamentos', text: 'Pelo menos um dos problemas acima interferiu no meu relacionamento com as outras pessoas' },
];

export const SECTIONS = [
  { title: 'Humor e emoções', ids: [1, 2, 3, 4, 5, 6, 7, 8] },
  { title: 'Interesse, energia e concentração', ids: [9, 10, 11, 16, 17] },
  { title: 'Apetite e sono', ids: [12, 13, 14, 15] },
  { title: 'Sintomas físicos', ids: [18, 19, 20, 21] },
  { title: 'Impacto no seu dia', ids: [22, 23, 24] },
];

export const SYMPTOM_IDS = ITEMS.filter((i) => i.id <= 21).map((i) => i.id);
export const ALL_IDS = ITEMS.map((i) => i.id);
export const itemById = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const domainByKey = Object.fromEntries(DOMAINS.map((d) => [d.key, d]));
