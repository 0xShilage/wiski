/** Where the cases come from (2026-12-24). Fixed list: the server never calls another address. */
import type { PlaceId } from '@/lib/social/options';

export type NewsSource = {
  id: string;
  label: string;
  place: PlaceId;
  note: string;
  feeds: string[];
  /** every headline is a case (a crime section, a list of missing people) */
  all?: boolean;
};

export const NEWS_SOURCES: NewsSource[] = [
  {
    id: 'agencia',
    label: 'Agência Brasil',
    place: 'brasil',
    note: 'Agência pública, licença aberta',
    feeds: [
      'https://agenciabrasil.ebc.com.br/rss/justica/feed.xml',
      'https://agenciabrasil.ebc.com.br/rss/geral/feed.xml',
    ],
  },
  {
    id: 'g1',
    label: 'g1',
    place: 'brasil',
    note: 'As últimas de todo o Brasil',
    feeds: ['https://g1.globo.com/rss/g1/'],
  },
  {
    id: 'metropoles',
    label: 'Metrópoles',
    place: 'brasil',
    note: 'Seção Brasil',
    feeds: ['https://www.metropoles.com/brasil/feed'],
  },
  {
    id: 'cnn',
    label: 'CNN Brasil',
    place: 'brasil',
    note: 'As últimas notícias',
    feeds: ['https://www.cnnbrasil.com.br/feed/'],
  },
  {
    id: 'bbc',
    label: 'BBC News',
    place: 'mundo',
    note: 'Estados Unidos, Canadá e Reino Unido, em inglês',
    feeds: [
      'https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml',
      'https://feeds.bbci.co.uk/news/uk/rss.xml',
    ],
  },
  {
    id: 'cbs',
    label: 'CBS News',
    place: 'mundo',
    note: 'Seção de crimes, em inglês',
    feeds: ['https://www.cbsnews.com/latest/rss/crime'],
  },
  {
    id: 'fbi',
    label: 'FBI, pessoas desaparecidas',
    place: 'mundo',
    note: 'Lista oficial, em inglês',
    feeds: ['https://api.fbi.gov/wanted/v1/list?poster_classification=missing&pageSize=40'],
    all: true,
  },
];

export const SUBREDDITS = [
  'UnresolvedMysteries',
  'TrueCrime',
  'TrueCrimeDiscussion',
  'UnsolvedMysteries',
  'MissingPersons',
  'ColdCases',
] as const;
