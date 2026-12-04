import { AppLanguage, AnalyzedText, VocabWord, WordGlossaryEntry } from '../types';

export const OFFLINE_RU_GLOSS: Record<string, string> = {
  resilient: 'стойкий, выносливый, быстро восстанавливающийся',
  comprehend: 'понимать, постигать, осознавать',
  persistent: 'настойчивый, упорный, постоянный',
  essential: 'необходимый, существенный, основной',
  consequently: 'следовательно, в результате',
  acquire: 'приобретать, усваивать, получать',
  active: 'активный, деятельный',
  reading: 'чтение, читать',
  helps: 'помогает',
  learners: 'учащиеся, изучающие',
  unfamiliar: 'незнакомый',
  terms: 'термины, понятия',
  real: 'реальный, настоящий',
  context: 'контекст',
  encounter: 'сталкиваться, встречать',
  challenge: 'испытание, сложная задача',
  consistent: 'последовательный, регулярный',
  practice: 'практика, тренировка',
  makes: 'делает',
  memory: 'память',
  daily: 'ежедневный',
  fluent: 'беглый, свободный',
  expression: 'выражение, речь',
  i: 'я',
  me: 'мне, меня',
  my: 'мой, моя',
  mine: 'мой',
  you: 'ты, вы',
  your: 'твой, ваш',
  he: 'он',
  him: 'ему, его',
  his: 'его',
  she: 'она',
  her: 'её, ей',
  it: 'оно, это',
  its: 'его, её',
  we: 'мы',
  us: 'нам, нас',
  our: 'наш',
  they: 'они',
  them: 'им, их',
  their: 'их',
  this: 'это, этот',
  that: 'то, тот',
  these: 'эти',
  those: 'те',
  there: 'там, туда',
  here: 'здесь, тут',
  some: 'некоторый, немного',
  any: 'любой, никакой',
  no: 'нет, никакой',
  not: 'не',
  all: 'все, всё',
  many: 'много (исч.)',
  much: 'много (неисч.)',
  more: 'больше, более',
  most: 'большинство, самый',
  few: 'мало, несколько',
  little: 'маленький, немного',
  other: 'другой',
  another: 'ещё один, другой',
  each: 'каждый',
  every: 'каждый, всякий',
  a: 'неопределённый артикль',
  an: 'неопределённый артикль',
  the: 'определённый артикль',
  be: 'быть, находиться',
  am: 'есть, являюсь',
  is: 'есть, является',
  are: 'есть, являются',
  was: 'был, была',
  were: 'были',
  been: 'бывший, был',
  being: 'будучи, бытие',
  do: 'делать',
  does: 'делает',
  did: 'делал',
  done: 'сделано',
  have: 'иметь',
  has: 'имеет',
  had: 'имел',
  can: 'мочь, уметь',
  could: 'мог, мог бы',
  will: 'будет (будущее время)',
  would: 'бы, хотел бы',
  should: 'следует, должен',
  must: 'должен, обязан',
  may: 'можно, возможно',
  might: 'может быть',
  in: 'в, внутри',
  on: 'на, по',
  at: 'в, у, при',
  to: 'к, в, чтобы',
  for: 'для, в течение',
  of: 'из, о (родительный падеж)',
  from: 'из, от',
  by: 'у, к, посредством',
  with: 'с, вместе с',
  without: 'без',
  about: 'о, об, около',
  into: 'в, внутрь',
  over: 'над, через',
  under: 'под',
  between: 'между',
  through: 'через, сквозь',
  before: 'до, перед',
  after: 'после',
  during: 'во время',
  while: 'пока, в то время как',
  since: 'с тех пор, так как',
  until: 'до тех пор пока',
  and: 'и',
  but: 'но',
  or: 'или',
  so: 'так, поэтому',
  because: 'потому что',
  if: 'если',
  when: 'когда',
  where: 'где, куда',
  why: 'почему, зачем',
  who: 'кто',
  what: 'что, какой',
  which: 'который, какой',
  how: 'как',
  although: 'хотя',
  however: 'однако',
  therefore: 'поэтому, следовательно',
  also: 'также, тоже',
  too: 'тоже, слишком',
  very: 'очень',
  only: 'только',
  just: 'только что, просто',
  still: 'всё ещё',
  already: 'уже',
  yet: 'ещё, уже',
  always: 'всегда',
  never: 'никогда',
  often: 'часто',
  sometimes: 'иногда',
  usually: 'обычно',
  now: 'сейчас',
  then: 'тогда, затем',
  today: 'сегодня',
  yesterday: 'вчера',
  tomorrow: 'завтра',
  go: 'идти, ехать',
  goes: 'идёт',
  went: 'пошёл',
  gone: 'ушедший',
  come: 'приходить',
  came: 'пришёл',
  make: 'делать, создавать',
  made: 'сделал',
  get: 'получать, становиться',
  got: 'получил',
  take: 'брать, взять',
  took: 'взял',
  give: 'давать',
  gave: 'дал',
  see: 'видеть',
  saw: 'видел',
  know: 'знать',
  knew: 'знал',
  think: 'думать',
  thought: 'думал, мысль',
  say: 'говорить, сказать',
  said: 'сказал',
  tell: 'рассказывать, сказать',
  told: 'сказал',
  find: 'находить',
  found: 'нашёл',
  want: 'хотеть',
  need: 'нуждаться, нужно',
  use: 'использовать',
  work: 'работать, работа',
  study: 'учиться, изучать',
  learn: 'учить, узнавать',
  read: 'читать',
  write: 'писать',
  wrote: 'написал',
  speak: 'говорить, разговаривать',
  understand: 'понимать',
  improve: 'улучшать',
  develop: 'развивать',
  provide: 'обеспечивать, предоставлять',
  help: 'помогать, помощь',
  like: 'нравиться, как',
  love: 'любить, любовь',
  live: 'жить',
  look: 'смотреть, выглядеть',
  try: 'пытаться, пробовать',
  feel: 'чувствовать',
  become: 'становиться',
  became: 'стал',
  keep: 'держать, сохранять',
  kept: 'сохранил',
  begin: 'начинать',
  start: 'начинать',
  show: 'показывать',
  good: 'хороший',
  better: 'лучше',
  best: 'лучший',
  bad: 'плохой',
  new: 'новый',
  old: 'старый',
  big: 'большой',
  small: 'маленький',
  great: 'отличный, великий',
  important: 'важный',
  different: 'разный, отличный',
  same: 'такой же, одинаковый',
  right: 'правильный, правый',
  wrong: 'неправильный',
  easy: 'лёгкий, простой',
  hard: 'трудный, твёрдый',
  world: 'мир',
  people: 'люди',
  person: 'человек',
  time: 'время, раз',
  day: 'день',
  year: 'год',
  week: 'неделя',
  home: 'дом, домой',
  house: 'дом, здание',
  book: 'книга',
  word: 'слово',
  sentence: 'предложение',
  meaning: 'значение, смысл',
  language: 'язык',
  knowledge: 'знание',
  research: 'исследование',
  question: 'вопрос',
  answer: 'ответ, отвечать',
  life: 'жизнь',
  way: 'путь, способ',
  thing: 'вещь, предмет',
  place: 'место',
  "i'm": 'я есть (я ...)',
  "i've": 'у меня есть / я ...',
  "i'll": 'я буду',
  "i'd": 'я бы',
  "you're": 'ты / вы есть',
  "you've": 'у вас есть',
  "you'll": 'вы будете',
  "he's": 'он есть',
  "she's": 'она есть',
  "it's": 'это есть',
  "we're": 'мы есть',
  "we've": 'у нас есть',
  "we'll": 'мы будем',
  "they're": 'они есть',
  "they've": 'у них есть',
  "they'll": 'они будут',
  "that's": 'это, то есть',
  "there's": 'там есть',
  "what's": 'что это',
  "let's": 'давайте',
  "don't": 'не (наст. время)',
  "doesn't": 'не (3-е лицо)',
  "didn't": 'не (прош. время)',
  "isn't": 'не является',
  "aren't": 'не являются',
  "wasn't": 'не был',
  "weren't": 'не были',
  "haven't": 'не имею',
  "hasn't": 'не имеет',
  "hadn't": 'не имел',
  "can't": 'не может',
  cannot: 'не может',
  "couldn't": 'не мог',
  "won't": 'не будет',
  "wouldn't": 'не стал бы',
  "shouldn't": 'не следует',
  "mustn't": 'нельзя, не должен',
  as: 'как, в качестве, так как',
  than: 'чем',
  such: 'такой',
  myself: 'себя, сам',
  yourself: 'себя, сам',
  himself: 'себя, сам (он)',
  herself: 'себя, сама (она)',
  itself: 'само, себя',
  themselves: 'сами, себя',
  someone: 'кто-то',
  something: 'что-то',
  everyone: 'все, каждый',
  everything: 'всё',
  nothing: 'ничего',
  anyone: 'кто-нибудь, никто',
  anything: 'что-нибудь, ничего',
  around: 'вокруг, около',
  against: 'против',
  taken: 'взятый',
  given: 'данный',
  seen: 'увиденный',
  known: 'известный',
  written: 'написанный',
  spoken: 'произнесённый',
  understood: 'понятый',
  felt: 'чувствовал',
  left: 'ушёл, оставил, левый',
  leave: 'уходить, оставлять',
  lost: 'потерянный, потерял',
  lose: 'терять',
  met: 'встретил',
  meet: 'встречать',
  paid: 'оплаченный, заплатил',
  pay: 'платить',
  put: 'класть, положил',
  ran: 'бежал',
  run: 'бежать, управлять',
  sat: 'сидел',
  sit: 'сидеть',
  sent: 'отправленный, послал',
  send: 'отправлять',
  spent: 'потраченный, провёл',
  spend: 'тратить, проводить',
  stood: 'стоял',
  stand: 'стоять',
  taught: 'обучал, научил',
  teach: 'учить, преподавать',
  bought: 'купил',
  buy: 'покупать',
  brought: 'принёс',
  bring: 'приносить',
  caught: 'поймал',
  catch: 'ловить',
  slept: 'спал',
  sleep: 'спать',
  won: 'победил, выиграл',
  win: 'побеждать, выигрывать',
  began: 'начал',
  begun: 'начатый',
  shown: 'показанный',
  broken: 'сломанный',
  chosen: 'выбранный',
  driven: 'управляемый',
  eaten: 'съеденный',
  fallen: 'упавший',
  forgotten: 'забытый',
  grown: 'выросший',
  hidden: 'скрытый',
  worn: 'ношеный, изношенный',
  yes: 'да',
  well: 'хорошо',
  even: 'даже, ровный',
  back: 'назад, спина',
  down: 'вниз',
  up: 'вверх',
  out: 'наружу, вне',
  off: 'выкл, прочь',
  away: 'прочь, далеко',
};

