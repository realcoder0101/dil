import {
  AdaptiveState,
  AppLanguage,
  CefrExamAttempt,
  DailyTasksState,
  GrammarChallengeAttempt,
  GrammarProgressData,
  MistakeCategory,
  MistakeRecord,
  ReadingSpeedRecord,
  TabId,
  ToeflAttemptRecord,
  ToeflSectionSkill,
  TopicStatRecord,
  VocabWord,
  WritingSubmission,
} from '../types';
import { scoreToToeflBand, toeflBandToCefr } from '../data/toefl2026Data';

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * SM-2 inspired Spaced Repetition scheduler tracking intervalDays, easeFactor,
 * avgResponseMs, and contextUsedCount.
 */
export function computeNextSrsUpdate(
  word: VocabWord,
  params: {
    isCorrect: boolean;
    responseMs?: number;
    usedInContext?: boolean;
  }
): VocabWord {
  const now = Date.now();
  const prevEase = word.easeFactor ?? 2.5;
  const prevInterval = word.intervalDays ?? 0;

  let nextEase = prevEase;
  let nextInterval = 1;
  let nextStatus = word.status;

  if (params.isCorrect) {
    const isFast = (params.responseMs ?? 4500) <= 5000;
    const qualityBoost = params.usedInContext ? 0.12 : isFast ? 0.08 : 0.02;
    nextEase = Math.min(3.0, Number((prevEase + qualityBoost).toFixed(2)));
    if (prevInterval <= 0) {
      nextInterval = 1;
    } else if (prevInterval === 1) {
      nextInterval = 3;
    } else {
      nextInterval = Math.min(45, Math.round(prevInterval * nextEase));
    }
    if (word.correctCount + 1 >= 2 && nextInterval >= 3) {
      nextStatus = 'known';
    }
  } else {
    nextEase = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
    nextInterval = 0; // Review again today
    nextStatus = 'unknown';
  }

  const prevAvg = word.avgResponseMs;
  const nextAvg =
    typeof params.responseMs === 'number' && params.responseMs > 200
      ? prevAvg
        ? Math.round(prevAvg * 0.6 + params.responseMs * 0.4)
        : Math.round(params.responseMs)
      : prevAvg;

  return {
    ...word,
    status: nextStatus,
    correctCount: word.correctCount + (params.isCorrect ? 1 : 0),
    wrongCount: word.wrongCount + (params.isCorrect ? 0 : 1),
    lastTestedAt: now,
    intervalDays: nextInterval,
    easeFactor: nextEase,
    avgResponseMs: nextAvg,
    contextUsedCount: (word.contextUsedCount ?? 0) + (params.usedInContext && params.isCorrect ? 1 : 0),
    nextReviewAt: now + nextInterval * DAY_MS,
    updatedAt: now,
  };
}

export function isWordDueForReview(word: VocabWord, now = Date.now()): boolean {
  if (word.status === 'unknown') {
    if (!word.nextReviewAt) return true;
    return word.nextReviewAt <= now;
  }
  if (!word.nextReviewAt) return false;
  return word.nextReviewAt <= now;
}

export function getWordSrsDisplay(
  word: VocabWord,
  lang: AppLanguage,
  now = Date.now()
): {
  statusLabel: string;
  dueLabel: string;
  tone: 'emerald' | 'sky' | 'amber';
} {
  const interval = word.intervalDays ?? (word.status === 'known' ? 3 : 0);
  const dueMs = word.nextReviewAt ? word.nextReviewAt - now : 0;
  const dueDays = Math.ceil(dueMs / DAY_MS);

  const isStruggling =
    word.wrongCount > word.correctCount || (word.status === 'unknown' && word.wrongCount > 0);
  const isMastered = word.status === 'known' && interval >= 5;

  const statusLabel =
    lang === 'ru'
      ? isStruggling
        ? 'Сложное слово'
        : isMastered
        ? 'Хорошо знает'
        : 'Изучается'
      : lang === 'en'
      ? isStruggling
        ? 'Needs Practice'
        : isMastered
        ? 'Well Known'
        : 'Learning'
      : isStruggling
      ? 'Kynçylyk çekýär'
      : isMastered
      ? 'Gowy bilýär'
      : 'Öwrenilýär';

  const dueLabel =
    dueDays <= 0
      ? lang === 'ru'
        ? 'Сегодня'
        : lang === 'en'
        ? 'Today'
        : 'Şu gün'
      : dueDays === 1
      ? lang === 'ru'
        ? '1 день'
        : lang === 'en'
        ? '1 day'
        : '1 gün'
      : lang === 'ru'
      ? `${dueDays} дн.`
      : lang === 'en'
      ? `${dueDays} days`
      : `${dueDays} gün`;

  return {
    statusLabel,
    dueLabel,
    tone: isStruggling ? 'amber' : isMastered ? 'emerald' : 'sky',
  };
}

