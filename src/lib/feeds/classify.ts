/** Is a headline a case, and of which kind (2026-12-24)? By its words, Portuguese and English. */
import type { CaseKind } from '@/lib/social/options';

const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const MISSING =
  /\b(?:desaparec(?:id[oa]s?|imentos?|eu|eram|em)|sumiu|sumico|missing (?:person|people|woman|man|girl|boy|teen|child|mother|hiker|student|couple|since)|(?:went|goes|reported|still) missing|disappear(?:ance|ed|s)|vanish(?:ed|es)|amber alert)\b/;
const MURDER =
  /\b(?:assassinat[oa]s?|assassinad[oa]s?|assassin[oa]s?|homicidios?|feminicidios?|latrocinios?|esquartejad[oa]s?|matou|matar (?:a|o) (?:mulher|marido|mae|pai|filh|namorad|espos|irma|vizinh|amig)\w*|mort[oa]s? a (?:tiros?|facadas?|facao)|corpos? (?:de|e|foi|foram|sao)? ?(?:\w+ ){0,4}(?:encontrad|achad|localizad)[oa]s?|chacina|serial killer|envenen(?:ou|ad[oa]s?|amento)|murder(?:s|ed|er|ers|ing)?|homicides?|manslaughter|killed (?:his|her|their)|(?:stabbed|beaten|shot|strangled|poisoned) to death|slaying|slain|body (?:of|found)|remains (?:of|found|identified))\b/;
const MYSTERY =
  /\b(?:misterio(?:s[oa]s?)?|mistério|sem solucao|nao solucionad[oa]|caso arquivado|reabert[oa]|sem identificacao|identidade desconhecida|ossada|restos mortais|cold cases?|unsolved|myster(?:y|ious|ies)|unidentified|john doe|jane doe|dna (?:identif|solv|leads|match)\w*|genealogy|decades (?:later|after|ago)|anos depois)\b/;
// wars, accidents, politics, sport, fiction: the same words, another subject
const NOT =
  /\b(?:guerra|bombardeio|ataque aereo|misseis?|gaza|israel|ucrania|russia|terremoto|enchente|futebol|gol|campeonato|novela|serie da|trailer|temporada|airstrikes?|missiles?|ukraine|war crimes?|earthquake|flood(?:s|ing)?|plane crash|box office|season finale|ingressos?|vacina|imposto|eleic(?:ao|oes)|stf|congresso|senado)\b/;
const MINOR =
  /\b(?:criancas?|bebes?|menin[oa]s?|adolescentes?|recem-nascid[oa]|estudante de 1[0-7]|de (?:[1-9]|1[0-7]) anos|child(?:ren)?|baby|infant|toddler|boy|girl|teen(?:s|ager|agers)?|(?:[1-9]|1[0-7])[- ]year[- ]old)\b/;

export function classify(
  title: string,
  text = '',
  extra: string[] = [],
): { kind: CaseKind | null; minor: boolean } {
  const head = flat(title);
  const all = `${head} ${flat(text).slice(0, 400)}`;
  const minor = MINOR.test(all);
  const wanted = extra.some((w) => w.trim().length > 2 && all.includes(flat(w.trim())));
  // the headline decides; the first lines only say more about it
  if (NOT.test(head) && !wanted) return { kind: null, minor };
  if (MISSING.test(head)) return { kind: 'desaparecimento', minor };
  if (MYSTERY.test(head)) return { kind: 'misterio', minor };
  if (MURDER.test(head)) return { kind: 'homicidio', minor };
  if (wanted) return { kind: MISSING.test(all) ? 'desaparecimento' : 'misterio', minor };
  return { kind: null, minor };
}
