/**
 * Guia de Winden, 2ª temporada (2026-12-18): "Dark" (Netflix, 2019) without spoilers. Six months
 * after the first season: 21–27 June 2020, and the same days in 2053, 1921, 1987 and 1954. The
 * viewer is assumed to have watched the whole first season; nothing of the second shows before its
 * episode. Gates follow the official episode synopses and are set late when sources disagree.
 *
 * Facts only (names, places, relations shown on screen); the descriptions are ours. Episode titles
 * are the original German ones.
 */
import {
  type DarkSeason,
  type Era,
  type Person,
  type Place,
  seasonSlots,
  type Slot,
  v,
} from './dark-core';

export const ERAS_S2: { id: Era; from: number }[] = [
  { id: '2020', from: 1 },
  { id: '2053', from: 1 },
  { id: '1921', from: 1 },
  { id: '1987', from: 2 },
  { id: '1954', from: 3 },
];

export const EPISODES_S2 = [
  'Anfänge und Enden',
  'Dunkle Materie',
  'Gespenster',
  'Die Reisenden',
  'Vom Suchen und Finden',
  'Ein unendlicher Kreis',
  'Der weiße Teufel',
  'Enden und Anfänge',
] as const;

export const PLACES_S2: Place[] = [
  {
    id: 'cavernas',
    name: 'Cavernas de Winden',
    x: 520,
    y: 150,
    icon: 'cave',
    eras: {
      '2020': [{ from: 1, text: 'As cavernas na floresta, perto da usina.' }],
      '1921': [{ from: 1, text: 'Na floresta, homens trabalham escavando as cavernas.' }],
    },
  },
  {
    id: 'usina',
    name: 'Usina nuclear',
    x: 800,
    y: 250,
    icon: 'plant',
    eras: {
      '2020': [{ from: 1, text: 'A usina nuclear de Winden, com as torres de resfriamento.' }],
      '1987': [{ from: 2, text: 'A usina, dirigida por Claudia Tiedemann.' }],
      '2053': [{ from: 2, text: 'Onde ficava a usina, agora há uma área isolada e vigiada.' }],
    },
  },
  {
    id: 'escola',
    name: 'Escola de Winden',
    x: 330,
    y: 470,
    icon: 'school',
    eras: { '2020': [{ from: 1, text: 'O colégio da cidade.' }] },
  },
  {
    id: 'delegacia',
    name: 'Delegacia',
    x: 205,
    y: 395,
    icon: 'police',
    eras: {
      '2020': [
        {
          from: 1,
          text: 'A polícia de Winden. Seis meses depois, uma força-tarefa cuida dos desaparecimentos.',
        },
      ],
      '1954': [{ from: 3, text: 'A polícia de Winden em 1954.' }],
    },
  },
  {
    id: 'hotel',
    name: 'Waldhotel Winden',
    x: 230,
    y: 175,
    icon: 'hotel',
    eras: { '2020': [{ from: 2, text: 'O hotel de Regina, onde o forasteiro se hospedou.' }] },
  },
  {
    id: 'casa-kahnwald',
    name: 'Casa dos Kahnwald',
    x: 120,
    y: 300,
    icon: 'house',
    eras: {
      '2020': [{ from: 1, text: 'Onde mora Hannah.' }],
      '2053': [{ from: 1, text: 'A antiga casa dos Kahnwald, abandonada.' }],
    },
  },
  {
    id: 'casa-nielsen',
    name: 'Casa dos Nielsen',
    x: 470,
    y: 545,
    icon: 'house',
    eras: { '2020': [{ from: 1, text: 'Onde Katharina mora com Magnus e Martha.' }] },
  },
  {
    id: 'casa-doppler',
    name: 'Casa dos Doppler',
    x: 110,
    y: 520,
    icon: 'house',
    eras: { '2020': [{ from: 1, text: 'Onde moram Charlotte, Peter e as duas filhas.' }] },
  },
  {
    id: 'casa-tiedemann',
    name: 'Casa dos Tiedemann',
    x: 640,
    y: 470,
    icon: 'house',
    eras: { '2020': [{ from: 1, text: 'Onde moram Regina, Aleksander e Bartosz.' }] },
  },
  {
    id: 'igreja',
    name: 'Igreja de Winden',
    x: 430,
    y: 375,
    icon: 'church',
    eras: {
      '1921': [{ from: 1, text: 'A igreja da cidade.' }],
      '1954': [{ from: 3, text: 'A mesma igreja, 33 anos depois.' }],
    },
  },
  {
    id: 'clinica',
    name: 'Clínica psiquiátrica',
    x: 360,
    y: 300,
    icon: 'care',
    eras: { '1987': [{ from: 2, text: 'Uma clínica psiquiátrica, na beira da floresta.' }] },
  },
  {
    id: 'relojoaria',
    name: 'Relojoaria',
    x: 560,
    y: 380,
    icon: 'clock',
    eras: {
      '1987': [{ from: 3, text: 'A oficina de H. G. Tannhaus, o relojoeiro.' }],
      '2020': [{ from: 5, text: 'A antiga oficina do relojoeiro.' }],
    },
  },
  {
    id: 'bunker',
    name: 'Bunker',
    x: 660,
    y: 150,
    icon: 'bunker',
    eras: { '2020': [{ from: 4, text: 'Um bunker escondido na floresta.' }] },
  },
];