/**
 * Classifies any mistake record into a root grammar/skill category for AI Error Analyzer.
 */
export function classifyMistakeCategory(m: MistakeRecord): MistakeCategory {
  if (m.category) return m.category;
  const hay = `${m.topic} ${m.itemPrompt} ${m.expectedAnswer} ${m.userAnswer} ${m.explanation || ''}`.toLowerCase();

  if (/\b(a|an|the)\b/.test(m.expectedAnswer.toLowerCase()) && /\barticle|artikl|артикль|\ba\/an\/the\b/.test(hay)) {
    return 'articles';
  }
  if (
    /\b(in|on|at|to|for|with|from|by|of|about|under|between|despite)\b/.test(m.expectedAnswer.toLowerCase()) &&
    (/preposition|predlog|предлог|sözsoňy/.test(hay) ||
      (m.userAnswer.split(/\s+/).length <= 2 && m.expectedAnswer.split(/\s+/).length <= 2))
  ) {
    return 'prepositions';
  }
  if (/present|past|future|perfect|continuous|tense|zaman|время|did|had|have|has|will|am\/is\/are/.test(hay)) {
    return 'tenses';
  }
  if (/subject|neither|everyone|everybody|is\/are|was\/were|has\/have|agreement/.test(hay)) {
    return 'subject_verb';
  }
  if (/order|sorag|вопрос|question|arrange|sentence|düz/.test(hay)) {
    return 'word_order';
  }
  if (m.skill === 'listening' || m.skill === 'games') return 'listening';
  if (m.skill === 'speaking') return 'pronunciation';
  if (m.skill === 'reading') return 'comprehension';
  if (m.skill === 'vocabulary') return 'vocabulary';
  return 'other';
}

export interface ErrorCategoryCluster {
  category: MistakeCategory;
  labelTk: string;
  labelRu: string;
  labelEn: string;
  count: number;
  unresolvedCount: number;
  ruleTipTk: string;
  ruleTipRu: string;
  ruleTipEn: string;
  sampleMistakes: MistakeRecord[];
}

const CATEGORY_META: Record<
  MistakeCategory,
  {
    labelTk: string;
    labelRu: string;
    labelEn: string;
    ruleTipTk: string;
    ruleTipRu: string;
    ruleTipEn: string;
  }
