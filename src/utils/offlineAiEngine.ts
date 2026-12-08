import { GRAMMAR_UNITS, GrammarQuizItem } from '../data/grammarCurriculum';
import {
  CEFR_LEVEL_EXAMS,
  STARTER_LISTENING_ITEMS,
  STARTER_WRITING_PROMPTS,
} from '../data/skillsCurriculum';
import { STARTER_CHALLENGE_TESTS, DIFFICULTY_META } from '../data/starterChallengeTests';
import {
  OFFLINE_CORE_GLOSSARY,
  STARTER_GRAMMAR_QUESTIONS,
  STARTER_WORDS,
} from '../data/starterData';
import { TOEFL_2026_STARTER_QUESTIONS } from '../data/toefl2026Data';
import { CURATED_WORD_PACKS } from '../data/wordPacks';
import { OFFLINE_EN_GLOSS, OFFLINE_RU_GLOSS } from '../i18n/offlineGlosses';
import {
  AppLanguage,
  CEFRLevel,
  CefrExamPaper,
  CefrExamQuestion,
  ChallengeQuestionItem,
  ChallengeSection,
  ComprehensionQuestion,
  GrammarChallengeTest,
  GrammarDifficulty,
  GrammarQuestion,
  ListeningItem,
  MistakeCategory,
  MistakeRecord,
  SentencePair,
  Toefl2026TaskType,
  ToeflSectionSkill,
  ToeflTaskQuestion,
  VocabWord,
  WordGlossaryEntry,
} from '../types';
import { buildOfflineCoachDiagnosis } from './mistakeAdvisor';
import {
  extractUniqueWordTokens,
  getWordStemCandidates,
  inferHeuristicCefrLevel,
  loadGrammarProgress,
  loadTopicStats,
  loadWords,
  normalizeAnswerForOfflineMatch,
  normalizePdfText,
  resolveGlossaryEntry,
  splitSentencesFallback,
} from './storage';

const PACK_WORDS_INDEX: Map<string, {
  word: string;
  partOfSpeech: string;
  level: CEFRLevel;
  tk: string;
  ru: string;
  en: string;
  ipa: string;
  phonetic: string;
  exampleEn: string;
  exampleTk: string;
  exampleRu: string;
}> = (() => {
  const map = new Map();
  for (const pack of CURATED_WORD_PACKS) {
    for (const item of pack.words) {
      const ex = item.examples?.[0];
      map.set(item.word.toLowerCase().trim(), {
        word: item.word,
        partOfSpeech: item.partOfSpeech,
        level: item.level,
        tk: item.turkmenTranslation,
        ru: item.russianTranslation || '',
        en: item.englishDefinition || '',
        ipa: item.transcription || '',
        phonetic: item.phoneticGuide || '',
        exampleEn: ex?.en || '',
        exampleTk: ex?.tk || '',
        exampleRu: ex?.ru || '',
      });
    }
  }
  return map;
})();

function uiLoc(uiLang: unknown, tk: string, ru: string, en: string): string {
  if (uiLang === 'ru') return ru;
  if (uiLang === 'en') return en;
  return tk;
}

function guessPartOfSpeech(word: string): string {
  const w = word.toLowerCase();
  if (/ly$/.test(w) && w.length > 4) return 'hal (adverb)';
  if (/(tion|sion|ment|ness|ity|ance|ence|ship|ism)$/.test(w)) return 'at (noun)';
  if (/(ful|less|ous|ive|able|ible|al|ic)$/.test(w)) return 'sypat (adjective)';
  if (/(ing|ed|ize|ise|ate|ify)$/.test(w)) return 'işlik (verb)';
  return 'söz (word)';
}

function approximateIpa(word: string): { ipa: string; phonetic: string } {
  const clean = word.toLowerCase().replace(/[^a-z']/g, '');
  if (!clean) return { ipa: '/—/', phonetic: word };
  const phon = clean
    .replace(/tion$/g, 'şyn')
    .replace(/sion$/g, 'žyn')
    .replace(/sh/g, 'ş')
    .replace(/ch/g, 'ç')
    .replace(/th/g, 'z')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i:')
    .replace(/ea/g, 'i:')
    .replace(/ai/g, 'eý')
    .replace(/ay/g, 'eý')
    .replace(/ou/g, 'au')
    .replace(/w/g, 'w')
    .replace(/j/g, 'j')
    .replace(/y/g, 'ý')
    .replace(/q/g, 'k')
    .replace(/c([eiy])/g, 's$1')
    .replace(/c/g, 'k');
  return {
    ipa: `/${clean}/`,
    phonetic: phon,
  };
}

function lookupWordOffline(rawWord: string, contextSentence = '') {
  const clean = rawWord.trim();
  const lower = clean.toLowerCase().replace(/’/g, "'");
  const candidates = getWordStemCandidates(lower);

  const savedWords = loadWords();
  const savedMatch = savedWords.find((w) =>
    candidates.includes(w.word.toLowerCase().trim())
  );

  let packMatch = PACK_WORDS_INDEX.get(lower);
  if (!packMatch) {
    for (const c of candidates) {
      const hit = PACK_WORDS_INDEX.get(c);
      if (hit) {
        packMatch = hit;
        break;
      }
    }
  }

  let starterMatch = STARTER_WORDS.find((w) => w.word.toLowerCase() === lower);
  if (!starterMatch) {
    for (const c of candidates) {
      const hit = STARTER_WORDS.find((w) => w.word.toLowerCase() === c);
      if (hit) {
        starterMatch = hit;
        break;
      }
    }
  }

  const glossaryResolved = resolveGlossaryEntry(lower, {});

  let ruGloss = savedMatch?.russianTranslation || packMatch?.ru || starterMatch?.russianTranslation || OFFLINE_RU_GLOSS[lower] || glossaryResolved?.ru;
  let enGloss = savedMatch?.englishDefinition || packMatch?.en || starterMatch?.englishDefinition || OFFLINE_EN_GLOSS[lower] || glossaryResolved?.en;
  if (!ruGloss || !enGloss) {
    for (const c of candidates) {
      if (!ruGloss && OFFLINE_RU_GLOSS[c]) ruGloss = OFFLINE_RU_GLOSS[c];
      if (!enGloss && OFFLINE_EN_GLOSS[c]) enGloss = OFFLINE_EN_GLOSS[c];
    }
  }

  const tkGloss =
    savedMatch?.turkmenTranslation ||
    packMatch?.tk ||
    starterMatch?.turkmenTranslation ||
    glossaryResolved?.tk ||
    '';

  const pos =
    savedMatch?.partOfSpeech ||
    packMatch?.partOfSpeech ||
    starterMatch?.partOfSpeech ||
    glossaryResolved?.partOfSpeech ||
    guessPartOfSpeech(lower);

  const level: CEFRLevel =
    savedMatch?.level ||
    packMatch?.level ||
    starterMatch?.level ||
    glossaryResolved?.level ||
    inferHeuristicCefrLevel(lower);

  const approx = approximateIpa(lower);
  const transcription =
    savedMatch?.transcription ||
    packMatch?.ipa ||
    starterMatch?.transcription ||
    glossaryResolved?.transcription ||
    approx.ipa;
  const phoneticGuide =
    savedMatch?.phoneticGuide ||
    packMatch?.phonetic ||
    starterMatch?.phoneticGuide ||
    glossaryResolved?.phoneticGuide ||
    approx.phonetic;

  const tkMeaning =
    tkGloss ||
    (enGloss ? `${clean} (${enGloss})` : `${clean} — kontekstde ulanylýan söz`);
  const ruMeaning =
    ruGloss ||
    (tkGloss ? `${tkGloss} (${clean})` : `${clean} — слово из контекста`);
  const enMeaning =
    enGloss ||
    (tkGloss ? `English word "${clean}" (${tkGloss})` : `Common English term "${clean}" used in context`);

  const examples =
    savedMatch?.examples?.length
      ? savedMatch.examples
      : packMatch
      ? [
          {
            en: packMatch.exampleEn,
            tk: packMatch.exampleTk,
            ru: packMatch.exampleRu,
          },
        ]
      : starterMatch?.examples?.length
      ? starterMatch.examples
      : [
          {
            en: contextSentence?.trim() || `We use "${clean}" carefully in everyday and academic English.`,
            tk: `"${clean}" sözi "${tkMeaning}" manysynda ulanylýar.`,
            ru: `Слово «${clean}» используется в значении «${ruMeaning}».`,
          },
        ];

  return {
    word: savedMatch?.word || packMatch?.word || starterMatch?.word || clean,
    lemma: glossaryResolved?.lemma || packMatch?.word || starterMatch?.word || candidates[candidates.length - 1] || lower,
    partOfSpeech: pos,
    level,
    turkmenTranslation: tkMeaning,
    russianTranslation: ruMeaning,
    englishDefinition: enMeaning,
    otherMeanings: savedMatch?.otherMeanings || starterMatch?.otherMeanings || [],
    transcription,
    phoneticGuide,
    pronunciationNote:
      savedMatch?.pronunciationNote ||
      starterMatch?.pronunciationNote ||
      `Offline fonetika: ${phoneticGuide}`,
    examples,
  };
}

function translateSentenceOfflineText(
  sentenceEn: string,
  extraGlossary: Record<string, WordGlossaryEntry> = {}
): { tk: string; ru: string } {
  const trimmed = sentenceEn.trim();
  if (!trimmed) return { tk: '', ru: '' };

  const tokens = trimmed.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? [];
  const tkParts: string[] = [];
  const ruParts: string[] = [];

  for (const tok of tokens) {
    const clean = tok.toLowerCase().replace(/’/g, "'");
    const entry = resolveGlossaryEntry(clean, extraGlossary);
    const pack = PACK_WORDS_INDEX.get(clean);
    const tkRaw = entry?.tk || pack?.tk || '';
    const ruRaw = entry?.ru || pack?.ru || OFFLINE_RU_GLOSS[clean] || '';
    const tkShort = tkRaw.split(',')[0].split(';')[0].trim();
    const ruShort = ruRaw.split(',')[0].split(';')[0].trim();

    if (tkShort && !tkShort.includes('(')) {
      tkParts.push(tkShort);
    } else if (tkShort) {
      tkParts.push(tkShort.replace(/\([^)]*\)/g, '').trim() || tok);
    } else {
      tkParts.push(tok);
    }

    if (ruShort && !ruShort.includes('(')) {
      ruParts.push(ruShort);
    } else if (ruShort) {
      ruParts.push(ruShort.replace(/\([^)]*\)/g, '').trim() || tok);
    } else {
      ruParts.push(tok);
    }
  }

  const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const tkStr = tkParts.length > 0 ? `${capitalize(tkParts.join(' '))}` : trimmed;
  const ruStr = ruParts.length > 0 ? `${capitalize(ruParts.join(' '))}` : trimmed;

  return {
    tk: /[.!?]$/.test(tkStr) ? tkStr : `${tkStr}.`,
    ru: /[.!?]$/.test(ruStr) ? ruStr : `${ruStr}.`,
  };
}