export const PEOPLE_S2: Person[] = [
  // ── Kahnwald ──
  {
    id: 'jonas',
    name: 'Jonas Kahnwald',
    family: 'kahnwald',
    versions: [
      v('2053', 1, 'Jonas, preso numa Winden quase toda destruída.', ['casa-kahnwald']),
      v('1921', 4, 'Jonas vai parar em 1921 e é acolhido por uma família da cidade.'),
    ],
  },
  {
    id: 'hannah',
    name: 'Hannah Kahnwald',
    family: 'kahnwald',
    versions: [
      v('2020', 1, 'Mãe de Jonas. Seis meses depois, continua sem notícias dele.', [
        'casa-kahnwald',
      ]),
      v('1987', 2, 'Hannah adulta, levada até 1987 pelo forasteiro.'),
      v('1954', 7, 'Hannah viaja até 1954 para ver Ulrich.', ['delegacia']),
    ],
  },
  {
    id: 'mikkel',
    name: 'Mikkel Nielsen',
    family: 'nielsen',
    versions: [v('1987', 2, 'Mikkel, criado por Ines com o nome de Michael.')],
  },
  {
    id: 'ines',
    name: 'Ines Kahnwald',
    family: 'kahnwald',
    versions: [v('1987', 2, 'Ines, enfermeira, que cria o menino Michael.')],
  },
  // ── Nielsen ──
  {
    id: 'katharina',
    name: 'Katharina Nielsen',
    family: 'nielsen',
    versions: [
      v('2020', 1, 'Diretora do colégio. Ulrich e Mikkel continuam desaparecidos.', [
        'escola',
        'casa-nielsen',
      ]),
    ],
  },
  {
    id: 'ulrich',
    name: 'Ulrich Nielsen',
    family: 'nielsen',
    versions: [
      v('1987', 2, 'Ulrich, já velho, internado numa clínica psiquiátrica.', ['clinica']),
      v('1954', 7, 'Ulrich, preso em 1954.', ['delegacia']),
    ],
  },
  {
    id: 'magnus',
    name: 'Magnus Nielsen',
    family: 'nielsen',
    versions: [v('2020', 1, 'O filho mais velho dos Nielsen.', ['escola', 'casa-nielsen'])],
  },
  {
    id: 'martha',
    name: 'Martha Nielsen',
    family: 'nielsen',
    versions: [v('2020', 1, 'Filha dos Nielsen.', ['escola', 'casa-nielsen'])],
  },
  {
    id: 'tronte',
    name: 'Tronte Nielsen',
    family: 'nielsen',
    versions: [v('1954', 3, 'Tronte ainda menino.')],
  },
  {
    id: 'agnes',
    name: 'Agnes Nielsen',
    family: 'nielsen',
    versions: [
      v('1954', 3, 'Mãe do pequeno Tronte.'),
      v('1921', 4, 'Agnes ainda menina. A família dela acolhe Jonas.'),
    ],
  },
  // ── Doppler ──
  {
    id: 'charlotte',
    name: 'Charlotte Doppler',
    family: 'doppler',
    versions: [v('2020', 1, 'Chefe de polícia de Winden.', ['delegacia', 'casa-doppler'])],
  },
  {
    id: 'peter',
    name: 'Peter Doppler',
    family: 'doppler',
    versions: [v('2020', 1, 'Casado com Charlotte, filho de Helge.', ['casa-doppler'])],
  },
  {
    id: 'franziska',
    name: 'Franziska Doppler',
    family: 'doppler',
    versions: [v('2020', 1, 'A filha mais velha dos Doppler.', ['escola', 'casa-doppler'])],
  },
  {
    id: 'elisabeth',
    name: 'Elisabeth Doppler',
    family: 'doppler',
    versions: [
      v('2020', 1, 'A filha caçula dos Doppler.', ['casa-doppler']),
      v('2053', 2, 'Elisabeth adulta. Comanda os poucos que restaram em Winden.'),
    ],
  },
  {
    id: 'helge',
    name: 'Helge Doppler',
    family: 'doppler',
    versions: [
      v('1987', 2, 'Helge adulto. Trabalha na usina.', ['usina']),
      v('1954', 3, 'O pequeno Helge. Volta para casa depois de sumir e só aceita falar com Noah.'),
    ],
  },
  {
    id: 'bernd',
    name: 'Bernd Doppler',
    family: 'doppler',
    versions: [v('1987', 5, 'Pai de Helge, fundador da usina.', ['usina'])],
  },
  // ── Tiedemann ──
  {
    id: 'regina',
    name: 'Regina Tiedemann',
    family: 'tiedemann',
    versions: [
      v('2020', 1, 'Dona do hotel. Casada com Aleksander, mãe de Bartosz.', [
        'hotel',
        'casa-tiedemann',
      ]),
      v('1987', 3, 'Regina adolescente, filha de Claudia.'),
    ],
  },
  {
    id: 'aleksander',
    name: 'Aleksander Tiedemann',
    family: 'tiedemann',
    versions: [v('2020', 1, 'Diretor da usina. Casado com Regina.', ['usina', 'casa-tiedemann'])],
  },
  {
    id: 'bartosz',
    name: 'Bartosz Tiedemann',
    family: 'tiedemann',
    versions: [v('2020', 1, 'Amigo de Jonas e de Martha.', ['escola', 'casa-tiedemann'])],
  },
  {
    id: 'claudia',
    name: 'Claudia Tiedemann',
    family: 'tiedemann',
    versions: [
      v('1987', 2, 'Claudia dirige a usina. Mãe de Regina.', ['usina']),
      v('1954', 3, 'Claudia ainda menina, filha de Egon e Doris.'),
    ],
  },
  {
    id: 'egon',
    name: 'Egon Tiedemann',
    family: 'tiedemann',
    versions: [
      v('1987', 2, 'Egon, policial veterano. Pai de Claudia.'),
      v('1954', 3, 'Egon jovem, policial.', ['delegacia']),
    ],
  },
  {
    id: 'doris',
    name: 'Doris Tiedemann',
    family: 'tiedemann',
    versions: [v('1954', 3, 'Casada com Egon, mãe da pequena Claudia.')],
  },
  // ── outras pessoas ──
  {
    id: 'clausen',
    name: 'Inspetor Clausen',
    family: 'outros',
    versions: [
      v('2020', 1, 'Inspetor que chega de fora para investigar os desaparecimentos.', [
        'delegacia',
      ]),
    ],
  },
  {
    id: 'woller',
    name: 'Torben Wöller',
    family: 'outros',
    versions: [v('2020', 1, 'Policial, colega de Charlotte.', ['delegacia'])],
  },
  {
    id: 'estranho',
    name: 'O forasteiro',
    family: 'outros',
    versions: [v('2020', 2, 'Jonas adulto, vindo do futuro.', ['hotel'])],
  },
  {
    id: 'tannhaus',
    name: 'H. G. Tannhaus',
    family: 'outros',
    versions: [v('1987', 3, 'O relojoeiro de Winden.', ['relojoaria'])],
  },
  {
    id: 'noah',
    name: 'Noah',
    family: 'outros',
    versions: [
      v('1921', 1, 'Noah ainda jovem, trabalhando nas cavernas.', ['cavernas', 'igreja']),
      v('1954', 3, 'Noah, o homem de batina. O pequeno Helge só aceita falar com ele.', ['igreja']),
    ],
  },
  {
    id: 'adam',
    name: 'Adam',
    family: 'outros',
    versions: [
      v('1921', 4, 'Um homem de rosto marcado por cicatrizes, que lidera um grupo secreto.', [
        'igreja',
      ]),
    ],
  },
];