> = {
  grammar: {
    labelTk: 'Grammatika (Grammar)',
    labelRu: 'Грамматика (Grammar)',
    labelEn: 'Grammar Rules',
    ruleTipTk: 'Grammatiki düzgünleri we sözlem gurluşyny berk saklaň.',
    ruleTipRu: 'Соблюдайте грамматические правила и структуру предложений.',
    ruleTipEn: 'Observe proper grammar rules and sentence structure.',
  },
  articles: {
    labelTk: 'Artikller (a / an / the)',
    labelRu: 'Артикли (a / an / the)',
    labelEn: 'Articles (a / an / the)',
    ruleTipTk: 'Ilkinji gezek agzalýan sanalýan birlik atlarda a/an, belli ýa-da öň agzalan zatlarda the ulanyň.',
    ruleTipRu: 'Используйте a/an при первом упоминании и the для конкретных или уже известных предметов.',
    ruleTipEn: 'Use a/an for nonspecific singular countable nouns and the for specific or previously mentioned nouns.',
  },
  prepositions: {
    labelTk: 'Sözsoňular (in / on / at)',
    labelRu: 'Предлоги (in / on / at)',
    labelEn: 'Prepositions (in / on / at)',
    ruleTipTk: 'Takyk sagatda "at", günlerde we senelerde "on", aýlarda/ýyllarda/ýapyk ýerlerde "in" ulanyň.',
    ruleTipRu: 'Для точного времени — at, для дней и дат — on, для месяцев, лет и пространств — in.',
    ruleTipEn: 'Use "at" for exact times, "on" for days/dates, and "in" for months, years, and enclosed spaces.',
  },
  tenses: {
    labelTk: 'Işlik zamanlary (Tenses)',
    labelRu: 'Времена глаголов (Tenses)',
    labelEn: 'Verb Tenses',
    ruleTipTk: 'Wagt görkezijilerine üns beriň: "yesterday/ago" → Past Simple, "since/for/already" → Present Perfect, iki geçmiş hereketde öňküsi → Past Perfect.',
    ruleTipRu: 'Следите за маркерами: yesterday → Past Simple, since/for → Present Perfect, более раннее действие в прошлом → Past Perfect.',
    ruleTipEn: 'Match time markers: yesterday → Past Simple, since/for → Present Perfect, earlier past event → Past Perfect.',
  },
  word_order: {
    labelTk: 'Söz tertibi (Word Order)',
    labelRu: 'Порядок слов (Word Order)',
    labelEn: 'Word Order',
    ruleTipTk: 'Sorag sözlemlerinde kömekçi işlik (do/does/is/are/have) eýeden öň gelmelidir: Why is everyone quiet?',
    ruleTipRu: 'В вопросах вспомогательный глагол (is/are/do/does) всегда ставится перед подлежащим.',
    ruleTipEn: 'In English questions, place the auxiliary verb before the subject (SVO / Aux-Subj-Verb).',
  },
  subject_verb: {
    labelTk: 'Eýe-habar ylalaşygy (Subject-Verb)',
    labelRu: 'Согласование подлежащего и сказуемого',
    labelEn: 'Subject-Verb Agreement',
    ruleTipTk: '"Everyone/Everybody/Information" birlik işlik alýar; "Neither A nor B" görnüşinde işlik B-ä görä goýulýar.',
    ruleTipRu: 'Everyone/Information требуют глагол в ед. числе; в Neither A nor B глагол согласуется с B.',
    ruleTipEn: 'Indefinite pronouns (everyone) and uncountables (information) take singular verbs; Neither A nor B matches B.',
  },
  vocabulary: {
    labelTk: 'Söz baýlygy we kontekst',
    labelRu: 'Лексика и контекст',
    labelEn: 'Vocabulary & Context',
    ruleTipTk: 'Sözleri ýeke özüni däl-de, sözlem içindäki jübütleri (collocations) bilen gaýtalaň.',
    ruleTipRu: 'Повторяйте слова не изолированно, а внутри предложений и устойчивых сочетаний.',
    ruleTipEn: 'Practice target words inside full example sentences rather than isolated translations.',
  },
  listening: {
    labelTk: 'Diňläp düşünmek we Diktant',
    labelRu: 'Аудирование и диктант',
    labelEn: 'Listening & Dictation',
    ruleTipTk: 'Birinji gezek tekstsiz diňläň, ikinji gezek 0.85x tizlikde böleklere bölüp ýazyň.',
    ruleTipRu: 'Сначала слушайте без текста, затем разбирайте трудные фразы на скорости 0.85x.',
    ruleTipEn: 'Do a blind first listen, then isolate missed phrases at 0.85x speed with transcript comparison.',
  },
  pronunciation: {
    labelTk: 'Aýdylyş we erkin geplemek',
    labelRu: 'Произношение и беглость речи',
    labelEn: 'Pronunciation & Fluency',
    ruleTipTk: 'Shadowing režiminde sözlemiň urgusyny we otur arakesmelerini gaýtalaň.',
    ruleTipRu: 'Используйте режим Shadowing, повторяя интонацию и паузы сразу за диктором.',
    explanation: '',
    ruleTipEn: 'Use Shadowing mode to match word stress, linking sounds, and natural pauses.',
  } as unknown as {
    labelTk: string;
    labelRu: string;
    labelEn: string;
    ruleTipTk: string;
    ruleTipRu: string;
    ruleTipEn: string;
  },
  comprehension: {
    labelTk: 'Okap düşünmek',
    labelRu: 'Понимание прочитанного',
    labelEn: 'Reading Comprehension',
    ruleTipTk: '"No Translation" režiminde her abzasyň esasy pikirini gysgaça kesgitläň.',
    ruleTipRu: 'В режиме без перевода выделяйте главную мысль каждого абзаца.',
    ruleTipEn: 'Practice summarizing each paragraph’s main idea in No-Translation mode.',
  },
  other: {
    labelTk: 'Umumy düzgünler',
    labelRu: 'Общие правила',
    labelEn: 'General Accuracy',
    ruleTipTk: 'Jogap bermezden öň soragyň şertini we sözlem gurluşyny ýene bir gezek barlaň.',
    ruleTipRu: 'Перепроверяйте формулировку вопроса и грамматическую форму перед отправкой.',
    ruleTipEn: 'Double-check prompt instructions and grammatical endings before submitting.',
  },
};

