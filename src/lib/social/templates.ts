/** Ready structures for a post (2026-12-24): the person fills the brackets. No AI writes here. */
import type { FormatId } from './options';

export type Template = {
  id: string;
  label: string;
  hint: string;
  group: 'cinema' | 'caso';
  format: FormatId;
  hook: string;
  script: string;
  slides?: { title: string; text: string }[];
  caption: string;
  hashtags: string;
};

export const TEMPLATES: Template[] = [
  {
    id: 'final',
    label: 'Qual final te enganou',
    hint: 'Pergunta que todo mundo responde',
    group: 'cinema',
    format: 'curto',
    hook: 'Esse final me enganou até o último minuto',
    script:
      '0 s: a cena mais tensa, sem dizer o nome.\n3 s: “Esse final me enganou até o último minuto.”\n8 s: conte o começo em uma frase.\n18 s: o que todo mundo acha que vai acontecer.\n30 s: “Não é isso.” Corte antes de contar.\n35 s: “Qual final te enganou?”',
    caption: 'Não vou contar o final aqui. Qual filme te enganou até o fim?',
    hashtags: '#filmes #cinema #indicacaodefilme',
  },
  {
    id: 'lista',
    label: 'Lista curta para salvar',
    hint: 'Carrossel que a pessoa guarda',
    group: 'cinema',
    format: 'carrossel',
    hook: '[Número] filmes para [ocasião]',
    script: 'Um filme por slide. Nome grande, uma frase, onde ver.',
    slides: [
      { title: '[Número] filmes para [ocasião]', text: 'Salve para o fim de semana' },
      { title: '[Filme 1]', text: '[Por que ver, em uma frase]' },
      { title: '[Filme 2]', text: '[Por que ver, em uma frase]' },
      { title: '[Filme 3]', text: '[Por que ver, em uma frase]' },
      { title: 'Qual falta aqui?', text: 'Conte nos comentários' },
    ],
    caption: 'Salve para a próxima noite sem ideia. Qual você colocaria na lista?',
    hashtags: '#filmes #oqueassistir #dicadefilme',
  },
  {
    id: 'antes',
    label: 'Antes de assistir',
    hint: 'Para um título da próxima live',
    group: 'cinema',
    format: 'curto',
    hook: 'Três coisas para saber antes de ver [título]',
    script:
      '0 s: “Três coisas para saber antes de ver [título].”\n4 s: a primeira, sem spoiler.\n12 s: a segunda.\n20 s: a terceira, a mais curiosa.\n28 s: “A gente vê ao vivo [dia], às [hora].”',
    caption: 'Sem spoiler. A live é [dia], às [hora].',
    hashtags: '#filmes #curiosidades #twitchbrasil',
  },
  {
    id: 'reacao',
    label: 'Reação da live',
    hint: 'Corte curto, com legenda',
    group: 'cinema',
    format: 'corte',
    hook: 'Olha a cara dela quando [o que acontece]',
    script:
      '0 s: a reação, no susto.\n2 s: volte 10 segundos antes.\n12 s: a cena acontece.\n16 s: a reação inteira.\n25 s: uma frase do chat na tela.',
    caption: 'Quem estava na live lembra. Qual cena te pegou assim?',
    hashtags: '#react #twitchbrasil #filmes',
  },
  {
    id: 'caso-tempo',
    label: 'Caso em ordem',
    hint: 'O que aconteceu, passo a passo',
    group: 'caso',
    format: 'curto',
    hook: '[Nome] saiu de casa às [hora] e [o que aconteceu]',
    script:
      '0 s: a hora e o lugar. Sem música alta.\n5 s: quem é a pessoa, em uma frase.\n12 s: o último momento confirmado.\n22 s: o que a polícia encontrou.\n35 s: o que ainda ninguém explicou.\n45 s: a situação hoje, com a data.\n52 s: onde passar informação.',
    caption:
      '[Resumo em uma frase]\n\nSituação em [data]: [aberto, em julgamento, encerrado].\nFontes: [fonte 1], [fonte 2].\nInformações: Disque Denúncia 181.',
    hashtags: '#casoreal #truecrimebrasil #misterio',
  },
  {
    id: 'caso-pista',
    label: 'A pista que mudou tudo',
    hint: 'Bom para caso resolvido anos depois',
    group: 'caso',
    format: 'curto',
    hook: 'O caso ficou parado por [anos]. Até acharem [a pista]',
    script:
      '0 s: a pista, sem explicar.\n4 s: “Isso ficou guardado por [anos].”\n10 s: o que aconteceu na época.\n22 s: por que o caso parou.\n30 s: como a pista reapareceu.\n42 s: o que mudou depois dela.\n50 s: a situação hoje, com a data.',
    caption: 'Situação em [data]: [situação].\nFontes: [fonte 1], [fonte 2].',
    hashtags: '#casoreal #truecrime #casoresolvido',
  },
  {
    id: 'caso-carrossel',
    label: 'Caso em slides',
    hint: 'Datas e fatos, para ler com calma',
    group: 'caso',
    format: 'carrossel',
    hook: 'O que se sabe sobre o caso [nome]',
    script: 'Um fato por slide, sempre com a data. As fontes no último.',
    slides: [
      { title: 'O caso [nome]', text: '[Cidade], [ano]' },
      { title: '[Data]', text: '[O último momento confirmado]' },
      { title: '[Data]', text: '[O que a investigação encontrou]' },
      { title: 'O que falta explicar', text: '[A pergunta em aberto]' },
      { title: 'Hoje', text: '[A situação, com a data]' },
      { title: 'Fontes', text: '[Fonte 1], [fonte 2]' },
    ],
    caption: 'O que se sabe até [data]. Fontes no último slide.',
    hashtags: '#casoreal #truecrimebrasil',
  },
];

/** First seconds for a case, one for each network. */
export function caseHooks(title: string, open: boolean) {
  return [
    {
      network: 'TikTok',
      time: '45 a 60 s',
      text: `Você precisa prestar atenção na hora: ${title}`,
    },
    {
      network: 'Instagram',
      time: '30 a 45 s, ou carrossel',
      text: `O que se sabe até hoje: ${title}`,
    },
    {
      network: 'YouTube',
      time: '8 a 12 min',
      text: open ? `${title}: o que ainda ninguém explicou` : `${title}: como o caso foi resolvido`,
    },
  ];
}