/**
 * What the second season reveals, behind "Mostrar spoilers". The big reveals only, in our own
 * words; never part of the page until opened.
 */
export const SPOILERS_S2: { title: string; text: string }[] = [
  {
    title: 'Quem é Adam',
    text: 'Adam é o próprio Jonas, muito mais velho.',
  },
  {
    title: 'Noah, Charlotte e Elisabeth',
    text: 'Noah é o pai de Charlotte. E a mãe de Charlotte é Elisabeth, a filha dela: em Winden, as gerações se fecham em círculo.',
  },
  {
    title: 'Jonas e o pai',
    text: 'Jonas volta a 2019 para impedir o suicídio de Michael, e é justamente a visita dele que leva Michael a se matar.',
  },
  {
    title: 'O diabo branco',
    text: 'A Claudia idosa viaja no tempo trabalhando contra Adam. Em 1987, ela tenta evitar a morte do pai, Egon, e acaba causando-a sem querer.',
  },
  {
    title: 'Magnus e Franziska',
    text: 'Mais velhos, Magnus e Franziska aparecem em 1921 ao lado de Adam.',
  },
  {
    title: '27 de junho de 2020',
    text: 'O apocalipse acontece: Winden é destruída.',
  },
  {
    title: 'O fim da temporada',
    text: 'Adam mata Martha diante de Jonas. Logo depois, outra Martha, vinda de outro mundo, aparece para levá-lo.',
  },
];

export const DARK_S2: DarkSeason = {
  n: 2,
  eras: ERAS_S2,
  episodes: EPISODES_S2,
  places: PLACES_S2,
  people: PEOPLE_S2,
  spoilers: SPOILERS_S2,
};

/** Every photo slot of the second season. */
export function allSlotsS2(): Slot[] {
  return seasonSlots(DARK_S2);
}