export function buildErrorAnalyzerReport(mistakes: MistakeRecord[]): ErrorCategoryCluster[] {
  const map = new Map<MistakeCategory, MistakeRecord[]>();
  for (const m of mistakes) {
    const cat = classifyMistakeCategory(m);
    const list = map.get(cat) || [];
    list.push(m);
    map.set(cat, list);
  }
  return Array.from(map.entries())
    .map(([category, list]) => {
      const meta = CATEGORY_META[category] || CATEGORY_META.other;
      return {
        category,
        labelTk: meta.labelTk,
        labelRu: meta.labelRu,
        labelEn: meta.labelEn,
        count: list.length,
        unresolvedCount: list.filter((x) => !x.resolved).length,
        ruleTipTk: meta.ruleTipTk,
        ruleTipRu: meta.ruleTipRu,
        ruleTipEn: meta.ruleTipEn,
        sampleMistakes: list.slice(0, 6),
      };
    })
    .sort((a, b) => b.unresolvedCount - a.unresolvedCount || b.count - a.count);
}

export interface AdaptiveTopicItem {
  topicKey: string;
  topicName: string;
  category: TopicStatRecord['category'];
  pct: number;
  attempts: number;
  priority: 'critical' | 'review' | 'mastered';
}

export interface AdaptivePlanSummary {
  topicBreakdown: AdaptiveTopicItem[];
  weakTopics: AdaptiveTopicItem[];
  recommendedNextTab: TabId;
  recommendedTopicLabel: string;
  dueSrsWordsCount: number;
  nextPathChain: string;
  todayPlan: Array<{
    id: string;
    tab: TabId;
    titleTk: string;
    titleRu: string;
    titleEn: string;
    detailTk: string;
    detailRu: string;
    detailEn: string;
    priority: 'high' | 'medium';
  }>;
}