export const OFFLINE_EN_GLOSS: Record<string, string> = {
  resilient: 'able to withstand or recover quickly from difficulties',
  comprehend: 'to grasp mentally; understand fully',
  persistent: 'continuing firmly despite difficulty or opposition',
  essential: 'absolutely necessary; extremely important',
  consequently: 'as a result; therefore',
  acquire: 'to gain or learn by effort or experience',
  active: 'engaging or ready to engage in energetic action',
  reading: 'the action or skill of reading written text',
  helps: 'makes it easier for someone to do something',
  learners: 'people who are learning a subject or skill',
  unfamiliar: 'not known or recognized',
  terms: 'words or phrases used to describe specific concepts',
  real: 'actually existing or occurring in fact',
  context: 'the circumstances or words surrounding a phrase',
  encounter: 'to unexpectedly experience or meet',
  challenge: 'a difficult task that tests ability',
  consistent: 'done in the same steady way over time',
  practice: 'repeated exercise to improve a skill',
  makes: 'causes something to exist or happen',
  memory: 'the faculty by which the mind stores information',
  daily: 'occurring or done every day',
  fluent: 'able to express oneself easily and articulately',
  expression: 'the process of conveying thoughts or feelings',
};

export const STARTER_TEXT_TRANSLATIONS: Record<
  string,
  { ruFull: string; enFull: string; ruSentences: string[] }