function buildComprehensionQuestionsOffline(
  sentences: SentencePair[],
  glossaryEntries: Array<{
    word: string;
    tk: string;
    ru?: string;
    en?: string;
  }>
): ComprehensionQuestion[] {
  const qs: ComprehensionQuestion[] = [];
  const now = Date.now();

  const candidateVocab = glossaryEntries
    .filter((g) => g.word.length >= 5 && g.tk && !g.tk.includes('kontekst'))
    .slice(0, 6);

  if (candidateVocab.length > 0) {
    const target = candidateVocab[0];
    const distractors = STARTER_WORDS
      .filter((w) => w.word.toLowerCase() !== target.word.toLowerCase())
      .slice(0, 3)
      .map((w) => w.turkmenTranslation.split(',')[0].trim());
    const correctAns = target.tk.split(',')[0].trim();
    const opts = [correctAns, ...distractors].slice(0, 4);
    qs.push({
      id: `rq-off-${now}-1`,
      question: `What does the word "${target.word}" mean in this passage?`,
      options: opts,
      correctIndex: 0,
      explanationTk: `"${target.word}" sözi bu tekstde "${correctAns}" manysyny berýär.`,
      explanationRu: `Слово "${target.word}" означает "${target.ru || correctAns}".`,
      explanationEn: `"${target.word}" means "${target.en || correctAns}".`,
    });
  }

  if (sentences.length >= 2) {
    const firstSentence = sentences[0].en;
    const secondSentence = sentences[1].en;
    qs.push({
      id: `rq-off-${now}-2`,
      question: 'Which statement is directly mentioned in the text?',
      options: [
        firstSentence.slice(0, 120),
        'None of the characters visit or talk about anything.',
        'The passage only lists mathematical equations.',
        'The text takes place exclusively in outer space.',
      ],
      correctIndex: 0,
      explanationTk: `Tekstde hut şu maglumat bar: "${firstSentence.slice(0, 90)}"`,
      explanationRu: `В тексте прямо говорится: "${firstSentence.slice(0, 90)}"`,
      explanationEn: `This detail appears directly at the start of the passage.`,
    });

    qs.push({
      id: `rq-off-${now}-3`,
      question: 'Which sentence appears immediately after the opening idea?',
      options: [
        'A summary of ancient history.',
        secondSentence.slice(0, 120),
        'A list of unrelated software instructions.',
        'A weather warning for Antarctica.',
      ],
      correctIndex: 1,
      explanationTk: `Ikinji sözlem: "${secondSentence.slice(0, 90)}"`,
      explanationRu: `Следующее предложение в тексте: "${secondSentence.slice(0, 90)}"`,
      explanationEn: `The passage continues with: "${secondSentence.slice(0, 90)}"`,
    });
  }

  return qs;
}