export function buildAdaptiveRecommendation(params: {
  words: VocabWord[];
  topicStats: Record<string, TopicStatRecord>;
  mistakes: MistakeRecord[];
  dailyTasks: DailyTasksState;
  grammarProgress: GrammarProgressData;
  toeflAttempts: ToeflAttemptRecord[];
}): AdaptivePlanSummary {
  const now = Date.now();
  const dueSrsWords = params.words.filter((w) => isWordDueForReview(w, now));

  const topicBreakdown: AdaptiveTopicItem[] = Object.values(params.topicStats)
    .filter((t) => t.attempts > 0)
    .map((t) => {
      const pct = t.lastPct;
      const priority: AdaptiveTopicItem['priority'] =
        pct < 60 ? 'critical' : pct < 80 ? 'review' : 'mastered';
      return {
        topicKey: t.topicKey,
        topicName: t.topicName,
        category: t.category,
        pct,
        attempts: t.attempts,
        priority,
      };
    })
    .sort((a, b) => a.pct - b.pct);

  const weakTopics = topicBreakdown.filter((t) => t.pct < 80).slice(0, 5);
  const errorClusters = buildErrorAnalyzerReport(params.mistakes);
  const topError = errorClusters[0];

  const categoryToTab = (cat?: TopicStatRecord['category']): TabId => {
    if (cat === 'grammar') return 'grammar';
    if (cat === 'listening') return 'listening';
    if (cat === 'speaking') return 'speaking';
    if (cat === 'writing') return 'writing';
    if (cat === 'exams') return 'exams';
    if (cat === 'dictation') return 'games';
    return 'vocabulary';
  };

  let recommendedNextTab: TabId = 'vocabulary';
  let recommendedTopicLabel = 'Academic & Due Vocabulary';

  if (weakTopics.length > 0 && weakTopics[0].pct < 70) {
    recommendedNextTab = categoryToTab(weakTopics[0].category);
    recommendedTopicLabel = weakTopics[0].topicName;
  } else if (dueSrsWords.length >= 5) {
    recommendedNextTab = 'vocabulary';
    recommendedTopicLabel = `${dueSrsWords.length} SRS Words Due`;
  } else if (topError && topError.unresolvedCount >= 2) {
    recommendedNextTab = 'stats';
    recommendedTopicLabel = topError.labelEn;
  } else if (params.toeflAttempts.length === 0) {
    recommendedNextTab = 'exams';
    recommendedTopicLabel = 'TOEFL 2026 Baseline';
  } else {
    recommendedNextTab = 'tasks';
    recommendedTopicLabel = `Daily Stage ${params.dailyTasks.unlockedStageIndex + 1}`;
  }

  const nextPathChain =
    weakTopics.length >= 2
      ? weakTopics
          .slice(0, 3)
          .map((w) => `${w.topicName} (${w.pct}%)`)
          .join(' → ')
      : weakTopics.length === 1
      ? `${weakTopics[0].topicName} (${weakTopics[0].pct}%) → TOEFL Practice`
      : 'Spaced Repetition → TOEFL 2026 Simulator';

  const todayPlan: AdaptivePlanSummary['todayPlan'] = [];

  if (dueSrsWords.length > 0) {
    todayPlan.push({
      id: 'plan-srs',
      tab: 'vocabulary',
      titleTk: `${dueSrsWords.length} sany SRS sözi gaýtala`,
      titleRu: `Повторить ${dueSrsWords.length} слов по SRS`,
      titleEn: `Review ${dueSrsWords.length} due SRS words`,
      detailTk: 'Sözleri kontekst sözlemi bilen bile gaýtalaň.',
      detailRu: 'Повторите слова с проверкой использования в предложении.',
      detailEn: 'Practice active recall and sentence usage.',
      priority: 'high',
    });
  }

  if (weakTopics.length > 0) {
    const wt = weakTopics[0];
    todayPlan.push({
      id: 'plan-weak',
      tab: categoryToTab(wt.category),
      titleTk: `${wt.topicName} (${wt.pct}%) güýçlendir`,
      titleRu: `Усилить тему: ${wt.topicName} (${wt.pct}%)`,
      titleEn: `Strengthen ${wt.topicName} (${wt.pct}%)`,
      detailTk: 'Bu temada netije 80%-den pes; gysga maşkdan geçiň.',
      detailRu: 'Результат ниже 80%; рекомендуется дополнительная тренировка.',
      detailEn: 'Below 80% mastery threshold — targeted drill recommended.',
      priority: 'high',
    });
  }

  if (topError && topError.unresolvedCount > 0) {
    todayPlan.push({
      id: 'plan-error',
      tab: 'stats',
      titleTk: `Ýalňyşlyk seljermesi: ${topError.labelTk}`,
      titleRu: `Разбор ошибок: ${topError.labelRu}`,
      titleEn: `Fix Error Pattern: ${topError.labelEn}`,
      detailTk: `${topError.unresolvedCount} çözülmedik ýalňyşlyk üçin 10 soraglyk maşk.`,
      detailRu: `Мини-тренировка для ${topError.unresolvedCount} неразрешённых ошибок.`,
      detailEn: `Run targeted drill for ${topError.unresolvedCount} unresolved errors.`,
      priority: 'medium',
    });
  }

  todayPlan.push({
    id: 'plan-toefl',
    tab: 'exams',
    titleTk: 'TOEFL 2026 (1–6) maşklary',
    titleRu: 'Практика TOEFL 2026 (1–6)',
    titleEn: 'TOEFL 2026 Skill Practice',
    detailTk: 'Reading, Listening, Speaking ýa-da Writing görnüşini işläň.',
    detailRu: 'Выполните модуль по формату TOEFL 2026.',
    detailEn: 'Complete one TOEFL 2026 format task set.',
    priority: 'medium',
  });

  return {
    topicBreakdown,
    weakTopics,
    recommendedNextTab,
    recommendedTopicLabel,
    dueSrsWordsCount: dueSrsWords.length,
    nextPathChain,
    todayPlan: todayPlan.slice(0, 4),
  };
}

export interface ToeflEstimatedSummary {
  overallBand: number;
  cefrEquivalent: string;
  sectionBands: Record<ToeflSectionSkill, number>;
  targetBand: number;
  weakestSection: ToeflSectionSkill;
  hasOfficialMock: boolean;
}