> = {
  't-language-learning': {
    ruFull:
      'Активное чтение помогает учащимся понимать незнакомые термины в реальном контексте. Когда вы сталкиваетесь с упорной трудностью, регулярная практика делает вашу память более стойкой. Следовательно, ежедневное чтение необходимо для овладения беглой речью.',
    enFull:
      'Active reading builds deep vocabulary naturally: encountering challenging words in real sentences trains recall, and consistent daily practice leads to fluent expression.',
    ruSentences: [
      'Активное чтение помогает учащимся понимать незнакомые термины в реальном контексте.',
      'Когда вы сталкиваетесь с упорной трудностью, регулярная практика делает вашу память более стойкой.',
      'Следовательно, ежедневное чтение необходимо для овладения беглой речью.',
    ],
  },
};

export function resolveWordGlossLang(
  uiLang: AppLanguage,
  enGlossMode: AppLanguage
): AppLanguage {
  if (uiLang === 'tk') return 'tk';
  if (uiLang === 'ru') return 'ru';
  return enGlossMode;
}

export function resolveGamePromptLang(
  uiLang: AppLanguage,
  enGamePromptLang: 'tk' | 'ru'
): 'tk' | 'ru' {
  if (uiLang === 'tk') return 'tk';
  if (uiLang === 'ru') return 'ru';
  return enGamePromptLang;
}