function buildOfflineChallengeTest(params: {
  unitId: string;
  unitRange: string;
  unitTitleEn: string;
  unitTitleTk: string;
  difficulty: GrammarDifficulty;
  nextTestNumber: number;
  seenPrompts: string[];
  uiLang: AppLanguage;
}): GrammarChallengeTest {
  const { unitId, unitRange, unitTitleEn, difficulty, nextTestNumber, seenPrompts, uiLang } = params;
  const now = Date.now();
  const seenSet = new Set(seenPrompts.map((s) => s.toLowerCase().trim()));

  const unit = GRAMMAR_UNITS.find((u) => u.id === unitId) || GRAMMAR_UNITS[0];
  const meta = DIFFICULTY_META[difficulty] || DIFFICULTY_META.Intermediate;

  // Gather practice items from this unit and related units matching CEFR level
  const allUnitItems: GrammarQuizItem[] = [
    ...unit.practice,
    ...GRAMMAR_UNITS.filter((u) => u.id !== unit.id && u.level === unit.level).flatMap((u) => u.practice),
    ...GRAMMAR_UNITS.flatMap((u) => u.practice),
  ].filter((it) => !seenSet.has(it.promptTk.toLowerCase().trim()));

  const starterMatch = STARTER_CHALLENGE_TESTS.find(
    (t) => t.unitId === unitId && t.difficulty === difficulty
  );

  // Build 6 authentic sections A-F
  const secAItems: ChallengeQuestionItem[] = [];
  for (let i = 0; i < 4; i++) {
    const src = allUnitItems[i % Math.max(1, allUnitItems.length)];
    secAItems.push({
      id: `ch-off-${now}-a-${i}`,
      prompt: src?.englishTemplate || 'Complete the sentence with the correct grammar form: She ___ every morning.',
      subPromptTk: src?.promptTk,
      points: 2,
      expectedAnswers: src?.expectedAnswers || ['studies'],
      explanationTk: src?.explanationTk || `${unit.titleTk} düzgünini ulanyň.`,
    });
  }

  const starterBItems = starterMatch?.sections[1]?.items || [];
  const secBItems: ChallengeQuestionItem[] = [0, 1, 2].map((i) => {
    const sb = starterBItems[i];
    const src = allUnitItems[(i + 4) % Math.max(1, allUnitItems.length)];
    return {
      id: `ch-off-${now}-b-${i}`,
      prompt: sb ? `${sb.prompt} (Variant #${nextTestNumber})` : `Rewrite in negative/contracted form: "${unit.examples[i % unit.examples.length]?.en || 'They are ready.'}"`,
      points: 1,
      expectedAnswers: sb?.expectedAnswers || src?.expectedAnswers || ["They aren't ready.", 'They are not ready.'],
      explanationTk: sb?.explanationTk || src?.explanationTk || unit.summaryTk,
    };
  });

  const secCItems: ChallengeQuestionItem[] = [
    {
      id: `ch-off-${now}-c-0`,
      prompt: `(where / your classmate / live / now?) — Unit ${unit.unitRange}`,
      points: 2,
      expectedAnswers: ['Where does your classmate live now?'],
      explanationTk: uiLoc(uiLang, 'Sorag sözlemi üçin kömekçi işlik öňe geçýär.', 'В вопросе вспомогательный глагол ставится перед подлежащим.', 'Place the auxiliary verb before the subject.'),
    },
    {
      id: `ch-off-${now}-c-1`,
      prompt: `(why / neither of the reports / ready / today?)`,
      points: 2,
      expectedAnswers: ['Why is neither of the reports ready today?'],
      explanationTk: uiLoc(uiLang, '"Neither of..." birlik san işligi (is) talap edýär.', '"Neither of..." требует глагол в единственном числе (is).', '"Neither of..." takes a singular verb (is).'),
    },
    {
      id: `ch-off-${now}-c-2`,
      prompt: `(how long / you / study / academic English?)`,
      points: 2,
      expectedAnswers: ['How long have you studied academic English?', 'How long have you been studying academic English?'],
      explanationTk: uiLoc(uiLang, 'Dowamlylyk üçin Present Perfect ulanylýar.', 'Для длительности до настоящего времени используется Present Perfect.', 'Use Present Perfect for duration up to now.'),
    },
  ];

  const secDItems: ChallengeQuestionItem[] = [
    {
      id: `ch-off-${now}-d-0`,
      prompt: 'Are the students prepared for the reading section? (Yes)',
      points: 1,
      expectedAnswers: ['Yes, they are.'],
      explanationTk: 'Gysga jogap: Yes, they are.',
    },
    {
      id: `ch-off-${now}-d-1`,
      prompt: 'Does the library stay open after midnight? (No)',
      points: 1,
      expectedAnswers: ["No, it doesn't.", 'No, it does not.'],
      explanationTk: "Gysga ýokluk jogaby: No, it doesn't.",
    },
    {
      id: `ch-off-${now}-d-2`,
      prompt: 'Have you completed today’s vocabulary cards? (Yes)',
      points: 1,
      expectedAnswers: ['Yes, I have.'],
      explanationTk: 'Gysga jogap: Yes, I have.',
    },
  ];

  const secEItems: ChallengeQuestionItem[] = [
    {
      id: `ch-off-${now}-e-0`,
      prompt: 'Correct the error: "Each of the students have their own textbook."',
      points: 2,
      expectedAnswers: ['Each of the students has their own textbook.', 'Each of the students has his or her own textbook.'],
      explanationTk: '"Each of..." birlik sandadyr, şonuň üçin "has" bolmalydyr.',
    },
    {
      id: `ch-off-${now}-e-1`,
      prompt: 'Correct the error: "She didn’t went to the seminar yesterday."',
      points: 2,
      expectedAnswers: ["She didn't go to the seminar yesterday.", 'She did not go to the seminar yesterday.'],
      explanationTk: '"didn’t" sözünden soň işlik esasy görnüşde (go) gelýär.',
    },
    {
      id: `ch-off-${now}-e-2`,
      prompt: 'Correct the error: "I am looking forward to see you soon."',
      points: 2,
      expectedAnswers: ['I am looking forward to seeing you soon.', "I'm looking forward to seeing you soon."],
      explanationTk: '"look forward to" predlogdan soň gerund (-ing) alýar.',
    },
  ];

  const secFItems: ChallengeQuestionItem[] = [0, 1].map((i) => {
    const ex = unit.examples[i % Math.max(1, unit.examples.length)];
    return {
      id: `ch-off-${now}-f-${i}`,
      prompt: ex ? ex.tk : 'Yzygiderli gaýtalamak düşünmäni güýçlendirýär.',
      points: 2,
      expectedAnswers: [ex ? ex.en : 'Consistent review strengthens comprehension.'],
      explanationTk: ex ? `Dogry görnüşi: ${ex.en}` : unit.summaryTk,
    };
  });

  const sections: ChallengeSection[] = [
    {
      code: 'A',
      title: 'Complete the Form',
      instructionsTk: uiLoc(uiLang, 'Boşluklary dogry grammatik görnüş bilen dolduryň.', 'Заполните пропуски правильной грамматической формой.', 'Fill in each blank with the accurate form.'),
      totalPoints: secAItems.reduce((s, x) => s + x.points, 0),
      items: secAItems,
    },
    {
      code: 'B',
      title: 'Transformations',
      instructionsTk: uiLoc(uiLang, 'Sözlemleri talap edilýän görnüşe öwrüň.', 'Преобразуйте предложения в нужную форму.', 'Transform the sentences as instructed.'),
      totalPoints: secBItems.reduce((s, x) => s + x.points, 0),
      items: secBItems,
    },
    {
      code: 'C',
      title: 'Question Formation',
      instructionsTk: uiLoc(uiLang, 'Berlen sözlerden dogry iňlisçe sorag düzüň.', 'Составьте грамматически правильные вопросы.', 'Form complete questions from the cues.'),
      totalPoints: secCItems.reduce((s, x) => s + x.points, 0),
      items: secCItems,
    },
    {
      code: 'D',
      title: 'Short Answers',
      instructionsTk: uiLoc(uiLang, 'Soraglara gysga dogry jogap ýazyň.', 'Напишите краткие ответы.', 'Write accurate short answers.'),
      totalPoints: secDItems.reduce((s, x) => s + x.points, 0),
      items: secDItems,
    },
    {
      code: 'E',
      title: 'Error Correction',
      instructionsTk: uiLoc(uiLang, 'Sözlemdäki ýalňyşlygy tapyp doly dogry görnüşini ýazyň.', 'Найдите ошибку и напишите исправленное предложение.', 'Spot the error and write the corrected sentence.'),
      totalPoints: secEItems.reduce((s, x) => s + x.points, 0),
      items: secEItems,
    },
    {
      code: 'F',
      title: 'Academic Translation',
      instructionsTk: uiLoc(uiLang, 'Sözlemi iňlis diline takyk terjime ediň.', 'Точно переведите предложение на английский.', 'Translate accurately into natural English.'),
      totalPoints: secFItems.reduce((s, x) => s + x.points, 0),
      items: secFItems,
    },
  ];

  const totalPoints = sections.reduce((s, sec) => s + sec.totalPoints, 0);

  return {
    id: `ch-off-${unitId}-${difficulty.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
    unitId,
    unitRange,
    difficulty,
    testNumber: nextTestNumber,
    title: `${difficulty} Offline AI Test №${nextTestNumber} — ${unitRange}`,
    cefrLabel: meta.cefr,
    totalPoints,
    introTk: uiLoc(
      uiLang,
      `${unitRange} (${unitTitleEn}) boýunça Offline AI tarapyndan döredilen TOEFL 5.0+ taýýarlyk synagy.`,
      `Тест подготовки к TOEFL 5.0+ по теме ${unitRange} (${unitTitleEn}), созданный Offline AI.`,
      `Offline AI-generated TOEFL 5.0+ practice test for ${unitRange} (${unitTitleEn}).`
    ),
    rulesTk: [
      uiLoc(uiLang, 'Her bölümi ünsli okaň we doly jogap ýazyň.', 'Внимательно читайте инструкции каждого раздела.', 'Read each section carefully before answering.'),
      uiLoc(uiLang, 'TOEFL 5.0+ üçin iň az 80% netije gazanmaga çalşyň.', 'Для цели TOEFL 5.0+ стремитесь к 80%+.', 'Aim for 80%+ accuracy to reach your TOEFL 5.0+ target.'),
    ],
    sections,
    createdAt: now,
    source: 'starter',
  };
}

function buildOfflineListeningTrack(params: {
  level: CEFRLevel;
  topic: string;
  speakerMode: 'monologue' | 'dialogue';
}): { item: ListeningItem } {
  const { level, topic, speakerMode } = params;
  const now = Date.now();
  const cleanTopic = topic.trim() || 'academic study habits';

  // Pick a relevant starter track only if topic isn't customized; otherwise synthesize custom topic track
  const isDefaultTopic = /academic and everyday life/i.test(cleanTopic);
  if (isDefaultTopic) {
    const levelMatches = STARTER_LISTENING_ITEMS.filter((x) => x.level === level);
    if (levelMatches.length > 0) {
      const picked = levelMatches[Math.floor(Math.random() * levelMatches.length)];
      return {
        item: {
          ...picked,
          id: `l-off-${level.toLowerCase()}-${now}`,
          title: `${picked.title} (Variant)`,
          createdAt: now,
        },
      };
    }
  }

  const sentences: SentencePair[] =
    speakerMode === 'dialogue'
      ? [
          {
            en: `Have you started preparing our presentation on ${cleanTopic}?`,
            tk: `Siz "${cleanTopic}" baradaky tanyşdyryşymyzy taýýarlamaga başladyňyzmy?`,
            ru: `Вы уже начали готовить нашу презентацию по теме «${cleanTopic}»?`,
          },
          {
            en: `Yes, I gathered three reliable sources from the university library this morning.`,
            tk: `Hawa, men şu gün irden uniwersitet kitaphanasyndan üç sany ygtybarly çeşme ýygnadym.`,
            ru: `Да, сегодня утром я собрал три надёжных источника в университетской библиотеке.`,
          },
          {
            en: `That is great because clear examples make ${cleanTopic} much easier for the audience to understand.`,
            tk: `Bu örän gowy, sebäbi aýdyň mysallar diňleýjilere "${cleanTopic}" temasyny has aňsat düşünmäge kömek edýär.`,
            ru: `Это отлично, потому что ясные примеры помогают аудитории гораздо легче понять тему «${cleanTopic}».`,
          },
          {
            en: `Let us meet at four o'clock tomorrow to practice our timing before Friday's seminar.`,
            tk: `Geliň, anna güni seminardan öň wagtymyzy barlamak üçin ertir sagat dörtde duşuşalyň.`,
            ru: `Давай встретимся завтра в четыре часа, чтобы отрепетировать время перед пятничным семинаром.`,
          },
        ]
      : [
          {
            en: `Today we are exploring how ${cleanTopic} shapes effective daily learning.`,
            tk: `Şu gün biz "${cleanTopic}" temasynyň netijeli gündelik okuwa nähili täsir edýändigini öwrenýäris.`,
            ru: `Сегодня мы изучаем, как «${cleanTopic}» влияет на эффективное ежедневное обучение.`,
          },
          {
            en: `Researchers have found that breaking big goals into twenty-minute sessions improves long-term memory.`,
            tk: `Alymlar uly maksatlary ýigrimi minutlyk tapgyrlara bölmegiň uzak möhletli ýady güýçlendirýändigini anykladylar.`,
            ru: `Исследователи выяснили, что деление больших целей на двадцатиминутные сессии улучшает долговременную память.`,
          },
          {
            en: `When students review key vocabulary in real sentences, comprehension increases noticeably within two weeks.`,
            tk: `Okuwçylar esasy sözleri hakyky sözlemlerde gaýtalanlarynda, düşünmek başarnygy iki hepdäniň içinde görnetin ýokarlanýar.`,
            ru: `Когда студенты повторяют ключевые слова в реальных предложениях, понимание заметно растёт за две недели.`,
          },
          {
            en: `Finally, recording short spoken reflections helps learners connect ${cleanTopic} with natural communication.`,
            tk: `Ahyrynda bolsa, gysga ses ýazgylary etmek "${cleanTopic}" temasyny tebigy gepleşik bilen baglanyşdyrmaga kömek edýär.`,
            ru: `Наконец, запись коротких устных комментариев помогает связать тему «${cleanTopic}» с живым общением.`,
          },
        ];

  const questions: ComprehensionQuestion[] = [
    {
      id: `lq-off-${now}-1`,
      question:
        speakerMode === 'dialogue'
          ? `Where did the second speaker find sources about ${cleanTopic}?`
          : `What technique improves long-term memory according to the talk?`,
      options:
        speakerMode === 'dialogue'
          ? [
              'At the university library',
              'At a train station',
              'Inside a sports stadium',
              'On a cooking show',
            ]
          : [
              'Dividing goals into 20-minute sessions',
              'Skipping all written exercises',
              'Studying only once a month',
              'Memorizing isolated letters without words',
            ],
      correctIndex: 0,
      explanationTk:
        speakerMode === 'dialogue'
          ? 'Söhbetdeş çeşmeleri uniwersitet kitaphanasyndan (university library) tapandygyny aýdýar.'
          : 'Uly maksatlary 20 minutlyk tapgyrlara bölmek uzak möhletli ýady gowulandyrýar.',
      explanationRu:
        speakerMode === 'dialogue'
          ? 'Собеседник нашёл источники в университетской библиотеке.'
          : 'Разделение целей на 20-минутные сессии улучшает долговременную память.',
      explanationEn:
        speakerMode === 'dialogue'
          ? 'The speaker says the sources came from the university library.'
          : 'Breaking big goals into 20-minute sessions boosts long-term memory.',
    },
    {
      id: `lq-off-${now}-2`,
      question:
        speakerMode === 'dialogue'
          ? 'When do the speakers plan to meet and practice?'
          : 'How long does it take for comprehension to improve noticeably when reviewing words in sentences?',
      options:
        speakerMode === 'dialogue'
          ? ['Saturday midnight', "Tomorrow at four o'clock", 'Next month', 'Last Monday']
          : ['Within two weeks', 'After five years', 'Only after retirement', 'Never'],
      correctIndex: speakerMode === 'dialogue' ? 1 : 0,
      explanationTk:
        speakerMode === 'dialogue'
          ? "Olar ertir sagat dörtde (tomorrow at four o'clock) duşuşmagy meýilleşdirýärler."
          : 'Iki hepdäniň içinde (within two weeks) düşünmek görnetin ýokarlanýar.',
      explanationRu:
        speakerMode === 'dialogue'
          ? 'Они планируют встретиться завтра в четыре часа.'
          : 'Понимание заметно растёт в течение двух недель.',
      explanationEn:
        speakerMode === 'dialogue'
          ? "They agree to meet at four o'clock tomorrow."
          : 'The talk mentions noticeable improvement within two weeks.',
    },
    {
      id: `lq-off-${now}-3`,
      question:
        speakerMode === 'dialogue'
          ? 'Why do they want clear examples in the presentation?'
          : 'What helps connect the topic to natural communication?',
      options: [
        'To confuse the audience',
        'To make the topic easier to understand',
        'To shorten the seminar to one minute',
        'To avoid answering questions',
      ],
      correctIndex: speakerMode === 'dialogue' ? 1 : 0,
      explanationTk:
        speakerMode === 'dialogue'
          ? 'Aýdyň mysallar diňleýjilere temany has aňsat düşünmäge kömek edýär.'
          : 'Gysga ses ýazgylaryny etmek (recording spoken reflections) gepleşik bilen baglanyşdyrýar.',
      explanationRu:
        speakerMode === 'dialogue'
          ? 'Ясные примеры помогают аудитории лучше понять тему.'
          : 'Короткие устные записи связывают материал с живой речью.',
      explanationEn:
        speakerMode === 'dialogue'
          ? 'Clear examples make it much easier for the audience to understand.'
          : 'Recording spoken reflections builds natural fluency.',
    },
  ];

  // Fix question 3 options nicely for monologue so correct option isn't confusing
  if (speakerMode === 'monologue') {
    questions[2] = {
      ...questions[2],
      options: [
        'Recording short spoken reflections',
        'Deleting all study notes',
        'Reading without ever speaking',
        'Ignoring pronunciation completely',
      ],
      correctIndex: 0,
    };
  }

  return {
    item: {
      id: `l-off-${level.toLowerCase()}-${now}`,
      title: `${cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1)} (${level})`,
      level,
      speakerMode,
      transcript: sentences.map((s) => s.en).join(' '),
      translationTk: sentences.map((s) => s.tk).join(' '),
      translationRu: sentences.map((s) => s.ru || '').join(' '),
      sentences,
      questions,
      createdAt: now,
      source: 'starter',
    },
  };
}

function buildOfflineCefrExam(targetLevelRaw: string): { paper: CefrExamPaper } {
  const target = (targetLevelRaw || 'B1').toUpperCase();
  const validLevel: CEFRLevel | 'PLACEMENT' =
    target === 'PLACEMENT' || ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(target)
      ? (target as CEFRLevel | 'PLACEMENT')
      : 'B1';
  const now = Date.now();
  const basePaper =
    CEFR_LEVEL_EXAMS.find((p) => p.targetLevel === validLevel) || CEFR_LEVEL_EXAMS[1];

  const poolVocab = STARTER_WORDS.filter((w) =>
    validLevel === 'PLACEMENT' ? true : w.level === validLevel
  );
  const vocabTarget = poolVocab[Math.floor(Math.random() * poolVocab.length)] || STARTER_WORDS[0];
  const distractors = STARTER_WORDS.filter((w) => w.word !== vocabTarget.word)
    .slice(0, 3)
    .map((w) => w.turkmenTranslation.split(',')[0].trim());

  const grammarUnitPool = GRAMMAR_UNITS.filter((u) =>
    validLevel === 'PLACEMENT' || validLevel === 'B2' || validLevel === 'C1' || validLevel === 'C2'
      ? u.level === 'B1' || u.level === 'A2'
      : u.level === validLevel
  );
  const gUnit = grammarUnitPool[Math.floor(Math.random() * Math.max(1, grammarUnitPool.length))] || GRAMMAR_UNITS[0];
  const gItem = gUnit.practice[0];

  const listeningTrack =
    STARTER_LISTENING_ITEMS.find((l) => l.level === validLevel) || STARTER_LISTENING_ITEMS[1];

  const questions: CefrExamQuestion[] = [
    {
      id: `ce-off-${now}-0`,
      skill: 'vocab',
      prompt: `Select the accurate Turkmen meaning of "${vocabTarget.word}" (${vocabTarget.level}):`,
      options: [vocabTarget.turkmenTranslation.split(',')[0].trim(), ...distractors],
      correctIndex: 0,
      explanationTk: `"${vocabTarget.word}" — "${vocabTarget.turkmenTranslation}". Mysal: ${vocabTarget.examples[0]?.en || ''}`,
      explanationRu: `"${vocabTarget.word}" — "${vocabTarget.russianTranslation || ''}".`,
      explanationEn: `"${vocabTarget.word}": ${vocabTarget.englishDefinition || ''}`,
    },
    {
      id: `ce-off-${now}-1`,
      skill: 'vocab',
      prompt: `Choose the best word to complete: "${(vocabTarget.examples[0]?.en || `She stayed ${vocabTarget.word}.`).replace(new RegExp(vocabTarget.word, 'i'), '_____')}"`,
      options: [
        vocabTarget.word,
        STARTER_WORDS[1]?.word || 'comprehend',
        STARTER_WORDS[2]?.word || 'persistent',
        STARTER_WORDS[3]?.word || 'essential',
      ].map((x, idx, arr) => (idx > 0 && x === vocabTarget.word ? 'remarkable' : arr[idx])),
      correctIndex: 0,
      explanationTk: `Kontekst boýunça "${vocabTarget.word}" iň laýyk sözdir.`,
      explanationRu: `По контексту подходит слово "${vocabTarget.word}".`,
      explanationEn: `"${vocabTarget.word}" fits the context naturally.`,
    },
    {
      id: `ce-off-${now}-2`,
      skill: 'grammar',
      prompt: gItem
        ? `${gItem.promptTk}: "${gItem.englishTemplate}"`
        : 'Choose the correct form: "Neither of the essays ___ finished yet."',
      options: gItem?.options?.length
        ? gItem.options
        : [gItem?.expectedAnswers[0] || 'is', 'are', 'were', 'have'],
      correctIndex: 0,
      explanationTk: gItem?.explanationTk || 'Grammar düzgünine görä dogry görnüşi saýlaň.',
      explanationRu: 'Выберите правильную форму по правилам грамматики.',
      explanationEn: 'Apply the target unit grammar rule carefully.',
    },
    ...(basePaper?.questions || []).slice(3, 7).map((q, idx) => ({
      ...q,
      id: `ce-off-${now}-base-${idx}`,
    })),
    {
      id: `ce-off-${now}-7`,
      skill: 'listening',
      audioScript: listeningTrack.transcript,
      prompt: listeningTrack.questions[0]?.question || 'What is the main focus of the audio?',
      options: listeningTrack.questions[0]?.options || ['Study habits', 'Weather', 'Cooking', 'Sports'],
      correctIndex: listeningTrack.questions[0]?.correctIndex ?? 0,
      explanationTk: listeningTrack.questions[0]?.explanationTk || listeningTrack.translationTk,
      explanationRu: listeningTrack.questions[0]?.explanationRu || listeningTrack.translationRu,
      explanationEn: listeningTrack.questions[0]?.explanationEn || 'Listen carefully for the core detail.',
    },
  ];

  return {
    paper: {
      id: `cefr-off-${validLevel.toLowerCase()}-${now}`,
      targetLevel: validLevel,
      title: `CEFR ${validLevel} Offline AI Exam`,
      subtitleTk: `Offline AI tarapyndan 4 başarnyk boýunça düzülen ${validLevel} synagy.`,
      subtitleRu: `Экзамен уровня ${validLevel} по 4 навыкам (Offline AI).`,
      subtitleEn: `Offline AI ${validLevel} 4-skill diagnostic exam.`,
      passPct: validLevel === 'C1' || validLevel === 'C2' ? 80 : 70,
      questions,
      createdAt: now,
      source: 'starter',
    },
  };
}

function buildErrorDrillOffline(
  category: MistakeCategory,
  sampleMistakes: Array<{ topic?: string; userAnswer?: string; expectedAnswer?: string }>,
  uiLang: AppLanguage
) {
  const rules: Record<MistakeCategory, { tk: string; ru: string; en: string }> = {
    articles: {
      tk: 'Näbelli zatlar üçin "a/an", belli ýa-da öň agzalan zatlar üçin "the" ulanylýar. Çekimli ses bilen başlanýan sözleriň öňünde "an" goýulýar.',
      ru: 'Используйте "a/an" для неопределённых исчисляемых существительных и "the" для конкретных или уже упомянутых предметов.',
      en: 'Use "a/an" for non-specific singular countable nouns and "the" when both speaker and listener know the exact item.',
    },
    prepositions: {
      tk: 'Wagt we ýer predloglary: "at" (takyk wagt/nokat), "on" (günler/üst), "in" (aýlar/ýyllar/iç).',
      ru: 'Предлоги: "at" — точное время/точка, "on" — дни и поверхности, "in" — месяцы, годы и внутри пространства.',
      en: 'Use "at" for exact times/points, "on" for days/surfaces, and "in" for months, years, and enclosed spaces.',
    },
    tenses: {
      tk: 'Adaty işler üçin Present Simple, tamamlanan geçmiş üçin Past Simple, häzire täsir edýän iş üçin Present Perfect ulanylýar.',
      ru: 'Present Simple — регулярные действия, Past Simple — завершённое прошлое, Present Perfect — связь прошлого с настоящим.',
      en: 'Match time markers carefully: "yesterday/ago" takes Past Simple, while "already/since/for" calls for Present Perfect.',
    },
    word_order: {
      tk: 'Iňlis sözlem tertibi: Eýe + Işlik + Doldurgyç (SVO). Sorag sözleminde kömekçi işlik eýeden öňe geçýär.',
      ru: 'Базовый порядок слов в английском: Подлежащее + Сказуемое + Дополнение (SVO). В вопросах вспомогательный глагол стоит перед подлежащим.',
      en: 'Standard English follows Subject + Verb + Object; place auxiliaries before the subject in questions.',
    },
    subject_verb: {
      tk: '"He/She/It", "Each", "Neither of" ýaly birlik san eýeler häzirki zamanda -s/-es ýa-da "is/has" alýar.',
      ru: 'Подлежащие "He/She/It", "Each", "Neither of" требуют форму глагола в единственном числе (-s/-es, is, has).',
      en: 'Singular subjects (including "each", "everyone", "neither of") require singular verbs (-s, is, has).',
    },
    vocabulary: {
      tk: 'Sözleri kontekstdäki manysyna we predloglaryna görä saýlaň.',
      ru: 'Выбирайте слова с учётом их значения в контексте и устойчивых сочетаний.',
      en: 'Pay attention to collocations and exact contextual meaning rather than literal translation.',
    },
    listening: {
      tk: 'Diňlände esasy maglumatlara (kim, nirede, haçan, näme üçin) we inkär sözlerine üns beriň.',
      ru: 'При аудировании обращайте внимание на ключевые факты (кто, где, когда) и отрицания.',
      en: 'Focus on signal words, contrasts ("however", "actually"), and specific times or places.',
    },
    pronunciation: {
      tk: 'Söz basymyny we uzyn/gysga çekimlileri deňeşdirip, shadowing režiminde sesli gaýtalaň.',
      ru: 'Следите за словесным ударением и длительностью гласных, повторяйте вслух в режиме shadowing.',
      en: 'Focus on syllable stress and linking between words during shadowing practice.',
    },
    comprehension: {
      tk: 'Tekstdäki sebäp-netije baglanyşyklaryny we esasy pikiri jikme-jik barlaň.',
      ru: 'Проверяйте причинно-следственные связи и ключевую мысль прямо по тексту.',
      en: 'Verify inferences directly against evidence in the passage.',
    },
    grammar: {
      tk: 'Sözlemiň eýesini, zamanyny we kömekçi işligini birwagtda barlaň.',
      ru: 'Проверяйте подлежащее, время глагола и вспомогательный глагол одновременно.',
      en: 'Check subject agreement, tense markers, and verb patterns together.',
    },
    other: {
      tk: 'Iň köp gaýtalanýan ýalňyşlyklarynyz boýunça gysga maşklary işläň.',
      ru: 'Отработайте типичные ошибки с помощью коротких целевых заданий.',
      en: 'Practice these core structures to eliminate recurring slips.',
    },
  };

  const bank: Record<MistakeCategory, Array<{ prompt: string; options: string[]; correctIndex: number; explanation: string }>> = {
    prepositions: [
      { prompt: 'The TOEFL briefing starts ___ 9:30 a.m.', options: ['at', 'on', 'in', 'to'], correctIndex: 0, explanation: 'Use "at" with exact clock times.' },
      { prompt: 'Our study group meets ___ Tuesday afternoons.', options: ['on', 'at', 'in', 'by'], correctIndex: 0, explanation: 'Use "on" with days of the week.' },
      { prompt: 'She moved to Ashgabat ___ 2022.', options: ['in', 'on', 'at', 'for'], correctIndex: 0, explanation: 'Use "in" with years and months.' },
      { prompt: 'The students are looking forward ___ the speaking workshop.', options: ['to', 'for', 'at', 'on'], correctIndex: 0, explanation: '"look forward to" always takes "to".' },
      { prompt: 'He succeeded ___ solving the puzzle offline.', options: ['in', 'on', 'at', 'with'], correctIndex: 0, explanation: '"succeed in + -ing" is the fixed collocation.' },
      { prompt: 'Please concentrate ___ the main idea of paragraph two.', options: ['on', 'in', 'at', 'by'], correctIndex: 0, explanation: '"concentrate on" is the standard preposition.' },
      { prompt: 'We discussed the assignment ___ dinner.', options: ['during', 'while', 'between', 'into'], correctIndex: 0, explanation: '"during" precedes a noun phrase.' },
      { prompt: 'The library is right ___ the corner from the science building.', options: ['around', 'among', 'between', 'during'], correctIndex: 0, explanation: '"around the corner" means very nearby.' },
    ],
    articles: [
      { prompt: 'She wants to become ___ engineer after university.', options: ['an', 'a', 'the', '—'], correctIndex: 0, explanation: 'Use "an" before vowel sounds like "engineer".' },
      { prompt: '___ sun rises earlier in June.', options: ['The', 'A', 'An', '—'], correctIndex: 0, explanation: 'Unique objects (the sun, the moon) take "the".' },
      { prompt: 'He is ___ honest student who checks his own work.', options: ['an', 'a', 'the', '—'], correctIndex: 0, explanation: '"honest" starts with a silent h, so it begins with a vowel sound ("an honest").' },
      { prompt: 'We read a story. ___ story took place in Barcelona.', options: ['The', 'A', 'An', '—'], correctIndex: 0, explanation: 'Use "the" when referring to something already mentioned.' },
      { prompt: 'It takes ___ hour to finish the full TOEFL practice test.', options: ['an', 'a', 'the', '—'], correctIndex: 0, explanation: '"hour" starts with a vowel sound -> "an hour".' },
      { prompt: '___ knowledge is essential for academic growth.', options: ['— (no article)', 'A', 'An', 'Many'], correctIndex: 0, explanation: 'General uncountable nouns do not take an article.' },
      { prompt: 'Please close ___ window next to your desk.', options: ['the', 'a', 'an', '—'], correctIndex: 0, explanation: 'Both speakers know which specific window -> "the".' },
      { prompt: 'There is ___ university campus near the park.', options: ['a', 'an', 'the', '—'], correctIndex: 0, explanation: '"university" begins with a /j/ consonant sound -> "a university".' },
    ],
    tenses: [
      { prompt: 'By the time we arrived, the lecture ___ already started.', options: ['had', 'has', 'was', 'is'], correctIndex: 0, explanation: 'Past Perfect ("had started") shows an earlier past action.' },
      { prompt: 'She ___ in this laboratory since 2021.', options: ['has worked', 'worked', 'works', 'is working'], correctIndex: 0, explanation: '"since 2021" links past to present -> Present Perfect.' },
      { prompt: 'Yesterday, Armando ___ us at the airport.', options: ['met', 'meets', 'has met', 'meeting'], correctIndex: 0, explanation: '"Yesterday" requires Past Simple ("met").' },
      { prompt: 'Look! The bus ___ right now.', options: ['is arriving', 'arrived', 'arrives', 'has arrived'], correctIndex: 0, explanation: '"Look! / right now" signals Present Continuous.' },
      { prompt: 'If it rains tomorrow, we ___ stay indoors.', options: ['will', 'would', 'did', 'had'], correctIndex: 0, explanation: 'First Conditional uses Present Simple + "will".' },
      { prompt: 'Every morning he ___ twenty new English phrases.', options: ['reviews', 'review', 'reviewing', 'reviewed'], correctIndex: 0, explanation: 'Habitual action ("every morning") + singular subject -> "reviews".' },
      { prompt: 'While I ___ reading, my phone battery died.', options: ['was', 'am', 'were', 'had'], correctIndex: 0, explanation: 'Interrupted background action -> Past Continuous ("was reading").' },
      { prompt: 'Have you ever ___ a podcast in English?', options: ['recorded', 'record', 'recording', 'records'], correctIndex: 0, explanation: '"Have you ever + past participle" -> "recorded".' },
    ],
    subject_verb: [
      { prompt: 'Neither of the answers ___ completely accurate.', options: ['is', 'are', 'were', 'have'], correctIndex: 0, explanation: '"Neither of..." takes a singular verb ("is").' },
      { prompt: 'Each student ___ a personal study plan.', options: ['receives', 'receive', 'receiving', 'are receiving'], correctIndex: 0, explanation: '"Each" is singular -> "receives".' },
      { prompt: 'The quality of these audio recordings ___ excellent.', options: ['is', 'are', 'were', 'be'], correctIndex: 0, explanation: 'The head noun is "quality" (singular) -> "is".' },
      { prompt: 'Everyone in our class ___ preparing for TOEFL 5.0+.', options: ['is', 'are', 'were', 'have'], correctIndex: 0, explanation: '"Everyone" is always singular -> "is".' },
      { prompt: 'The news about the scholarship ___ encouraging.', options: ['is', 'are', 'were', 'have been'], correctIndex: 0, explanation: '"News" is uncountable and singular -> "is".' },
      { prompt: 'My friend, together with his colleagues, ___ organizing a workshop.', options: ['is', 'are', 'were', 'have'], correctIndex: 0, explanation: 'Phrases like "together with..." do not make a singular subject plural.' },
      { prompt: 'There ___ several useful examples in Chapter 2.', options: ['are', 'is', 'was', 'has'], correctIndex: 0, explanation: 'Plural noun "examples" takes "are".' },
      { prompt: 'Mathematics ___ analytical thinking.', options: ['requires', 'require', 'are requiring', 'have required'], correctIndex: 0, explanation: 'Academic subjects ending in -ics ("mathematics") are singular.' },
    ],
    word_order: [
      { prompt: 'Which question has correct English word order?', options: ['Where does Julia work?', 'Where Julia works?', 'Where works Julia?', 'Where does Julia works?'], correctIndex: 0, explanation: 'Question order: Wh-word + does + subject + base verb.' },
      { prompt: 'Choose the natural sentence:', options: ['I always review my notes before bed.', 'Always I review before bed my notes.', 'I review my always notes before bed.', 'My notes review always I before bed.'], correctIndex: 0, explanation: 'Frequency adverbs ("always") go before the main verb.' },
      { prompt: 'Select the accurate indirect question:', options: ['Could you tell me where the station is?', 'Could you tell me where is the station?', 'Could you tell where is station?', 'Tell me where is the station could you?'], correctIndex: 0, explanation: 'Indirect questions keep Subject + Verb order ("where the station is").' },
      { prompt: 'Choose the correct negative sentence:', options: ["She doesn't have enough time today.", "She not has enough time today.", "She doesn't has enough time today.", "Doesn't she have enough time today."], correctIndex: 0, explanation: 'Negative Present Simple: doesn’t + base verb.' },
      { prompt: 'Which adverb placement is most natural?', options: ['They have already completed five units.', 'They already have completed five units.', 'They have completed units five already.', 'Have they completed already five units.'], correctIndex: 0, explanation: '"already" goes between "have" and the past participle.' },
      { prompt: 'Select the well-formed comparative:', options: ['This explanation is much clearer than before.', 'This explanation much is clearer than before.', 'Clearer is this explanation much than before.', 'This explanation is more clearer than before.'], correctIndex: 0, explanation: 'Put "much" right before the comparative adjective "clearer".' },
      { prompt: 'Choose the natural TOEFL sentence:', options: ['Not only did she finish early, but she also checked every answer.', 'Not only she finished early, but also checked every answer.', 'She not only did finish early, checked every answer.', 'Early did not only she finish.'], correctIndex: 0, explanation: 'Negative inversion: "Not only + auxiliary + subject + verb".' },
      { prompt: 'Which order of adjectives is natural?', options: ['a small brown leather notebook', 'a leather brown small notebook', 'a brown leather small notebook', 'a small leather brown notebook'], correctIndex: 0, explanation: 'Size -> Color -> Material.' },
    ],
    vocabulary: [],
    listening: [],
    pronunciation: [],
    comprehension: [],
    grammar: [],
    other: [],
  };

  let questions = bank[category];
  if (!questions || questions.length === 0) {
    questions = [
      ...bank.tenses.slice(0, 3),
      ...bank.prepositions.slice(0, 3),
      ...bank.subject_verb.slice(0, 2),
    ];
  }

  // Prepend sample mistake item if available
  const enrichedQuestions = questions.map((q, idx) => {
    const sample = sampleMistakes[idx];
    if (idx === 0 && sample?.expectedAnswer && sample?.userAnswer && sample.expectedAnswer !== sample.userAnswer) {
      return {
        id: `drill-${category}-sample-0`,
        prompt: `Review your recent mistake (${sample.topic || category}): Which option is the correct form instead of "${sample.userAnswer}"?`,
        options: [
          sample.expectedAnswer,
          sample.userAnswer,
          `${sample.expectedAnswer} (incorrect tense)`,
          'None of the above',
        ],
        correctIndex: 0,
        explanation: `Correct form: "${sample.expectedAnswer}".`,
      };
    }
    return {
      id: `drill-${category}-${idx}`,
      ...q,
    };
  });

  const ruleText = rules[category]?.[uiLang] || rules.grammar[uiLang];
  return {
    ruleSummary: ruleText,
    questions: enrichedQuestions.slice(0, 8),
  };
}

export async function executeOfflineAiFallback(
  url: string,
  body: Record<string, unknown>
): Promise<Response> {
  const path = url.split('?')[0];
  const uiLang: AppLanguage =
    body.uiLang === 'ru' || body.uiLang === 'en' ? body.uiLang : 'tk';

  const okJson = (data: unknown) =>
    new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'x-dilci-ai-source': 'offline-engine',
      },
    });

  if (path === '/api/word/analyze') {
    const rawWord = String(body.word || '').trim();
    const ctx = String(body.contextSentence || '').trim();
    return okJson(lookupWordOffline(rawWord, ctx));
  }

  if (path === '/api/words/localize-batch') {
    const inputWords = Array.isArray(body.words) ? body.words : [];
    const items = inputWords.map((w: Record<string, unknown>) => {
      const resolved = lookupWordOffline(String(w.word || ''));
      const exList = Array.isArray(w.examples) ? w.examples : [];
      const examplesTk = exList.map((ex: { en?: string; tk?: string }) =>
        ex?.tk?.trim() ? ex.tk : translateSentenceOfflineText(String(ex?.en || '')).tk
      );
      const examplesRu = exList.map((ex: { en?: string; ru?: string }) =>
        ex?.ru?.trim() ? ex.ru : translateSentenceOfflineText(String(ex?.en || '')).ru
      );
      return {
        id: String(w.id || ''),
        turkmenTranslation: String(w.turkmenTranslation || '').trim() || resolved.turkmenTranslation,
        russianTranslation: String(w.russianTranslation || '').trim() || resolved.russianTranslation,
        englishDefinition: String(w.englishDefinition || '').trim() || resolved.englishDefinition,
        examplesTk,
        examplesRu,
      };
    });
    return okJson({ items });
  }

  if (path === '/api/text/analyze') {
    const rawText = normalizePdfText(String(body.text || body.rawText || '')).slice(0, 30000);
    const titleInput = String(body.title || '').trim();
    const sentencesEn = splitSentencesFallback(rawText);
    const uniqueTokens = extractUniqueWordTokens(rawText).slice(0, 700);

    const glossaryEntries: Array<WordGlossaryEntry> = uniqueTokens.map((tok) => {
      const info = lookupWordOffline(tok, sentencesEn[0] || '');
      return {
        word: tok,
        lemma: info.lemma || tok,
        partOfSpeech: info.partOfSpeech,
        level: info.level,
        tk: info.turkmenTranslation,
        ru: info.russianTranslation,
        en: info.englishDefinition,
        transcription: info.transcription,
        phoneticGuide: info.phoneticGuide,
        exampleEn: info.examples[0]?.en,
        exampleTk: info.examples[0]?.tk,
      };
    });

    const glossMap: Record<string, WordGlossaryEntry> = {};
    for (const g of glossaryEntries) glossMap[g.word] = g;

    const sentences: SentencePair[] = sentencesEn.map((en) => {
      const tr = translateSentenceOfflineText(en, glossMap);
      return { en, tk: tr.tk, ru: tr.ru };
    });

    const fullTranslation = sentences.map((s) => s.tk).filter(Boolean).join(' ');
    const fullTranslationRu = sentences.map((s) => s.ru).filter(Boolean).join(' ');
    const fullTranslationEn =
      sentencesEn.slice(0, 2).join(' ') || rawText.slice(0, 240);

    const title =
      titleInput ||
      (sentencesEn[0]
        ? sentencesEn[0].split(/\s+/).slice(0, 6).join(' ').replace(/[.!?]+$/, '')
        : 'Offline Text');

    return okJson({
      title,
      level: inferHeuristicCefrLevel(uniqueTokens[0] || 'study'),
      rawText,
      fullTranslation,
      fullTranslationRu,
      fullTranslationEn,
      sentences,
      glossaryEntries,
      comprehensionQuestions: buildComprehensionQuestionsOffline(sentences, glossaryEntries),
    });
  }

  if (path === '/api/text/localize') {
    const sentencesEn = Array.isArray(body.sentencesEn) ? body.sentencesEn.map(String) : [];
    const glossaryItems = Array.isArray(body.glossaryItems) ? body.glossaryItems : [];
    const sentencesTk = sentencesEn.map((en) => translateSentenceOfflineText(en).tk);
    const sentencesRu = sentencesEn.map((en) => translateSentenceOfflineText(en).ru);
    const glossaryLocalized = glossaryItems.map((g: { key?: string; word?: string; tk?: string; ru?: string; en?: string }) => {
      const info = lookupWordOffline(String(g.word || g.key || ''));
      return {
        key: String(g.key || ''),
        tk: g.tk?.trim() || info.turkmenTranslation,
        ru: g.ru?.trim() || info.russianTranslation,
        en: g.en?.trim() || info.englishDefinition,
      };
    });
    return okJson({
      fullTranslationEn: sentencesEn.slice(0, 2).join(' '),
      sentencesTk,
      sentencesRu,
      glossaryLocalized,
    });
  }

  if (path === '/api/glossary/batch') {
    const tokens = Array.isArray(body.tokens) ? body.tokens.map(String) : [];
    const ctx = String(body.context || '');
    const entries = tokens.map((tok) => {
      const info = lookupWordOffline(tok, ctx);
      return {
        word: tok.toLowerCase(),
        lemma: info.lemma,
        partOfSpeech: info.partOfSpeech,
        level: info.level,
        tk: info.turkmenTranslation,
        ru: info.russianTranslation,
        en: info.englishDefinition,
        transcription: info.transcription,
        phoneticGuide: info.phoneticGuide,
      };
    });
    return okJson({ entries });
  }

  if (path === '/api/reader/paragraphs') {
    const rawText = String(body.text || body.rawText || '').trim();
    const rawParas = rawText.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    const blocks =
      rawParas.length > 1
        ? rawParas.slice(0, 8)
        : (() => {
            const sents = splitSentencesFallback(rawText);
            const grouped: string[] = [];
            for (let i = 0; i < sents.length; i += 3) {
              grouped.push(sents.slice(i, i + 3).join(' '));
            }
            return grouped.slice(0, 8);
          })();
    const paragraphs = blocks.map((block, i) => {
      const sents = splitSentencesFallback(block);
      const lead = sents[0] || block.slice(0, 140);
      const keyTerms = Array.from(
        new Set((block.toLowerCase().match(/\b[a-z]{5,}\b/g) || []).filter((w) => w !== 'about' && w !== 'there' && w !== 'which'))
      ).slice(0, 4);
      return {
        index: i + 1,
        mainIdea: lead,
        keyTerms,
        keyWords: keyTerms,
      };
    });
    return okJson({ paragraphs });
  }

  if (path === '/api/game/generate-grammar') {
    const count = Math.min(Number(body.count) || 6, 12);
    const targetLevel = body.level ? String(body.level).toUpperCase() : undefined;
    const unitTopic = String(body.unitTopic || '').toLowerCase();

    const unitMatches = GRAMMAR_UNITS.filter((u) => {
      if (unitTopic && (unitTopic.includes(u.id) || unitTopic.includes(u.unitRange.toLowerCase()) || unitTopic.includes(u.titleEn.toLowerCase()))) {
        return true;
      }
      if (targetLevel && u.level === targetLevel) return true;
      return false;
    });

    const pool: Omit<GrammarQuestion, 'id'>[] = [];
    for (const u of unitMatches.length ? unitMatches : GRAMMAR_UNITS) {
      for (const p of u.practice) {
        pool.push({
          type: 'fill_blank',
          promptTk: p.promptTk,
          englishTemplate: p.englishTemplate,
          expectedAnswers: p.expectedAnswers,
          explanationTk: p.explanationTk,
          topic: `${u.unitRange}: ${u.titleEn}`,
          level: u.level,
          unitRef: u.unitRange,
        });
      }
    }
    for (const sq of STARTER_GRAMMAR_QUESTIONS) {
      pool.push(sq);
    }

    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, count);
    return okJson({ questions: shuffled });
  }

  if (path === '/api/game/evaluate') {
    const userAnswer = String(body.userAnswer || '').trim();
    const expectedAnswers = Array.isArray(body.expectedAnswers) ? body.expectedAnswers.map(String) : [];
    const normUser = normalizeAnswerForOfflineMatch(userAnswer);
    const isCorrect = expectedAnswers.some(
      (exp) => normalizeAnswerForOfflineMatch(exp) === normUser
    );
    return okJson({
      isCorrect,
      correctedAnswer: expectedAnswers[0] || userAnswer,
      explanationTk: isCorrect
        ? uiLoc(uiLang, 'Dogry jogap! Grammatika we söz saýlawy takyk.', 'Верный ответ! Грамматика и лексика точны.', 'Correct answer! Grammar and word choice are accurate.')
        : uiLoc(
            uiLang,
            `Dogry görnüşi: "${expectedAnswers[0] || ''}".`,
            `Правильный вариант: «${expectedAnswers[0] || ''}».`,
            `Expected form: "${expectedAnswers[0] || ''}".`
          ),
      grammarTipTk: uiLoc(
        uiLang,
        'Offline AI barlagy',
        'Проверка Offline AI',
        'Checked by Offline AI'
      ),
    });
  }

  if (path === '/api/grammar/generate-challenge') {
    const test = buildOfflineChallengeTest({
      unitId: String(body.unitId || 'u-1-2'),
      unitRange: String(body.unitRange || 'Units 1–2'),
      unitTitleEn: String(body.unitTitleEn || 'Grammar Practice'),
      unitTitleTk: String(body.unitTitleTk || 'Grammatika'),
      difficulty: (String(body.difficulty || 'Intermediate') as GrammarDifficulty),
      nextTestNumber: Number(body.nextTestNumber) || 1,
      seenPrompts: Array.isArray(body.seenPrompts) ? body.seenPrompts.map(String) : [],
      uiLang,
    });
    return okJson({ test });
  }

  if (path === '/api/grammar/grade-challenge') {
    const sections = Array.isArray(body.sections) ? (body.sections as ChallengeSection[]) : [];
    const userAnswers = (body.userAnswers && typeof body.userAnswers === 'object' ? body.userAnswers : {}) as Record<string, string>;
    let scorePoints = 0;
    let maxPoints = 0;
    const weakSections: string[] = [];
    const itemFeedbacks: Array<{
      itemId: string;
      userAnswer: string;
      isCorrect: boolean;
      earnedPoints: number;
      maxPoints: number;
      correctedAnswer: string;
      explanationTk: string;
    }> = [];

    for (const sec of sections) {
      let secEarned = 0;
      let secMax = 0;
      for (const it of sec.items || []) {
        const ua = String(userAnswers[it.id] || '').trim();
        const normUa = normalizeAnswerForOfflineMatch(ua);
        const isCorrect = (it.expectedAnswers || []).some(
          (exp) => normalizeAnswerForOfflineMatch(exp) === normUa
        );
        const pts = it.points || 1;
        const earned = isCorrect ? pts : 0;
        scorePoints += earned;
        maxPoints += pts;
        secEarned += earned;
        secMax += pts;
        itemFeedbacks.push({
          itemId: it.id,
          userAnswer: ua,
          isCorrect,
          earnedPoints: earned,
          maxPoints: pts,
          correctedAnswer: it.expectedAnswers?.[0] || '',
          explanationTk: it.explanationTk || '',
        });
      }
      if (secMax > 0 && secEarned / secMax < 0.75) {
        weakSections.push(`${sec.code}) ${sec.title}`);
      }
    }

    return okJson({
      scorePoints,
      maxPoints,
      weakSections,
      overallAdviceTk: weakSections.length
        ? uiLoc(
            uiLang,
            `Üns bermeli bölümler: ${weakSections.join(', ')}.`,
            `Разделы для повторения: ${weakSections.join(', ')}.`,
            `Focus areas to review: ${weakSections.join(', ')}.`
          )
        : uiLoc(
            uiLang,
            'Ähli bölümler üstünlikli tabşyryldy!',
            'Все разделы выполнены успешно!',
            'Strong performance across all sections!'
          ),
      itemFeedbacks,
    });
  }

  if (path === '/api/listening/generate') {
    const level: CEFRLevel = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(String(body.level || '').toUpperCase())
      ? (String(body.level).toUpperCase() as CEFRLevel)
      : 'B1';
    const speakerMode = body.speakerMode === 'dialogue' ? 'dialogue' : 'monologue';
    return okJson(
      buildOfflineListeningTrack({
        level,
        topic: String(body.topic || 'academic and everyday life'),
        speakerMode,
      })
    );
  }

  if (path === '/api/speaking/feedback') {
    const targetText = String(body.targetText || '').toLowerCase().split(/\s+/).filter(Boolean);
    const spokenText = String(body.spokenText || '').toLowerCase().split(/\s+/).filter(Boolean);
    const spokenSet = new Set(spokenText);
    const matched = targetText.filter((w) => spokenSet.has(w.replace(/[^a-z0-9']/g, ''))).length;
    const scorePct = targetText.length > 0 ? Math.round((matched / targetText.length) * 100) : 70;
    return okJson({
      scorePct,
      feedbackText: uiLoc(
        uiLang,
        `Offline AI baha: ${scorePct}% gabat geldi.`,
        `Офлайн-оценка: совпадение ${scorePct}%.`,
        `Offline AI evaluation: ${scorePct}% match.`
      ),
      pronunciationTip: 'Read slowly once at 0.8x speed, then match the natural rhythm.',
    });
  }

  if (path === '/api/speaking/coach') {
    const spoken = String(body.userReply || body.spokenText || body.userMessage || '').trim();
    const target = String(body.targetText || '').trim();
    const level = String(body.level || 'B1');
    const scenario = String(body.scenario || 'Daily conversation');

    const spokenTokens = spoken.toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').split(/\s+/).filter(Boolean);
    const refTokens = target.toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').split(/\s+/).filter(Boolean);
    const spokenSet = new Set(spokenTokens);
    const matched = refTokens.filter((w) => spokenSet.has(w)).length;
    const coverage = refTokens.length > 0 ? Math.round((matched / refTokens.length) * 100) : Math.min(92, 58 + spokenTokens.length * 4);
    const grammar = Math.min(95, Math.max(55, (/^[A-Z]/.test(spoken) ? 75 : 65) + (spokenTokens.length >= 6 ? 12 : 0)));
    const vocabulary = Math.min(95, Math.max(55, 58 + new Set(spokenTokens).size * 3));
    const fluency = Math.min(95, Math.max(52, 50 + spokenTokens.length * 3));
    const pronunciation = Math.min(96, Math.max(58, coverage));
    const completeness = Math.min(96, Math.max(50, Math.round((spokenTokens.length / Math.max(6, refTokens.length || 12)) * 90)));
    const coherence = Math.min(95, Math.max(56, spokenTokens.length >= 8 ? 82 : 64));
    const scorePct = Math.round((grammar + vocabulary + fluency + pronunciation + completeness + coherence) / 6);
    const toeflBand = Math.max(1.0, Math.min(6.0, Math.round((1 + (scorePct / 100) * 5) * 2) / 2));

    let nextCoachReply =
      level === 'A1' || level === 'A2'
        ? 'That sounds very clear! Could you tell me one more detail about what you like most?'
        : `Interesting point about ${scenario.toLowerCase()}! How would you explain the main advantage or challenge to someone new?`;

    if (/\b(work|job|study|university|school)\b/i.test(spoken)) {
      nextCoachReply = 'That is a strong connection to work and study. What specific goal are you focusing on this month?';
    } else if (/\b(travel|city|trip|airport|bus|train)\b/i.test(spoken)) {
      nextCoachReply = 'Traveling always brings memorable lessons! What helped you solve unexpected situations during a trip?';
    } else if (/\b(technology|ai|phone|computer|internet)\b/i.test(spoken)) {
      nextCoachReply = 'Technology changes habits quickly. Do you see more benefits or distractions in your daily routine?';
    }

    return okJson({
      evaluation: {
        scorePct,
        toeflBand,
        dimensions: { grammar, vocabulary, fluency, pronunciation, completeness, coherence },
        correctedSentence: spoken.replace(/\bi\b/g, 'I').replace(/^[a-z]/, (c) => c.toUpperCase()),
        feedbackText: uiLoc(
          uiLang,
          `Offline AI Gepleşik Seljermesi (${scorePct}% · TOEFL ~${toeflBand.toFixed(1)}): ${spokenTokens.length} söz ulanyldy.`,
          `Разбор речи Offline AI (${scorePct}% · TOEFL ~${toeflBand.toFixed(1)}): использовано ${spokenTokens.length} слов.`,
          `Offline AI Speech Review (${scorePct}% · TOEFL ~${toeflBand.toFixed(1)}): ${spokenTokens.length} words analyzed.`
        ),
        pronunciationTip:
          'Stress key content words and pause briefly after commas or clauses.',
      },
      nextCoachReply,
    });
  }

  if (path === '/api/writing/evaluate' || path === '/api/writing/v2') {
    const userText = String(body.userText || '').trim();
    const targetWords = Array.isArray(body.targetWords) ? body.targetWords.map(String) : [];
    const promptTitle = String(body.promptTitle || '');
    const matchedPrompt = STARTER_WRITING_PROMPTS.find((p) => p.title === promptTitle);

    const wordsArr = userText.match(/[A-Za-z0-9'’-]+/g) || [];
    const usedTargets = targetWords.filter((tw) =>
      new RegExp(`\\b${tw.toLowerCase()}`, 'i').test(userText.toLowerCase())
    );
    const hasCap = /^[A-Z]/.test(userText);
    const hasEnd = /[.!?]$/.test(userText);
    const hasLowerI = /\bi\b/.test(userText);
    let correctedText = userText.replace(/\bi\b/g, 'I');
    if (correctedText && !/^[A-Z]/.test(correctedText)) {
      correctedText = correctedText.charAt(0).toUpperCase() + correctedText.slice(1);
    }
    if (correctedText && !/[.!?]$/.test(correctedText)) correctedText += '.';

    const minWords = matchedPrompt?.minWords || 12;
    const scorePct = Math.max(
      35,
      Math.min(
        96,
        Math.round(
          Math.min(1, wordsArr.length / Math.max(1, minWords)) * 45 +
            (targetWords.length ? usedTargets.length / targetWords.length : 1) * 30 +
            ((hasCap ? 0.5 : 0) + (hasEnd ? 0.5 : 0)) * 25
        )
      )
    );

    const explanations = [];
    if (!hasCap && userText) {
      explanations.push({
        before: userText.slice(0, 14),
        after: correctedText.slice(0, 14),
        original: userText.slice(0, 14),
        corrected: correctedText.slice(0, 14),
        reason: uiLoc(uiLang, 'Sözlem baş harp bilen başlamalydyr.', 'Предложение должно начинаться с заглавной буквы.', 'Capitalize the first letter of the sentence.'),
      });
    }
    if (hasLowerI) {
      explanations.push({
        before: 'i',
        after: 'I',
        original: 'i',
        corrected: 'I',
        reason: uiLoc(uiLang, '"I" çalyşmasy hemişe baş harp bilen ýazylýar.', 'Местоимение "I" всегда пишется с заглавной буквы.', 'Always capitalize the pronoun "I".'),
      });
    }
    if (!hasEnd && userText) {
      explanations.push({
        before: userText.slice(-10),
        after: `${userText.slice(-10)}.`,
        original: userText.slice(-10),
        corrected: `${userText.slice(-10)}.`,
        reason: uiLoc(uiLang, 'Sözlemiň soňuna nokat goýuň.', 'Поставьте точку в конце предложения.', 'End your sentence with proper punctuation.'),
      });
    }

    const betterVocabulary = [
      { original: 'good', upgraded: 'beneficial / effective', example: 'Consistent review is highly effective.', basic: 'good', academic: 'beneficial', note: 'Stronger academic adjective' },
      { original: 'important', upgraded: 'essential / crucial', example: 'Clear evidence is crucial in academic essays.', basic: 'important', academic: 'crucial', note: 'Higher-band TOEFL vocabulary' },
    ];

    const practiceDrills = [
      {
        prompt: 'Choose the best academic transition: "Online tools are helpful; ___, offline study keeps focus steady."',
        options: ['however', 'because', 'during'],
        answer: 'however',
        expectedAnswer: 'however',
        hint: 'Contrast connector',
      },
      {
        prompt: 'Select the more academic replacement for "very important":',
        options: ['essential', 'small', 'easy'],
        answer: 'essential',
        expectedAnswer: 'essential',
        hint: 'C1/B2 vocabulary',
      },
    ];

    return okJson({
      scorePct,
      correctedText,
      feedbackText: uiLoc(
        uiLang,
        `Offline AI Ýazuw Seljermesi (${scorePct}%): ${wordsArr.length} söz ýazyldy, maksat sözlerden ${usedTargets.length}/${targetWords.length} ulanyldy.`,
        `Оценка письма Offline AI (${scorePct}%): ${wordsArr.length} слов, ключевых слов ${usedTargets.length}/${targetWords.length}.`,
        `Offline AI Writing Review (${scorePct}%): ${wordsArr.length} words, ${usedTargets.length}/${targetWords.length} target words used.`
      ),
      explanations,
      betterVocabulary,
      coherenceScore: Math.min(95, Math.max(58, scorePct)),
      coherenceNote: uiLoc(
        uiLang,
        'Pikiri yzygiderli dowam etdirmek üçin "However", "Moreover", "For example" ýaly baglaýjylary ulanyň.',
        'Для плавной связности используйте связки "However", "Moreover", "For example".',
        'Use linking transitions ("However", "Moreover", "For example") to connect supporting points.'
      ),
      improvedVersion: matchedPrompt?.sampleAnswerEn || correctedText,
      practiceDrills,
      practiceItems: practiceDrills,
    });
  }

  if (path === '/api/exams/generate') {
    return okJson(buildOfflineCefrExam(String(body.targetLevel || 'B1')));
  }

  if (path === '/api/toefl/generate') {
    const section = (String(body.section || 'reading') as ToeflSectionSkill);
    const taskType = (String(body.taskType || 'academic_passage') as Toefl2026TaskType);
    const now = Date.now();
    const matches = TOEFL_2026_STARTER_QUESTIONS.filter(
      (q) => q.taskType === taskType || q.section === section
    );
    const items: ToeflTaskQuestion[] = (matches.length ? matches : TOEFL_2026_STARTER_QUESTIONS)
      .slice(0, 3)
      .map((q, idx) => ({
        ...q,
        id: `t26-off-${now}-${idx}`,
        title: `${q.title} · Offline AI #${(now % 90) + idx + 1}`,
      }));
    return okJson({ items });
  }

  if (path === '/api/errors/drill') {
    const category = (String(body.category || 'prepositions') as MistakeCategory);
    const sampleMistakes = Array.isArray(body.sampleMistakes) ? body.sampleMistakes : [];
    return okJson(buildErrorDrillOffline(category, sampleMistakes, uiLang));
  }

  if (path === '/api/stats/advice') {
    const diag = buildOfflineCoachDiagnosis({
      lang: uiLang,
      words: loadWords(),
      mistakes: Array.isArray(body.mistakes) ? (body.mistakes as MistakeRecord[]) : [],
      challengeAttempts: [],
      grammarProgress: loadGrammarProgress(),
      topicStats: loadTopicStats(),
      writingSubmissions: [],
      cefrExamAttempts: [],
      dailyTasks: {
        dateKey: new Date().toISOString().slice(0, 10),
        unlockedStageIndex: 0,
        stageProgress: {},
        completedDaysCount: 0,
      },
    });
    return okJson({
      summary: `${diag.headline}. ${diag.summary}`,
      patterns: diag.patterns.map((p) => ({
        title: p.title,
        detail: p.detail,
        action: p.action,
      })),
      recommendations: diag.recommendations,
    });
  }

  return okJson({ ok: true, offlineFallback: true });
}