export function computeToeflEstimate(params: {
  toeflAttempts: ToeflAttemptRecord[];
  topicStats: Record<string, TopicStatRecord>;
  writingSubmissions: WritingSubmission[];
  cefrExamAttempts: CefrExamAttempt[];
  challengeAttempts: GrammarChallengeAttempt[];
  targetBand?: number;
}): ToeflEstimatedSummary {
  const targetBand = params.targetBand ?? 5.0;
  const latestMock = params.toeflAttempts[0];

  if (latestMock) {
    const entries = Object.entries(latestMock.sectionBands) as Array<[ToeflSectionSkill, number]>;
    entries.sort((a, b) => a[1] - b[1]);
    return {
      overallBand: latestMock.overallBand,
      cefrEquivalent: latestMock.cefrEquivalent,
      sectionBands: latestMock.sectionBands,
      targetBand,
      weakestSection: entries[0]?.[0] || 'speaking',
      hasOfficialMock: true,
    };
  }

  // Heuristic baseline from user's practice history when no TOEFL 2026 simulator completed yet
  const avgCategoryPct = (cats: TopicStatRecord['category'][], fallback = 55) => {
    const matched = Object.values(params.topicStats).filter(
      (t) => cats.includes(t.category) && t.attempts > 0
    );
    if (!matched.length) return fallback;
    return Math.round(matched.reduce((acc, cur) => acc + cur.lastPct, 0) / matched.length);
  };

  const readingPct = params.cefrExamAttempts[0]?.breakdown?.reading?.total
    ? Math.round(
        (params.cefrExamAttempts[0].breakdown.reading.correct /
          params.cefrExamAttempts[0].breakdown.reading.total) *
          100
      )
    : avgCategoryPct(['grammar', 'vocab'], 58);

  const listeningPct = avgCategoryPct(['listening', 'dictation'], 54);
  const speakingPct = avgCategoryPct(['speaking'], 50);
  const writingPct = params.writingSubmissions.length
    ? Math.round(
        params.writingSubmissions.slice(0, 5).reduce((s, w) => s + w.scorePct, 0) /
          Math.min(5, params.writingSubmissions.length)
      )
    : avgCategoryPct(['writing'], 52);

  const sectionBands: Record<ToeflSectionSkill, number> = {
    reading: scoreToToeflBand(readingPct),
    listening: scoreToToeflBand(listeningPct),
    speaking: scoreToToeflBand(speakingPct),
    writing: scoreToToeflBand(writingPct),
  };

  const rawAvg =
    (sectionBands.reading + sectionBands.listening + sectionBands.speaking + sectionBands.writing) / 4;
  const overallBand = Math.round(rawAvg * 2) / 2;
  const entries = Object.entries(sectionBands) as Array<[ToeflSectionSkill, number]>;
  entries.sort((a, b) => a[1] - b[1]);

  return {
    overallBand,
    cefrEquivalent: toeflBandToCefr(overallBand),
    sectionBands,
    targetBand,
    weakestSection: entries[0]?.[0] || 'speaking',
    hasOfficialMock: false,
  };
}

export const buildToeflEstimate = computeToeflEstimate;
export const buildLearningOutcomes = computeLearningOutcomes;

export interface LearningOutcomeMetrics {
  vocabRetentionPct: number;
  grammarMasteryPct: number;
  readingCompPct: number;
  avgReadingWpm: number;
  listeningAccuracyPct: number;
  speakingFluencyPct: number;
  writingQualityPct: number;
  retention7dPct: number;
  retention30dPct: number;
}