export function getWordMeaning(word: VocabWord, displayLang: AppLanguage): string {
  const key = word.word.toLowerCase().trim();
  if (displayLang === 'ru') {
    return word.russianTranslation?.trim() || OFFLINE_RU_GLOSS[key] || word.turkmenTranslation;
  }
  if (displayLang === 'en') {
    return (
      word.englishDefinition?.trim() ||
      OFFLINE_EN_GLOSS[key] ||
      `${word.word} (${word.partOfSpeech}) — ${word.turkmenTranslation}`
    );
  }
  return word.turkmenTranslation;
}

export function getExampleTranslation(
  ex: { en: string; tk: string; ru?: string },
  uiLang: AppLanguage,
  enGlossMode: AppLanguage = 'tk'
): string {
  if (uiLang === 'ru') {
    return ex.ru?.trim() || ex.tk;
  }
  if (uiLang === 'en') {
    if (enGlossMode === 'ru') return ex.ru?.trim() || ex.tk;
    if (enGlossMode === 'tk') return ex.tk;
    return '';
  }
  return ex.tk;
}

export function getGlossaryMeaning(entry: WordGlossaryEntry | null, displayLang: AppLanguage): string {
  if (!entry) return '';
  const key = (entry.word || entry.lemma || '').toLowerCase().trim();
  const lemmaKey = (entry.lemma || '').toLowerCase().trim();
  if (displayLang === 'ru') {
    return entry.ru?.trim() || OFFLINE_RU_GLOSS[key] || OFFLINE_RU_GLOSS[lemmaKey] || entry.tk;
  }
  if (displayLang === 'en') {
    return (
      entry.en?.trim() ||
      OFFLINE_EN_GLOSS[key] ||
      OFFLINE_EN_GLOSS[lemmaKey] ||
      `${entry.lemma || entry.word} (${entry.partOfSpeech})`
    );
  }
  return entry.tk;
}

export function getTextFullTranslation(text: AnalyzedText, displayLang: AppLanguage): string {
  const starter = STARTER_TEXT_TRANSLATIONS[text.id];
  if (displayLang === 'ru') {
    return text.fullTranslationRu || starter?.ruFull || text.fullTranslation;
  }
  if (displayLang === 'en') {
    return text.fullTranslationEn || starter?.enFull || text.rawText;
  }
  return text.fullTranslation;
}

export function getSentenceTranslation(
  text: AnalyzedText,
  idx: number,
  displayLang: AppLanguage
): string {
  const s = text.sentences[idx];
  if (!s) return '';
  const starter = STARTER_TEXT_TRANSLATIONS[text.id];
  if (displayLang === 'ru') {
    return s.ru || starter?.ruSentences?.[idx] || s.tk;
  }
  if (displayLang === 'en') {
    return s.en;
  }
  return s.tk;
}

