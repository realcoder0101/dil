import { GRAMMAR_UNITS, GrammarUnitModule } from './grammarCurriculum';
import { getWordMeaning } from '../i18n/offlineGlosses';
import { AppLanguage, GrammarQuestion, VocabWord } from '../types';

export interface DailyTaskQuestion {
  id: string;
  kind: 'vocab_typed' | 'vocab_choice' | 'grammar_blank' | 'dictation_word';
  prompt: string;
  englishTemplate?: string;
  audioText?: string;
  options?: string[];
  expectedAnswers: string[];
  explanation: string;
  topicKey: string;
  topicName: string;
  wordId?: string;
}

export interface DailyTaskStage {
  id: string;
  order: number;
  title: string;
  description: string;
  category: 'vocab' | 'grammar' | 'dictation';
  topicKey: string;
  topicName: string;
  passPct: number;
  questions: DailyTaskQuestion[];
}

function hashDateKey(dateKey: string): number {
  let h = 0;
  for (let i = 0; i < dateKey.length; i++) {
    h = (h * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return h;
}

function rotatePick<T>(arr: T[], count: number, offset: number): T[] {
  if (arr.length === 0) return [];
  const res: T[] = [];
  for (let i = 0; i < Math.min(count, arr.length); i++) {
    res.push(arr[(offset + i) % arr.length]);
  }
  return res;
}

function getLocalizedLabels(lang: AppLanguage) {
  if (lang === 'ru') {
    return {
      s1Title: 'Запоминание слов (Без подсказок)',
      s1Desc: 'Вспомните и напишите точный английский перевод по значению без подсказок букв.',
      s2Title: 'Базовая грамматика',
      s2Desc: 'Отработка ключевых временных форм и конструкций из книги Essential Grammar in Use.',
      s3Title: 'Слова в контексте и предложениях',
      s3Desc: 'Подберите и впишите нужное слово по смыслу предложения.',
      s4Title: 'Продвинутая грамматика',
      s4Desc: 'Сложные грамматические темы: Perfect, модальные глаголы, страдательный залог и условия.',
      s5Title: 'Итоговая проверка: диктант и микс',
      s5Desc: 'Прослушайте слова и проверьте грамматику для закрепления дневного прогресса.',
      topicRecall: 'Словарный recall (правописание)',
      topicContext: 'Слова в контексте',
      topicMixed: 'Смешанный диктант и обзор',
      recallPromptPrefix: 'Напишите английское слово по памяти:',
      dictPrompt: 'Прослушайте аудио и точно напишите услышанное английское слово:',
      vocabExplainPrefix: 'Правильное слово:',
    };
  }
  if (lang === 'en') {
    return {
      s1Title: 'Vocabulary Recall (No Hints)',
      s1Desc: 'Type the exact English word from memory without letter hints.',
      s2Title: 'Core Grammar Practice',
      s2Desc: 'Practice foundational structures from Essential Grammar in Use.',
      s3Title: 'Vocabulary in Context',
      s3Desc: 'Complete sentences and match meanings accurately in real context.',
      s4Title: 'Grammar Progression Focus',
      s4Desc: 'Master intermediate structures: Present Perfect, Modals, Passive, and Conditionals.',
      s5Title: 'Daily Mastery & Dictation Check',
      s5Desc: 'Listen carefully, spell target words, and review key grammar points.',
      topicRecall: 'Vocabulary Recall & Spelling',
      topicContext: 'Contextual Vocabulary',
      topicMixed: 'Daily Dictation & Mixed Review',
      recallPromptPrefix: 'Type the English word from memory:',
      dictPrompt: 'Listen to the audio and type the exact English word:',
      vocabExplainPrefix: 'Target word:',
    };
  }
  return {
    s1Title: 'Sözleri Ýatdan Ýazmak (Kömeksiz)',
    s1Desc: 'Berlen many boýunça hiç hili harp kömegi bolmazdan iňlis sözüni ýatdan ýazyň.',
    s2Title: 'Esasy Grammatika Gönükmesi',
    s2Desc: 'Essential Grammar in Use kitabynyň esasy bölümleri boýunça amaly soraglar.',
    s3Title: 'Kontekstde Söz Baýlygy',
    s3Desc: 'Sözlemiň manysyna görä degişli iňlis sözüni ýa-da terjimesini tapyň.',
    s4Title: 'Ýokary Grammatika Tapgyry',
    s4Desc: 'Present Perfect, modal işlikler, gaýdym dereje we şertli sözlemler boýunça berkidiş.',
    s5Title: 'Günlük Jemleýji Diktant we Barlag',
    s5Desc: 'Sesli diktant we garyşyk soraglar bilen şu günki bilimiňizi doly berkidiň.',
    topicRecall: 'Söz ýatkeşligi we dogry ýazuw',
    topicContext: 'Kontekstde söz ulanylyşy',
    topicMixed: 'Günlük diktant we garyşyk barlag',
    recallPromptPrefix: 'Iňlis sözüni ýatdan ýazyň:',
    dictPrompt: 'Sesli aýdylyşyny diňläň we eşiden sözüňizi takyk ýazyň:',
    vocabExplainPrefix: 'Dogry söz:',
  };
}

function unitPracticeToDailyQuestions(
  unit: GrammarUnitModule,
  count: number,
  seedOffset: number
): DailyTaskQuestion[] {
  const picked = rotatePick(unit.practice, count, seedOffset);
  return picked.map((q) => ({
    id: `dt-${unit.id}-${q.id}`,
    kind: 'grammar_blank',
    prompt: q.promptTk,
    englishTemplate: q.englishTemplate,
    options: q.options,
    expectedAnswers: q.expectedAnswers,
    explanation: q.explanationTk,
    topicKey: unit.id,
    topicName: `${unit.unitRange}: ${unit.titleEn}`,
  }));
}

export function buildDailyTaskCurriculum(params: {
  words: VocabWord[];
  grammarQuestions: GrammarQuestion[];
  lang: AppLanguage;
  gamePromptLang?: 'tk' | 'ru';
  dateKey: string;
  customBonusQuestions?: GrammarQuestion[];
}): DailyTaskStage[] {
  const { words, lang, dateKey, customBonusQuestions } = params;
  const promptLang: 'tk' | 'ru' = params.gamePromptLang ?? (lang === 'ru' ? 'ru' : 'tk');
  const seed = hashDateKey(dateKey);
  const L = getLocalizedLabels(lang);

  // Prioritize unknown words or words with prior errors
  const prioritizedWords = [...words].sort((a, b) => {
    const scoreA = (a.status === 'unknown' ? 10 : 0) + a.wrongCount * 3 - a.correctCount;
    const scoreB = (b.status === 'unknown' ? 10 : 0) + b.wrongCount * 3 - b.correctCount;
    return scoreB - scoreA;
  });

  const stage1Words = rotatePick(prioritizedWords, 5, seed % Math.max(1, prioritizedWords.length));
  const stage1Questions: DailyTaskQuestion[] = stage1Words.map((w) => {
    const meaning = getWordMeaning(w, promptLang);
    return {
      id: `dt-s1-${w.id}`,
      kind: 'vocab_typed',
      prompt: `${L.recallPromptPrefix} "${meaning}"`,
      audioText: w.word,
      expectedAnswers: [w.word],
      explanation: `${L.vocabExplainPrefix} ${w.word} (${w.transcription || w.phoneticGuide}) — ${meaning}`,
      topicKey: 'vocab-recall',
      topicName: L.topicRecall,
      wordId: w.id,
    };
  });

  // Core unit (A1/core)
  const coreUnits = GRAMMAR_UNITS.filter((u) => u.level === 'A1');
  const coreUnit = coreUnits[seed % coreUnits.length] || GRAMMAR_UNITS[0];
  const stage2Questions = unitPracticeToDailyQuestions(coreUnit, 5, seed % 5);

  // Stage 3: Context fill-in / choice from user words
  const contextPool = prioritizedWords.filter(
    (w) => w.examples.length > 0 && w.examples[0].en.toLowerCase().includes(w.word.toLowerCase())
  );
  const pickedContextWords = rotatePick(
    contextPool.length >= 3 ? contextPool : prioritizedWords,
    5,
    (seed + 3) % Math.max(1, contextPool.length >= 3 ? contextPool.length : prioritizedWords.length)
  );
  const stage3Questions: DailyTaskQuestion[] = pickedContextWords.map((w, idx) => {
    const meaning = getWordMeaning(w, promptLang);
    const ex = w.examples[0];
    if (ex && ex.en.toLowerCase().includes(w.word.toLowerCase())) {
      const masked = ex.en.replace(new RegExp(`\\b${w.word}\\b`, 'i'), '___');
      const distractors = prioritizedWords
        .filter((other) => other.id !== w.id)
        .slice(0, 3)
        .map((other) => other.word);
      const opts = distractors.length >= 3 ? [...distractors, w.word].sort() : undefined;
      const exSub = promptLang === 'ru' ? (ex.ru || ex.tk) : ex.tk;
      return {
        id: `dt-s3-${w.id}-${idx}`,
        kind: opts ? 'vocab_choice' : 'grammar_blank',
        prompt: `${meaning}${exSub ? ` — ${exSub}` : ''}`,
        englishTemplate: masked,
        options: opts,
        expectedAnswers: [w.word],
        explanation: `"${w.word}" (${meaning}) — ${ex.en}`,
        topicKey: 'vocab-context',
        topicName: L.topicContext,
        wordId: w.id,
      };
    }
    const distractors = prioritizedWords
      .filter((other) => other.id !== w.id)
      .slice(0, 3)
      .map((other) => getWordMeaning(other, promptLang));
    return {
      id: `dt-s3-mc-${w.id}-${idx}`,
      kind: 'vocab_choice',
      prompt: `${w.word} (${w.transcription})`,
      audioText: w.word,
      options: distractors.length >= 2 ? [meaning, ...distractors].sort() : undefined,
      expectedAnswers: [meaning],
      explanation: `${w.word} — ${meaning}`,
      topicKey: 'vocab-context',
      topicName: L.topicContext,
      wordId: w.id,
    };
  });

  // Advanced/A2-B1 unit
  const focusUnits = GRAMMAR_UNITS.filter((u) => u.level === 'A2' || u.level === 'B1');
  const focusUnit = focusUnits[(seed + 2) % focusUnits.length] || GRAMMAR_UNITS[1];
  const stage4Questions = unitPracticeToDailyQuestions(focusUnit, 5, (seed + 2) % 5);

  // Stage 5: Audio Dictation + Mixed Grammar Check
  const dictWords = rotatePick(
    prioritizedWords,
    3,
    (seed + 5) % Math.max(1, prioritizedWords.length)
  );
  const stage5Dict: DailyTaskQuestion[] = dictWords.map((w, i) => ({
    id: `dt-s5-d-${w.id}-${i}`,
    kind: 'dictation_word',
    prompt: `${L.dictPrompt} (${getWordMeaning(w, promptLang)})`,
    audioText: w.word,
    expectedAnswers: [w.word],
    explanation: `${w.word} (${w.transcription}) — ${getWordMeaning(w, promptLang)}`,
    topicKey: 'dictation',
    topicName: L.topicMixed,
    wordId: w.id,
  }));
  const mixUnit = GRAMMAR_UNITS[(seed + 4) % GRAMMAR_UNITS.length];
  const stage5Grammar = unitPracticeToDailyQuestions(mixUnit, 2, (seed + 1) % 5);

  const stages: DailyTaskStage[] = [
    {
      id: 'stage-1-recall',
      order: 1,
      title: L.s1Title,
      description: L.s1Desc,
      category: 'vocab',
      topicKey: 'vocab-recall',
      topicName: L.topicRecall,
      passPct: 80,
      questions: stage1Questions,
    },
    {
      id: `stage-2-${coreUnit.id}`,
      order: 2,
      title: `${L.s2Title}: ${coreUnit.unitRange}`,
      description: `${coreUnit.titleEn} — ${L.s2Desc}`,
      category: 'grammar',
      topicKey: coreUnit.id,
      topicName: `${coreUnit.unitRange}: ${coreUnit.titleEn}`,
      passPct: 80,
      questions: stage2Questions,
    },
    {
      id: 'stage-3-context',
      order: 3,
      title: L.s3Title,
      description: L.s3Desc,
      category: 'vocab',
      topicKey: 'vocab-context',
      topicName: L.topicContext,
      passPct: 80,
      questions: stage3Questions,
    },
    {
      id: `stage-4-${focusUnit.id}`,
      order: 4,
      title: `${L.s4Title}: ${focusUnit.unitRange}`,
      description: `${focusUnit.titleEn} — ${L.s4Desc}`,
      category: 'grammar',
      topicKey: focusUnit.id,
      topicName: `${focusUnit.unitRange}: ${focusUnit.titleEn}`,
      passPct: 80,
      questions: stage4Questions,
    },
    {
      id: 'stage-5-mastery',
      order: 5,
      title: L.s5Title,
      description: L.s5Desc,
      category: 'dictation',
      topicKey: 'dictation',
      topicName: L.topicMixed,
      passPct: 80,
      questions: [...stage5Dict, ...stage5Grammar],
    },
  ];

  if (customBonusQuestions && customBonusQuestions.length > 0) {
    stages.push({
      id: 'stage-6-ai-bonus',
      order: 6,
      title:
        lang === 'ru'
          ? 'Персональное задание дня (AI)'
          : lang === 'en'
          ? 'Personalized AI Daily Drill'
          : 'Şahsylaşdyrylan AI Günlük Ýumuş',
      description:
        lang === 'ru'
          ? 'Специальный набор упражнений по вашим слабым словам и темам.'
          : lang === 'en'
          ? 'Custom practice generated from your weak words and active grammar goals.'
          : 'Öz sözleriňiz we kynçylyk çekýän temalaryňyz esasynda döredilen ýörite ýumuş.',
      category: 'grammar',
      topicKey: 'ai-custom-daily',
      topicName: 'AI Personalized Drill',
      passPct: 80,
      questions: customBonusQuestions.map((q) => ({
        id: `dt-ai-${q.id}`,
        kind: 'grammar_blank',
        prompt: lang === 'ru' && q.promptRu ? q.promptRu : q.promptTk,
        englishTemplate: q.englishTemplate,
        expectedAnswers: q.expectedAnswers,
        explanation:
          lang === 'ru' && q.explanationRu
            ? q.explanationRu
            : lang === 'en' && q.explanationEn
            ? q.explanationEn
            : q.explanationTk,
        topicKey: q.unitRef || 'ai-custom-daily',
        topicName: q.topic || 'Personalized Grammar',
      })),
    });
  }

  return stages;
}

export function buildTopicDrillQuestions(params: {
  topicKey: string;
  topicName: string;
  words: VocabWord[];
  lang: AppLanguage;
  gamePromptLang?: 'tk' | 'ru';
}): DailyTaskStage {
  const { topicKey, topicName, words, lang } = params;
  const promptLang: 'tk' | 'ru' = params.gamePromptLang ?? (lang === 'ru' ? 'ru' : 'tk');
  const L = getLocalizedLabels(lang);

  // Check if topicKey maps directly to a grammar unit
  const unit = GRAMMAR_UNITS.find(
    (u) =>
      u.id === topicKey ||
      u.unitRange.toLowerCase() === topicKey.toLowerCase() ||
      topicName.toLowerCase().includes(u.unitRange.toLowerCase())
  );

  if (unit) {
    return {
      id: `drill-${unit.id}`,
      order: 1,
      title: `${unit.unitRange}: ${unit.titleEn}`,
      description: unit.titleTk,
      category: 'grammar',
      topicKey: unit.id,
      topicName: `${unit.unitRange}: ${unit.titleEn}`,
      passPct: 80,
      questions: unitPracticeToDailyQuestions(unit, Math.min(8, unit.practice.length), 0),
    };
  }

  const prioritized = [...words].sort((a, b) => b.wrongCount - a.wrongCount).slice(0, 6);
  const isDictation = topicKey.includes('dictation');

  return {
    id: `drill-${topicKey}`,
    order: 1,
    title: topicName,
    description: isDictation ? L.s5Desc : L.s1Desc,
    category: isDictation ? 'dictation' : 'vocab',
    topicKey,
    topicName,
    passPct: 80,
    questions: prioritized.map((w) => {
      const meaning = getWordMeaning(w, promptLang);
      return {
        id: `drill-q-${w.id}`,
        kind: isDictation ? 'dictation_word' : 'vocab_typed',
        prompt: isDictation
          ? `${L.dictPrompt} (${meaning})`
          : `${L.recallPromptPrefix} "${meaning}"`,
        audioText: w.word,
        expectedAnswers: [w.word],
        explanation: `${w.word} (${w.transcription}) — ${meaning}`,
        topicKey,
        topicName,
        wordId: w.id,
      };
    }),
  };
}