export function computeLearningOutcomes(params: {
  words: VocabWord[];
  topicStats: Record<string, TopicStatRecord>;
  writingSubmissions: WritingSubmission[];
  readingSpeedLogs: ReadingSpeedRecord[];
  cefrExamAttempts: CefrExamAttempt[];
}): LearningOutcomeMetrics {
  const now = Date.now();
  const testedWords = params.words.filter((w) => w.correctCount + w.wrongCount > 0);
  const vocabRetentionPct = testedWords.length
    ? Math.round(
        (testedWords.reduce((sum, w) => sum + w.correctCount / (w.correctCount + w.wrongCount), 0) /
          testedWords.length) *
          100
      )
    : params.words.length
    ? Math.round((params.words.filter((w) => w.status === 'known').length / params.words.length) * 100)
    : 0;

  const avgCat = (cat: TopicStatRecord['category'], fallback = 0) => {
    const items = Object.values(params.topicStats).filter((t) => t.category === cat && t.attempts > 0);
    if (!items.length) return fallback;
    return Math.round(items.reduce((s, x) => s + x.lastPct, 0) / items.length);
  };

  const grammarMasteryPct = avgCat('grammar', 0);
  const listeningAccuracyPct = avgCat('listening', avgCat('dictation', 0));
  const speakingFluencyPct = avgCat('speaking', 0);
  const writingQualityPct = params.writingSubmissions.length
    ? Math.round(
        params.writingSubmissions.slice(0, 6).reduce((s, w) => s + w.scorePct, 0) /
          Math.min(6, params.writingSubmissions.length)
      )
    : avgCat('writing', 0);

  const avgReadingWpm = params.readingSpeedLogs.length
    ? Math.round(
        params.readingSpeedLogs.slice(0, 10).reduce((s, r) => s + r.wpm, 0) /
          Math.min(10, params.readingSpeedLogs.length)
      )
    : 0;

  const readingCompFromLogs = params.readingSpeedLogs.filter((r) => typeof r.comprehensionPct === 'number');
  const readingCompPct = readingCompFromLogs.length
    ? Math.round(
        readingCompFromLogs.reduce((s, r) => s + (r.comprehensionPct ?? 0), 0) /
          readingCompFromLogs.length
      )
    : params.cefrExamAttempts[0]?.breakdown?.reading?.total
    ? Math.round(
        (params.cefrExamAttempts[0].breakdown.reading.correct /
          params.cefrExamAttempts[0].breakdown.reading.total) *
          100
      )
    : 0;

  const words7d = params.words.filter((w) => (w.lastTestedAt ?? 0) >= now - 7 * DAY_MS);
  const retention7dPct = words7d.length
    ? Math.round((words7d.filter((w) => w.status === 'known').length / words7d.length) * 100)
    : vocabRetentionPct;

  const words30d = params.words.filter((w) => (w.lastTestedAt ?? 0) >= now - 30 * DAY_MS);
  const retention30dPct = words30d.length
    ? Math.round((words30d.filter((w) => w.status === 'known').length / words30d.length) * 100)
    : vocabRetentionPct;

  return {
    vocabRetentionPct,
    grammarMasteryPct,
    readingCompPct,
    avgReadingWpm,
    listeningAccuracyPct,
    speakingFluencyPct,
    writingQualityPct,
    retention7dPct,
    retention30dPct,
  };
}

export interface AchievementBadge {
  id: string;
  titleTk: string;
  titleRu: string;
  titleEn: string;
  unlocked: boolean;
}

export function evaluateAchievements(params: {
  words: VocabWord[];
  adaptiveState: AdaptiveState;
  toeflAttempts: ToeflAttemptRecord[];
  writingSubmissions: WritingSubmission[];
  mistakes: MistakeRecord[];
}): AchievementBadge[] {
  const knownCount = params.words.filter((w) => w.status === 'known').length;
  const resolvedMistakes = params.mistakes.filter((m) => m.resolved).length;
  return [
    {
      id: 'ach_first_10',
      titleTk: '10+ Söz özleşdirildi',
      titleRu: '10+ изученных слов',
      titleEn: '10+ Words Mastered',
      unlocked: knownCount >= 10,
    },
    {
      id: 'ach_streak_3',
      titleTk: '3 gün yzygiderli okuw',
      titleRu: 'Серия 3 дня подряд',
      titleEn: '3-Day Study Streak',
      unlocked: params.adaptiveState.streakDays >= 3,
    },
    {
      id: 'ach_error_fixer',
      titleTk: 'Ýalňyşlyk düzediji',
      titleRu: 'Работа над ошибками',
      titleEn: 'Error Resolver',
      unlocked: resolvedMistakes >= 3,
    },
    {
      id: 'ach_writer',
      titleTk: 'Akademiki ýazyjy',
      titleRu: 'Академический автор',
      titleEn: 'Essay Builder',
      unlocked: params.writingSubmissions.length >= 2,
    },
    {
      id: 'ach_toefl_5',
      titleTk: 'TOEFL 5.0+ derejesi',
      titleRu: 'Цель TOEFL 5.0+',
      titleEn: 'TOEFL 5.0+ Reached',
      unlocked: params.toeflAttempts.some((a) => a.overallBand >= 5.0),
    },
  ];
}
