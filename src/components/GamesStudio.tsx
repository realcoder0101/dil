import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  getExampleTranslation,
  getSentenceTranslation,
  getWordMeaning,
} from '../i18n/offlineGlosses';
import { getT } from '../i18n/translations';
import {
  AnalyzedText,
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  GrammarQuestion,
  MistakeRecord,
  TestResultRecord,
  VocabWord,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import {
  computeDictationDiff,
  DictationGradeResult,
  splitIntoDictationChunks,
} from '../utils/dictationDiff';
import {
  speakEnglish,
  speakSentencesSequentially,
  stopSpeaking,
} from '../utils/speech';
import { normalizeAnswerForOfflineMatch } from '../utils/storage';

type GameKind =
  | 'word_builder'
  | 'multiple_choice'
  | 'sentence_translate'
  | 'grammar_blank'
  | 'dictation'
  | 'matching_pairs';

type ScopeKind = 'all' | 'unknown' | 'known';

interface GamesStudioProps {
  lang: AppLanguage;
  gamePromptLang?: 'tk' | 'ru';
  onChangeGamePromptLang?: (lang: 'tk' | 'ru') => void;
  words: VocabWord[];
  texts: AnalyzedText[];
  grammarQuestions: GrammarQuestion[];
  isOnline: boolean;
  canUseAi?: boolean;
  onAddGrammarQuestions: (qs: GrammarQuestion[]) => void;
  onFinishGame: (
    gameLabel: string,
    outcomes: Array<{ wordId?: string; wordText: string; isCorrect: boolean }>
  ) => TestResultRecord;
  onRecordTopicStat: (
    topicKey: string,
    topicName: string,
    category: 'vocab' | 'grammar' | 'dictation',
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

interface QuestionReviewItem {
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanationTk: string;
  wordId?: string;
  wordText: string;
  passNumber?: number;
}

interface DictationPassageItem {
  id: string;
  title: string;
  text: string;
  targetWords: VocabWord[];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface RecallSentencePrompt {
  beforeBlank: string;
  afterBlank: string;
  maskedSentence: string;
  fullSentenceEn: string;
  sentenceTranslation: string;
  expectedWord: string;
  acceptedWords: string[];
}

function escapeRegexChars(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tryMaskWordInSentence(
  sentenceEn: string,
  targetWord: string,
  allowInflection: boolean
): {
  beforeBlank: string;
  afterBlank: string;
  maskedSentence: string;
  expectedWord: string;
} | null {
  const cleanTarget = targetWord.trim();
  if (!cleanTarget || !sentenceEn.trim()) return null;

  const escaped = escapeRegexChars(cleanTarget);
  const pattern = allowInflection && cleanTarget.length >= 4
    ? new RegExp(
        `\\b(${escaped}(?:s|es|ed|ing|d|ly|er|est)?|${escapeRegexChars(cleanTarget.slice(0, -1))}(?:ies|ied|ing))\\b`,
        'i'
      )
    : new RegExp(`\\b(${escaped})\\b`, 'i');

  const match = pattern.exec(sentenceEn);
  if (!match || match.index === undefined) return null;

  const matchedToken = match[1];
  const beforeBlank = sentenceEn.slice(0, match.index);
  const afterBlank = sentenceEn.slice(match.index + matchedToken.length);
  return {
    beforeBlank,
    afterBlank,
    maskedSentence: `${beforeBlank}______${afterBlank}`,
    expectedWord: matchedToken,
  };
}

function buildWordRecallPrompt(
  word: VocabWord,
  texts: AnalyzedText[],
  promptLang: 'tk' | 'ru'
): RecallSentencePrompt {
  const meaning = getWordMeaning(word, promptLang);

  // Priority 1: Exact match in word.examples, then inflected match in word.examples
  for (const allowInflection of [false, true]) {
    for (const ex of word.examples) {
      if (!ex?.en?.trim()) continue;
      const tr = getExampleTranslation(ex, promptLang, promptLang).trim();
      if (!tr) continue;
      const masked = tryMaskWordInSentence(ex.en, word.word, allowInflection);
      if (masked) {
        return {
          ...masked,
          fullSentenceEn: ex.en,
          sentenceTranslation: tr,
          acceptedWords: Array.from(
            new Set([masked.expectedWord.toLowerCase(), word.word.toLowerCase()])
          ),
        };
      }
    }
  }

  // Priority 2: Sentences inside user's Reader texts / PDFs
  for (const allowInflection of [false, true]) {
    for (const txt of texts) {
      for (let idx = 0; idx < txt.sentences.length; idx++) {
        const s = txt.sentences[idx];
        if (!s?.en?.trim() || s.en.length > 220) continue;
        const tr = (getSentenceTranslation(txt, idx, promptLang) || s.tk || '').trim();
        if (!tr) continue;
        const masked = tryMaskWordInSentence(s.en, word.word, allowInflection);
        if (masked) {
          return {
            ...masked,
            fullSentenceEn: s.en,
            sentenceTranslation: tr,
            acceptedWords: Array.from(
              new Set([masked.expectedWord.toLowerCase(), word.word.toLowerCase()])
            ),
          };
        }
      }
    }
  }

  // Priority 3: Clean POS-aware fallback sentence template
  const pos = (word.partOfSpeech || '').toLowerCase();
  let beforeBlank = 'In this context, ';
  let afterBlank = ' is very important.';
  let sentenceTranslation =
    promptLang === 'ru'
      ? `В данном контексте «${meaning}» очень важно.`
      : `Bu ýagdaýda «${meaning}» örän möhümdir.`;

  if (pos.includes('verb') || pos.includes('işlik') || pos.includes('глагол')) {
    beforeBlank = 'We often try to ';
    afterBlank = ' every day.';
    sentenceTranslation =
      promptLang === 'ru'
        ? `Мы часто стараемся «${meaning}» каждый день.`
        : `Biz köplenç her gün «${meaning}» etmäge synanyşýarys.`;
  } else if (pos.includes('adj') || pos.includes('sypat') || pos.includes('прил')) {
    beforeBlank = 'This situation looks very ';
    afterBlank = ' today.';
    sentenceTranslation =
      promptLang === 'ru'
        ? `Эта ситуация сегодня выглядит очень «${meaning}».`
        : `Bu ýagdaý şu gün örän «${meaning}» bolup görünýär.`;
  } else if (pos.includes('adv') || pos.includes('hal') || pos.includes('нареч')) {
    beforeBlank = 'She completed the work very ';
    afterBlank = '.';
    sentenceTranslation =
      promptLang === 'ru'
        ? `Она выполнила работу очень «${meaning}».`
        : `Ol bu işi örän «${meaning}» ýerine ýetirdi.`;
  }

  return {
    beforeBlank,
    afterBlank,
    maskedSentence: `${beforeBlank}______${afterBlank}`,
    fullSentenceEn: `${beforeBlank}${word.word}${afterBlank}`,
    sentenceTranslation,
    expectedWord: word.word,
    acceptedWords: [word.word.toLowerCase()],
  };
}

const STARTER_PASSAGES: Array<{ id: string; title: string; text: string }> = [
  {
    id: 'sp-1',
    title: 'Active Reading Habits',
    text: 'Active reading helps learners comprehend unfamiliar terms in real context. When you encounter a persistent challenge, consistent practice makes your memory more resilient. Consequently, daily reading is essential to acquire fluent expression.',
  },
  {
    id: 'sp-2',
    title: 'University Campus Routine',
    text: 'Every morning students gather in the main library before their lectures begin. They review essential notes, compare ideas carefully, and prepare questions for discussion. Regular preparation builds quiet confidence during final examinations.',
  },
];

const DICTATION_SPEEDS = [0.55, 0.75, 0.95, 1.15];

export const GamesStudio: React.FC<GamesStudioProps> = ({
  lang,
  gamePromptLang,
  onChangeGamePromptLang,
  words,
  texts,
  grammarQuestions,
  isOnline,
  canUseAi,
  onAddGrammarQuestions,
  onFinishGame,
  onRecordTopicStat,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const effectivePromptLang: 'tk' | 'ru' = gamePromptLang ?? (lang === 'ru' ? 'ru' : 'tk');

  const [scope, setScope] = useState<ScopeKind>('all');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [questionLimit, setQuestionLimit] = useState<number>(10);
  const [repeatUntilMastered, setRepeatUntilMastered] = useState<boolean>(true);
  const [activeGame, setActiveGame] = useState<GameKind | null>(null);
  const [isGeneratingGrammar, setIsGeneratingGrammar] = useState(false);
  const [genNotice, setGenNotice] = useState<string | null>(null);

  // Active session state
  const [roundWords, setRoundWords] = useState<VocabWord[]>([]);
  const [roundGrammar, setRoundGrammar] = useState<GrammarQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [retryPass, setRetryPass] = useState(1);
  const [passStartIdx, setPassStartIdx] = useState(0);
  const [initialRoundTotal, setInitialRoundTotal] = useState(0);
  const [reviews, setReviews] = useState<QuestionReviewItem[]>([]);
  const [lastRecord, setLastRecord] = useState<TestResultRecord | null>(null);

  // Per-question UI inputs
  const [textInput, setTextInput] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [currentFeedback, setCurrentFeedback] =
    useState<QuestionReviewItem | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);

  const textInputRef = useRef<HTMLInputElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Matching pairs state
  const [matchLeft, setMatchLeft] = useState<VocabWord[]>([]);
  const [matchRight, setMatchRight] = useState<VocabWord[]>([]);
  const [pickedLeftId, setPickedLeftId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [wrongMatchAttempts, setWrongMatchAttempts] = useState<Set<string>>(
    new Set()
  );

  // Audio Dictation Studio state
  const [dictMode, setDictMode] = useState<'passages' | 'words'>('passages');
  const [dictPassages, setDictPassages] = useState<DictationPassageItem[]>([]);
  const [dictPassageIdx, setDictPassageIdx] = useState(0);
  const [dictChunks, setDictChunks] = useState<string[]>([]);
  const [dictTargetWords, setDictTargetWords] = useState<VocabWord[]>([]);
  const [dictChunkIdx, setDictChunkIdx] = useState(0);
  const [dictIsPlaying, setDictIsPlaying] = useState(false);
  const [dictAutoNext, setDictAutoNext] = useState(true);
  const [dictRate, setDictRate] = useState<number>(0.95);
  const [dictInput, setDictInput] = useState('');
  const [dictResult, setDictResult] = useState<DictationGradeResult | null>(null);
  const [dictWarn, setDictWarn] = useState<string | null>(null);

  const dictPlayFlagRef = useRef(false);
  const dictRateRef = useRef(0.95);
  const dictChunkIdxRef = useRef(0);
  dictRateRef.current = dictRate;
  dictChunkIdxRef.current = dictChunkIdx;

  useEffect(() => {
    return () => {
      dictPlayFlagRef.current = false;
      stopSpeaking();
    };
  }, []);

  const GAME_CARDS: Array<{
    id: GameKind;
    title: string;
    subtitle: string;
    detail: string;
  }> = useMemo(
    () => [
      {
        id: 'word_builder',
        title: t.games.wordBuilderTitle,
        subtitle: t.games.wordBuilderSub,
        detail: t.games.wordBuilderDesc,
      },
      {
        id: 'sentence_translate',
        title: t.games.sentenceTranslateTitle,
        subtitle: t.games.sentenceTranslateSub,
        detail: t.games.sentenceTranslateDesc,
      },
      {
        id: 'grammar_blank',
        title: t.games.grammarBlankTitle,
        subtitle: t.games.grammarBlankSub,
        detail: t.games.grammarBlankDesc,
      },
      {
        id: 'multiple_choice',
        title: t.games.multipleChoiceTitle,
        subtitle: t.games.multipleChoiceSub,
        detail: t.games.multipleChoiceDesc,
      },
      {
        id: 'dictation',
        title: t.games.dictationTitle,
        subtitle: t.games.dictationSub,
        detail: t.games.dictationDesc,
      },
      {
        id: 'matching_pairs',
        title: t.games.matchingPairsTitle,
        subtitle: t.games.matchingPairsSub,
        detail: t.games.matchingPairsDesc,
      },
    ],
    [t]
  );

  const scopedWords = useMemo(() => {
    const filtered = words.filter((w) => {
      if (scope !== 'all' && w.status !== scope) return false;
      if (levelFilter !== 'ALL' && w.level !== levelFilter) return false;
      return true;
    });
    return filtered.length > 0 ? filtered : words;
  }, [words, scope, levelFilter]);

  const stopDictationAudio = useCallback(() => {
    dictPlayFlagRef.current = false;
    setDictIsPlaying(false);
    stopSpeaking();
  }, []);

  const setupDictationSession = useCallback(
    (mode: 'passages' | 'words', passageIdx = 0) => {
      stopDictationAudio();
      setDictResult(null);
      setDictWarn(null);
      setDictInput('');
      setDictChunkIdx(0);

      if (mode === 'words') {
        const count = questionLimit > 0 ? Math.min(questionLimit, 20) : 10;
        const picked = shuffle(scopedWords).slice(0, Math.max(3, count));
        setDictTargetWords(picked);
        setDictChunks(picked.map((w) => w.word));
        setDictPassages([]);
        setDictPassageIdx(0);
      } else {
        const list: DictationPassageItem[] = [];
        for (const txt of texts) {
          if (txt.rawText.trim().length > 15) {
            const clippedSentences = txt.sentences.slice(0, 6).map((s) => s.en).join(' ');
            list.push({
              id: txt.id,
              title: txt.title,
              text: clippedSentences || txt.rawText.slice(0, 600),
              targetWords: [],
            });
          }
        }
        const wordsWithExamples = shuffle(
          scopedWords.filter((w) => w.examples.length > 0)
        ).slice(0, 4);
        if (wordsWithExamples.length >= 2) {
          list.push({
            id: 'vocab-compiled',
            title:
              lang === 'ru'
                ? 'Предложения из вашего словаря'
                : lang === 'en'
                ? 'Sentences from Your Vocabulary'
                : 'Sözlügiňizdäki sözlemler',
            text: wordsWithExamples.map((w) => w.examples[0].en).join(' '),
            targetWords: wordsWithExamples,
          });
        }
        for (const sp of STARTER_PASSAGES) {
          list.push({
            id: sp.id,
            title: sp.title,
            text: sp.text,
            targetWords: [],
          });
        }

        const safeIdx = passageIdx % list.length;
        const active = list[safeIdx];
        setDictPassages(list);
        setDictPassageIdx(safeIdx);
        setDictTargetWords(active.targetWords);
        setDictChunks(splitIntoDictationChunks(active.text));
      }
    },
    [lang, questionLimit, scopedWords, stopDictationAudio, texts]
  );

  const playDictationFrom = useCallback(
    (startIndex: number, chunksOverride?: string[]) => {
      const targetChunks = chunksOverride ?? dictChunks;
      if (targetChunks.length === 0) return;
      const clamped = Math.max(0, Math.min(startIndex, targetChunks.length - 1));
      dictPlayFlagRef.current = true;
      setDictIsPlaying(true);
      setDictChunkIdx(clamped);

      if (!dictAutoNext) {
        speakEnglish(targetChunks[clamped], {
          rate: dictRateRef.current,
          onEnd: () => {
            dictPlayFlagRef.current = false;
            setDictIsPlaying(false);
          },
          onError: () => {
            dictPlayFlagRef.current = false;
            setDictIsPlaying(false);
          },
        });
        return;
      }

      speakSentencesSequentially(targetChunks, {
        startIndex: clamped,
        pauseBetweenMs: dictMode === 'words' ? 850 : 650,
        rate: dictRateRef.current,
        getRate: () => dictRateRef.current,
        shouldContinue: () => dictPlayFlagRef.current,
        onSentenceStart: (idx) => setDictChunkIdx(idx),
        onComplete: () => {
          dictPlayFlagRef.current = false;
          setDictIsPlaying(false);
        },
      });
    },
    [dictAutoNext, dictChunks, dictMode]
  );

  const startGame = (kind: GameKind) => {
    stopDictationAudio();
    setActiveGame(kind);
    setCurrentIdx(0);
    setRetryPass(1);
    setPassStartIdx(0);
    setInitialRoundTotal(0);
    setReviews([]);
    setLastRecord(null);
    setCurrentFeedback(null);
    setTextInput('');
    setSelectedChoice(null);

    if (kind === 'dictation') {
      setupDictationSession(dictMode, 0);
      return;
    }

    const applyLimit = <T,>(arr: T[]): T[] =>
      questionLimit > 0 ? arr.slice(0, questionLimit) : arr;

    if (kind === 'sentence_translate') {
      const vocabSentences: GrammarQuestion[] = scopedWords
        .filter((w) => w.examples.length > 0)
        .map((w) => {
          const exPrompt =
            effectivePromptLang === 'ru' && w.examples[0].ru
              ? w.examples[0].ru
              : w.examples[0].tk;
          const meaning = getWordMeaning(w, effectivePromptLang);
          return {
            id: `vg-${w.id}`,
            type: 'translate_tk_to_en',
            promptTk: exPrompt,
            promptRu: w.examples[0].ru || w.examples[0].tk,
            hint: `${w.word} (${meaning})`,
            expectedAnswers: [w.examples[0].en],
            explanationTk: `"${w.word}" (${meaning}) → "${w.examples[0].en}".`,
            topic: t.games.sentenceTranslateTitle,
            targetWord: w.word,
            level: w.level,
          };
        });
      const explicitTranslate = grammarQuestions.filter(
        (g) =>
          g.type === 'translate_tk_to_en' &&
          (levelFilter === 'ALL' || !g.level || g.level === levelFilter)
      );
      const pool = applyLimit(shuffle([...explicitTranslate, ...vocabSentences]));
      setRoundGrammar(pool);
      setInitialRoundTotal(pool.length);
      return;
    }

    if (kind === 'grammar_blank') {
      const blanks = grammarQuestions.filter(
        (g) =>
          g.type === 'fill_blank' &&
          (levelFilter === 'ALL' || !g.level || g.level === levelFilter)
      );
      const vocabBlanks: GrammarQuestion[] = scopedWords
        .filter((w) => {
          const ex = w.examples[0]?.en;
          return ex && ex.toLowerCase().includes(w.word.toLowerCase());
        })
        .map((w) => {
          const ex = w.examples[0];
          const regex = new RegExp(`\\b${w.word}\\b`, 'i');
          const template = ex.en.replace(regex, '___');
          const meaning = getWordMeaning(w, effectivePromptLang);
          const promptSub =
            effectivePromptLang === 'ru' ? ex.ru || ex.tk || meaning : ex.tk || meaning;
          return {
            id: `vb-${w.id}`,
            type: 'fill_blank',
            promptTk: promptSub,
            promptRu: ex.ru || meaning,
            englishTemplate: template === ex.en ? `${ex.en} (___)` : template,
            hint: meaning,
            expectedAnswers: [w.word],
            explanationTk: `"${w.word}" (${w.transcription}) — ${meaning}`,
            topic: t.games.grammarBlankTitle,
            targetWord: w.word,
            level: w.level,
          };
        });
      const pool = applyLimit(shuffle([...blanks, ...vocabBlanks]));
      setRoundGrammar(pool);
      setInitialRoundTotal(pool.length);
      return;
    }

    const picked =
      kind === 'matching_pairs'
        ? shuffle(scopedWords).slice(
            0,
            Math.min(questionLimit > 0 ? questionLimit : 8, 10)
          )
        : applyLimit(shuffle(scopedWords));
    setRoundWords(picked);
    setInitialRoundTotal(picked.length);

    if (kind === 'matching_pairs') {
      setMatchLeft(shuffle(picked));
      setMatchRight(shuffle(picked));
      setPickedLeftId(null);
      setMatchedIds(new Set());
      setWrongMatchAttempts(new Set());
    }
  };

  const handleGenerateOnlineGrammar = async () => {
    setIsGeneratingGrammar(true);
    setGenNotice(null);
    try {
      const res = await apiPostJson('/api/game/generate-grammar', {
        words: scopedWords.slice(0, 12).map((w) => ({
          word: w.word,
          tk: w.turkmenTranslation,
        })),
        count: Math.min(questionLimit > 0 ? questionLimit : 8, 12),
        level: levelFilter !== 'ALL' ? levelFilter : undefined,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      const created: GrammarQuestion[] = (data.questions || []).map(
        (q: Omit<GrammarQuestion, 'id'>, idx: number) => ({
          ...q,
          id: `g-ai-${Date.now()}-${idx}`,
        })
      );
      if (created.length) {
        onAddGrammarQuestions(created);
        setGenNotice(`+${created.length}`);
      }
    } catch (err) {
      setGenNotice(err instanceof Error ? err.message : 'Error');
    } finally {
      setIsGeneratingGrammar(false);
    }
  };

  const currentWord = roundWords[currentIdx] ?? null;
  const currentGrammar = roundGrammar[currentIdx] ?? null;

  const recallPrompt = useMemo(() => {
    if (activeGame !== 'word_builder' || !currentWord) return null;
    return buildWordRecallPrompt(currentWord, texts, effectivePromptLang);
  }, [activeGame, currentWord, texts, effectivePromptLang]);

  const mcOptions = useMemo(() => {
    if (activeGame !== 'multiple_choice' || !currentWord) return [];
    const targetMeaning = getWordMeaning(currentWord, effectivePromptLang);
    const distractors = shuffle(
      words.filter((w) => w.id !== currentWord.id)
    )
      .slice(0, 3)
      .map((w) => getWordMeaning(w, effectivePromptLang));
    return shuffle([targetMeaning, ...distractors]);
  }, [activeGame, currentWord, effectivePromptLang, words]);

  const recordGameTopicOutcome = useCallback(
    (game: GameKind, reviewItems: QuestionReviewItem[]) => {
      const correctCount = reviewItems.filter((r) => r.isCorrect).length;
      const total = Math.max(1, reviewItems.length);
      if (game === 'word_builder') {
        onRecordTopicStat(
          'vocab-recall',
          t.games.wordBuilderTitle,
          'vocab',
          correctCount,
          total
        );
      } else if (game === 'multiple_choice') {
        onRecordTopicStat(
          'vocab-choice',
          t.games.multipleChoiceTitle,
          'vocab',
          correctCount,
          total
        );
      } else if (game === 'sentence_translate') {
        onRecordTopicStat(
          'sentence-translate',
          t.games.sentenceTranslateTitle,
          'grammar',
          correctCount,
          total
        );
      } else if (game === 'grammar_blank') {
        onRecordTopicStat(
          'grammar-blank',
          t.games.grammarBlankTitle,
          'grammar',
          correctCount,
          total
        );
      }
    },
    [onRecordTopicStat, t]
  );

  const advanceOrFinish = useCallback(
    (nextReviews: QuestionReviewItem[]) => {
      const isGrammarRound =
        activeGame === 'sentence_translate' || activeGame === 'grammar_blank';
      const total = isGrammarRound ? roundGrammar.length : roundWords.length;

      if (currentIdx + 1 >= total) {
        const currentPassReviews = nextReviews.slice(passStartIdx);

        if (repeatUntilMastered) {
          if (isGrammarRound) {
            const missedGrammar = roundGrammar.filter(
              (_, i) => !currentPassReviews[i]?.isCorrect
            );
            if (missedGrammar.length > 0) {
              setRoundGrammar(shuffle(missedGrammar));
              setCurrentIdx(0);
              setPassStartIdx(nextReviews.length);
              setRetryPass((p) => p + 1);
              setCurrentFeedback(null);
              setTextInput('');
              setSelectedChoice(null);
              return;
            }
          } else {
            const missedWords = roundWords.filter(
              (_, i) => !currentPassReviews[i]?.isCorrect
            );
            if (missedWords.length > 0) {
              setRoundWords(shuffle(missedWords));
              setCurrentIdx(0);
              setPassStartIdx(nextReviews.length);
              setRetryPass((p) => p + 1);
              setCurrentFeedback(null);
              setTextInput('');
              setSelectedChoice(null);
              return;
            }
          }
        }

        const firstPassLen =
          initialRoundTotal > 0 ? initialRoundTotal : currentPassReviews.length;
        const firstPassReviews = nextReviews.slice(0, firstPassLen);

        const gameLabel =
          GAME_CARDS.find((c) => c.id === activeGame)?.title || 'Test';
        const record = onFinishGame(
          gameLabel,
          firstPassReviews.map((r) => ({
            wordId: r.wordId,
            wordText: r.wordText,
            isCorrect: r.isCorrect,
          }))
        );
        if (activeGame) {
          recordGameTopicOutcome(activeGame, firstPassReviews);
        }
        if (onRecordMistakes) {
          const now = Date.now();
          const wrongItems: MistakeRecord[] = firstPassReviews
            .filter((r) => !r.isCorrect)
            .map((r, idx) => ({
              id: `m-game-${now}-${idx}`,
              skill:
                activeGame === 'sentence_translate' || activeGame === 'grammar_blank'
                  ? 'grammar'
                  : 'games',
              topic: gameLabel,
              itemPrompt: r.prompt,
              userAnswer: r.userAnswer || '—',
              expectedAnswer: r.correctAnswer,
              explanation: r.explanationTk,
              timestamp: now,
            }));
          if (wrongItems.length > 0) onRecordMistakes(wrongItems);
        }
        setLastRecord(record);
      } else {
        setCurrentIdx((i) => i + 1);
        setCurrentFeedback(null);
        setTextInput('');
        setSelectedChoice(null);
      }
    },
    [
      GAME_CARDS,
      activeGame,
      currentIdx,
      initialRoundTotal,
      onFinishGame,
      passStartIdx,
      recordGameTopicOutcome,
      repeatUntilMastered,
      roundGrammar,
      roundWords,
    ]
  );

  // Auto-focus cursor into input box whenever moving to a new question
  useEffect(() => {
    if (!activeGame || lastRecord || currentFeedback) return;
    const timer = setTimeout(() => {
      if (activeGame === 'word_builder') {
        textInputRef.current?.focus();
      } else if (
        activeGame === 'sentence_translate' ||
        activeGame === 'grammar_blank'
      ) {
        textAreaRef.current?.focus();
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [activeGame, currentIdx, lastRecord, currentFeedback]);

  // Pressing Enter while feedback is displayed advances to next question immediately
  useEffect(() => {
    if (!activeGame || lastRecord || !currentFeedback) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        advanceOrFinish(reviews);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeGame, lastRecord, currentFeedback, advanceOrFinish, reviews]);

  // Sentence-Context Word Recall (type the missing word into the sentence blank)
  const submitWordBuilder = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentWord || !recallPrompt || currentFeedback) return;
    const answer = textInput.trim();
    if (!answer) return;

    const meaning = getWordMeaning(currentWord, effectivePromptLang);
    const normAnswer = answer.toLowerCase().replace(/’/g, "'");
    const isCorrect = recallPrompt.acceptedWords.includes(normAnswer);
    const review: QuestionReviewItem = {
      prompt: `${recallPrompt.maskedSentence} — "${recallPrompt.sentenceTranslation}"`,
      userAnswer: answer,
      correctAnswer: recallPrompt.expectedWord,
      isCorrect,
      explanationTk: `"${recallPrompt.fullSentenceEn}" · ${currentWord.word} (${currentWord.transcription}${
        currentWord.phoneticGuide ? ` · ${currentWord.phoneticGuide}` : ''
      }) — "${meaning}"`,
      wordId: currentWord.id,
      wordText: currentWord.word,
      passNumber: retryPass,
    };
    setCurrentFeedback(review);
    setReviews((prev) => [...prev, review]);
  };

  const submitMultipleChoice = (choice: string) => {
    if (!currentWord || currentFeedback) return;
    setSelectedChoice(choice);
    const targetMeaning = getWordMeaning(currentWord, effectivePromptLang);
    const isCorrect = choice === targetMeaning;
    const review: QuestionReviewItem = {
      prompt: `${currentWord.word} (${currentWord.transcription})`,
      userAnswer: choice,
      correctAnswer: targetMeaning,
      isCorrect,
      explanationTk: `"${currentWord.word}" — "${targetMeaning}". ${
        currentWord.examples[0] ? `"${currentWord.examples[0].en}"` : ''
      }`,
      wordId: currentWord.id,
      wordText: currentWord.word,
      passNumber: retryPass,
    };
    setCurrentFeedback(review);
    setReviews((prev) => [...prev, review]);
  };

  const submitGrammarOrTranslate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentGrammar || currentFeedback || !textInput.trim()) return;
    const answer = textInput.trim();

    const localizedPrompt =
      lang === 'ru' && currentGrammar.promptRu
        ? currentGrammar.promptRu
        : currentGrammar.promptTk;
    const localizedExplain =
      lang === 'ru' && currentGrammar.explanationRu
        ? currentGrammar.explanationRu
        : lang === 'en' && currentGrammar.explanationEn
        ? currentGrammar.explanationEn
        : currentGrammar.explanationTk;

    const matchedWordObj = currentGrammar.targetWord
      ? words.find(
          (w) =>
            w.word.toLowerCase() === currentGrammar.targetWord?.toLowerCase()
        )
      : undefined;

    setIsEvaluating(true);
    try {
      const res = await apiPostJson('/api/game/evaluate', {
        mode: currentGrammar.type,
        promptTk: localizedPrompt,
        englishTemplate: currentGrammar.englishTemplate,
        userAnswer: answer,
        expectedAnswers: currentGrammar.expectedAnswers,
        targetWord: currentGrammar.targetWord,
        uiLang: lang,
      });
      const data = await res.json();
      if (res.ok) {
        const review: QuestionReviewItem = {
          prompt: currentGrammar.englishTemplate
            ? `${localizedPrompt} — ${currentGrammar.englishTemplate}`
            : localizedPrompt,
          userAnswer: answer,
          correctAnswer:
            data.correctedAnswer || currentGrammar.expectedAnswers[0],
          isCorrect: Boolean(data.isCorrect),
          explanationTk: `${data.explanationTk || localizedExplain}${
            data.grammarTipTk ? ` (${data.grammarTipTk})` : ''
          }`,
          wordId: matchedWordObj?.id,
          wordText: matchedWordObj?.word || currentGrammar.topic,
          passNumber: retryPass,
        };
        setCurrentFeedback(review);
        setReviews((prev) => [...prev, review]);
        setIsEvaluating(false);
        return;
      }
    } catch {
      // Offline fallback below
    } finally {
      setIsEvaluating(false);
    }

    const normUser = normalizeAnswerForOfflineMatch(answer);
    const isCorrect = currentGrammar.expectedAnswers.some(
      (exp) => normalizeAnswerForOfflineMatch(exp) === normUser
    );
    const review: QuestionReviewItem = {
      prompt: currentGrammar.englishTemplate
        ? `${localizedPrompt} — ${currentGrammar.englishTemplate}`
        : localizedPrompt,
      userAnswer: answer,
      correctAnswer: currentGrammar.expectedAnswers[0],
      isCorrect,
      explanationTk: localizedExplain,
      wordId: matchedWordObj?.id,
      wordText: matchedWordObj?.word || currentGrammar.topic,
      passNumber: retryPass,
    };
    setCurrentFeedback(review);
    setReviews((prev) => [...prev, review]);
  };

  const handleMatchRightPick = (rightWord: VocabWord) => {
    if (!pickedLeftId || matchedIds.has(rightWord.id)) return;
    if (pickedLeftId === rightWord.id) {
      const nextMatched = new Set(matchedIds);
      nextMatched.add(rightWord.id);
      setMatchedIds(nextMatched);
      setPickedLeftId(null);

      if (nextMatched.size === matchLeft.length) {
        const finalReviews: QuestionReviewItem[] = matchLeft.map((w) => {
          const hadMistake = wrongMatchAttempts.has(w.id);
          const meaning = getWordMeaning(w, effectivePromptLang);
          return {
            prompt: w.word,
            userAnswer: hadMistake ? '—' : meaning,
            correctAnswer: meaning,
            isCorrect: !hadMistake,
            explanationTk: `${w.word} (${w.transcription}) — ${meaning}`,
            wordId: w.id,
            wordText: w.word,
          };
        });
        setReviews(finalReviews);
        const record = onFinishGame(
          t.games.matchingPairsTitle,
          finalReviews.map((r) => ({
            wordId: r.wordId,
            wordText: r.wordText,
            isCorrect: r.isCorrect,
          }))
        );
        onRecordTopicStat(
          'vocab-matching',
          t.games.matchingPairsTitle,
          'vocab',
          finalReviews.filter((r) => r.isCorrect).length,
          Math.max(1, finalReviews.length)
        );
        setLastRecord(record);
      }
    } else {
      setWrongMatchAttempts((prev) => new Set(prev).add(pickedLeftId));
      setPickedLeftId(null);
    }
  };

  const handleGradeDictation = () => {
    if (!dictInput.trim()) {
      setDictWarn(t.games.dictationEmptyWarn);
      return;
    }
    stopDictationAudio();
    setDictWarn(null);

    const expectedFull =
      dictMode === 'words'
        ? dictChunks.join(' ')
        : dictPassages[dictPassageIdx]?.text || dictChunks.join(' ');

    const result = computeDictationDiff(expectedFull, dictInput);
    setDictResult(result);

    onRecordTopicStat(
      'dictation',
      t.games.dictationTitle,
      'dictation',
      result.exactCount,
      Math.max(1, result.totalExpected)
    );

    // Update known/unknown stats for target words in dictation
    if (dictTargetWords.length > 0) {
      const typedNormSet = new Set(
        dictInput
          .toLowerCase()
          .replace(/’/g, "'")
          .split(/\s+/)
          .map((s) => s.replace(/^[^a-z']+|[^a-z']+$/g, ''))
          .filter(Boolean)
      );
      onFinishGame(
        t.games.dictationTitle,
        dictTargetWords.map((w) => ({
          wordId: w.id,
          wordText: w.word,
          isCorrect: typedNormSet.has(w.word.toLowerCase()),
        }))
      );
    }

    if (onRecordMistakes) {
      const now = Date.now();
      const missedTokens = result.tokens
        .filter((tok) => tok.kind !== 'correct' && tok.expected)
        .slice(0, 12);
      if (missedTokens.length > 0) {
        onRecordMistakes(
          missedTokens.map((tok, idx) => ({
            id: `m-dict-${now}-${idx}`,
            skill: 'games',
            topic: t.games.dictationTitle,
            itemPrompt: expectedFull.slice(0, 100),
            userAnswer: tok.actual || '—',
            expectedAnswer: tok.expected || '—',
            explanation: t.games.dictationTitle,
            timestamp: now,
          }))
        );
      }
    }
  };

  // Hub View (No active game selected)
  if (!activeGame) {
    return (
      <section className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {t.games.title}
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {t.games.subtitle}
            </p>
          </div>

          <button
            type="button"
            disabled={isGeneratingGrammar}
            onClick={() => void handleGenerateOnlineGrammar()}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 transition-colors cursor-pointer dark:text-emerald-300 whitespace-nowrap"
          >
            {isGeneratingGrammar ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{t.games.generateOnlineBtn}</span>
          </button>
        </div>

        {genNotice && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
            {genNotice}
          </div>
        )}

        {/* Scope, CEFR Level & Question Limit Selector Bar */}
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 space-y-3.5 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {t.games.scopePrompt}
            </span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
              <button
                type="button"
                onClick={() => setScope('unknown')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  scope === 'unknown'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.games.unknownWords} ({words.filter((w) => w.status === 'unknown').length})
              </button>
              <button
                type="button"
                onClick={() => setScope('known')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  scope === 'known'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.games.knownWords} ({words.filter((w) => w.status === 'known').length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.games.allWords} ({words.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 dark:border-slate-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 mr-1">
                {t.games.levelLabel}
              </span>
              <button
                type="button"
                onClick={() => setLevelFilter('ALL')}
                className={`rounded-md px-2.5 py-1 font-mono cursor-pointer ${
                  levelFilter === 'ALL'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                    : 'bg-slate-100 text-slate-600 dark:bg-[#0B0F17] dark:text-slate-400'
                }`}
              >
                {t.games.allLabel}
              </button>
              {CEFR_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-md px-2.5 py-1 font-mono cursor-pointer ${
                    levelFilter === lvl
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                      : 'bg-slate-100 text-slate-600 dark:bg-[#0B0F17] dark:text-slate-400'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 mr-1">
                {t.games.questionLimitLabel}
              </span>
              {[5, 10, 15, 20, 30, 0].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setQuestionLimit(num)}
                  className={`rounded-md px-2.5 py-1 font-mono tabular-nums cursor-pointer ${
                    questionLimit === num
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 font-semibold'
                      : 'bg-slate-100 text-slate-600 dark:bg-[#0B0F17] dark:text-slate-400'
                  }`}
                >
                  {num === 0 ? t.games.allLabel : num}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={200}
                value={questionLimit === 0 ? '' : questionLimit}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setQuestionLimit(val > 0 ? Math.min(200, val) : 0);
                }}
                placeholder={t.games.customLimitPlaceholder}
                aria-label={t.games.questionLimitLabel}
                className="w-16 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-base sm:text-xs tabular-nums dark:border-slate-700 dark:bg-[#0B0F17]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800/80 text-xs">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={repeatUntilMastered}
                onChange={(e) => setRepeatUntilMastered(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {t.games.repeatUntilMasteredLabel}
              </span>
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                — {t.games.repeatUntilMasteredHint}
              </span>
            </label>
          </div>

          {lang === 'en' && onChangeGamePromptLang && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800/80 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                {t.games.gamePromptLangLabel}
              </span>
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
                {(['tk', 'ru'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onChangeGamePromptLang(code)}
                    className={`rounded-md px-3 py-1 text-xs font-bold uppercase cursor-pointer ${
                      effectivePromptLang === code
                        ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3x2 Game Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {GAME_CARDS.map((card, idx) => (
            <button
              key={card.id}
              type="button"
              onClick={() => startGame(card.id)}
              className="group text-left rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-emerald-500/60 dark:border-slate-800 dark:bg-[#131924] dark:hover:border-emerald-500/50 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-3">
                  <span className="font-mono tabular-nums">
                    0{idx + 1}. {card.subtitle}
                  </span>
                </div>
                <h2 className="font-display text-xl font-semibold text-slate-900 group-hover:text-emerald-600 dark:text-slate-50 dark:group-hover:text-emerald-400 transition-colors">
                  {card.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {card.detail}
                </p>
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {t.games.startBtn}
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  }

  // Results Screen
  if (lastRecord) {
    const percent = Math.round(
      (lastRecord.correctCount / Math.max(1, lastRecord.totalQuestions)) * 100
    );
    const mastered100 =
      repeatUntilMastered &&
      activeGame !== 'matching_pairs' &&
      activeGame !== 'dictation';
    return (
      <section className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lastRecord.gameType} · {t.games.resultLabel}
              </p>
              {mastered100 ? (
                <>
                  <h2 className="mt-1 font-display text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {lastRecord.totalQuestions} / {lastRecord.totalQuestions}{' '}
                    {t.games.mastered100Badge}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {t.games.firstTryScoreLabel}: {lastRecord.correctCount} /{' '}
                    {lastRecord.totalQuestions} ({percent}%)
                    {retryPass > 1 ? ` · ${retryPass} ${t.games.passLabel}` : ''}
                  </p>
                </>
              ) : (
                <h2 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                  {lastRecord.correctCount} / {lastRecord.totalQuestions}{' '}
                  {t.games.correct} ({percent}%)
                </h2>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startGame(activeGame)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t.games.playAgain}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopDictationAudio();
                  setActiveGame(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.games.backToGames}</span>
              </button>
            </div>
          </div>

          {(lastRecord.promotedWords.length > 0 ||
            lastRecord.demotedWords.length > 0) && (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {lastRecord.promotedWords.length > 0 && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {t.games.promotedTitle} ({lastRecord.promotedWords.length})
                  </p>
                  <p className="mt-1 text-sm text-emerald-900 dark:text-emerald-100">
                    {lastRecord.promotedWords.join(', ')}
                  </p>
                </div>
              )}
              {lastRecord.demotedWords.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {t.games.demotedTitle} ({lastRecord.demotedWords.length})
                  </p>
                  <p className="mt-1 text-sm text-amber-900 dark:text-amber-100">
                    {lastRecord.demotedWords.join(', ')}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="mt-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.games.detailedResultsTitle}
            </h3>
            {reviews.map((item, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.games.questionPrefix} {idx + 1}
                      {item.passNumber && item.passNumber > 1
                        ? ` · ${t.games.passLabel} #${item.passNumber}`
                        : ''}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.prompt}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      item.isCorrect
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t.games.correct}</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />
                        <span>{t.games.wrong}</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-slate-50 px-3 py-2 dark:bg-[#0B0F17]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {t.games.yourAnswer}:{' '}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {item.userAnswer}
                    </span>
                  </div>
                  <div className="rounded bg-slate-50 px-3 py-2 dark:bg-[#0B0F17]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {t.games.correctAnswer}:{' '}
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {item.correctAnswer}
                    </span>
                  </div>
                </div>

                <p className="mt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong>{t.games.explanationLabel}:</strong> {item.explanationTk}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // Active Game Stage
  const totalCount =
    activeGame === 'sentence_translate' || activeGame === 'grammar_blank'
      ? roundGrammar.length
      : roundWords.length;

  const willRepeatAfterPass =
    repeatUntilMastered &&
    currentIdx + 1 >= totalCount &&
    reviews.slice(passStartIdx).some((r) => !r.isCorrect);

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            stopDictationAudio();
            setActiveGame(null);
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.games.backToGames}</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {retryPass > 1 &&
            activeGame !== 'matching_pairs' &&
            activeGame !== 'dictation' && (
              <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                {t.games.retryPassBadge} #{retryPass}
              </span>
            )}

          {lang === 'en' && onChangeGamePromptLang && (
            <div className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/5 px-1.5 py-0.5 text-[11px]">
              {(['tk', 'ru'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeGamePromptLang(code)}
                  className={`rounded px-2 py-0.5 font-bold uppercase cursor-pointer ${
                    effectivePromptLang === code
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          )}

          {activeGame !== 'matching_pairs' &&
            activeGame !== 'dictation' &&
            totalCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {t.games.questionCounter} {currentIdx + 1} / {totalCount}
              </span>
            )}
        </div>
      </div>

      {/* 1. WORD RECALL IN SENTENCE CONTEXT */}
      {activeGame === 'word_builder' && currentWord && recallPrompt && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.games.wordBuilderTitle} · {currentWord.level} · {currentWord.partOfSpeech}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.games.wordBuilderNoHintNote}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                speakEnglish(
                  currentFeedback
                    ? recallPrompt.fullSentenceEn
                    : `${recallPrompt.beforeBlank} ... ${recallPrompt.afterBlank}`,
                  { rate: 0.9 }
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer shrink-0"
            >
              <Volume2 className="h-4 w-4 text-sky-500" />
              <span>{t.games.listenBtn}</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]">
            <p className="font-display text-lg sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 leading-relaxed">
              <span>{recallPrompt.beforeBlank}</span>
              <span
                className={`inline-flex min-w-[88px] items-center justify-center rounded-md border-b-2 px-2.5 py-0.5 mx-1 font-mono text-base sm:text-xl font-bold transition-colors ${
                  currentFeedback
                    ? currentFeedback.isCorrect
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {currentFeedback
                  ? recallPrompt.expectedWord
                  : textInput.trim() || '______'}
              </span>
              <span>{recallPrompt.afterBlank}</span>
            </p>

            <div className="border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.games.recallSentenceLabel}
              </p>
              <p className="mt-1 text-sm sm:text-base font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                {recallPrompt.sentenceTranslation}
              </p>
            </div>
          </div>

          <form onSubmit={submitWordBuilder} className="flex flex-wrap gap-3">
            <input
              ref={textInputRef}
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={Boolean(currentFeedback)}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={t.games.wordBuilderPlaceholder}
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-base text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
            {!currentFeedback && (
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                {t.games.checkBtn}
              </button>
            )}
          </form>

          {currentFeedback && (
            <FeedbackBox
              lang={lang}
              feedback={currentFeedback}
              isLast={currentIdx + 1 >= totalCount}
              nextLabel={willRepeatAfterPass ? t.games.repeatMissedEnter : undefined}
              onNext={() => advanceOrFinish(reviews)}
            />
          )}
        </div>
      )}

      {/* 2. MULTIPLE CHOICE */}
      {activeGame === 'multiple_choice' && currentWord && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.games.multipleChoiceTitle} · {currentWord.level} · {currentWord.partOfSpeech}
              </p>
              <h2 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
                {currentWord.word}
              </h2>
              <p className="mt-1 font-mono text-sm text-sky-700 dark:text-sky-300">
                {currentWord.transcription}
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakEnglish(currentWord.word, { rate: 0.9 })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
            >
              <Volume2 className="h-4 w-4 text-sky-500" />
              <span>{t.games.listenBtn}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mcOptions.map((opt) => {
              const targetMeaning = getWordMeaning(currentWord, effectivePromptLang);
              const isSelected = selectedChoice === opt;
              const isTrueOption = opt === targetMeaning;
              let style =
                'border-slate-200 bg-slate-50 hover:border-emerald-500/60 dark:border-slate-800 dark:bg-[#0B0F17] dark:hover:border-emerald-500/60';
              if (currentFeedback) {
                if (isTrueOption) {
                  style =
                    'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-100';
                } else if (isSelected && !isTrueOption) {
                  style =
                    'border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-100';
                }
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(currentFeedback)}
                  onClick={() => submitMultipleChoice(opt)}
                  className={`rounded-lg border p-4 min-h-[48px] text-left text-sm font-medium transition-colors cursor-pointer ${style}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {currentFeedback && (
            <FeedbackBox
              lang={lang}
              feedback={currentFeedback}
              isLast={currentIdx + 1 >= totalCount}
              nextLabel={willRepeatAfterPass ? t.games.repeatMissedEnter : undefined}
              onNext={() => advanceOrFinish(reviews)}
            />
          )}
        </div>
      )}

      {/* 3. SENTENCE TRANSLATION & GRAMMAR FILL BLANK */}
      {(activeGame === 'sentence_translate' ||
        activeGame === 'grammar_blank') &&
        currentGrammar && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentGrammar.topic} ·{' '}
                {activeGame === 'grammar_blank'
                  ? t.games.writeMissingPrompt
                  : t.games.translatePrompt}
              </p>
              <h2 className="mt-2 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                {effectivePromptLang === 'ru' && currentGrammar.promptRu
                  ? currentGrammar.promptRu
                  : currentGrammar.promptTk}
              </h2>
              {currentGrammar.englishTemplate && (
                <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-sm sm:text-base text-slate-900 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-100">
                  {currentGrammar.englishTemplate}
                </p>
              )}
              {currentGrammar.hint && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>
                    {t.games.hintPrefix} {currentGrammar.hint}
                  </span>
                </p>
              )}
            </div>

            <form onSubmit={submitGrammarOrTranslate} className="space-y-3">
              <textarea
                ref={textAreaRef}
                rows={activeGame === 'sentence_translate' ? 3 : 2}
                disabled={Boolean(currentFeedback) || isEvaluating}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!currentFeedback && textInput.trim() && !isEvaluating) {
                      void submitGrammarOrTranslate();
                    }
                  }
                }}
                placeholder={
                  activeGame === 'grammar_blank'
                    ? t.games.grammarBlankPlaceholder
                    : t.games.sentenceTranslatePlaceholder
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm sm:text-base text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              {!currentFeedback && (
                <button
                  type="submit"
                  disabled={!textInput.trim() || isEvaluating}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                >
                  {isEvaluating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t.games.checkingBtn}</span>
                    </>
                  ) : (
                    <span>{t.games.checkBtn}</span>
                  )}
                </button>
              )}
            </form>

            {currentFeedback && (
              <FeedbackBox
                lang={lang}
                feedback={currentFeedback}
                isLast={currentIdx + 1 >= totalCount}
                nextLabel={willRepeatAfterPass ? t.games.repeatMissedEnter : undefined}
                onNext={() => advanceOrFinish(reviews)}
              />
            )}
          </div>
        )}

      {/* 4. FULL AUDIO DICTATION STUDIO (SPEED / REWIND / REPEAT / FORWARD / DIFF GRADING) */}
      {activeGame === 'dictation' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                {t.games.dictationTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.games.dictationSub}
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
              <button
                type="button"
                onClick={() => {
                  setDictMode('passages');
                  setupDictationSession('passages', 0);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  dictMode === 'passages'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.games.dictationModePassages}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDictMode('words');
                  setupDictationSession('words', 0);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  dictMode === 'words'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.games.dictationModeWords}
              </button>
            </div>
          </div>

          {/* Passage switcher if in passage mode */}
          {dictMode === 'passages' && dictPassages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {dictPassages.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setupDictationSession('passages', idx)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    idx === dictPassageIdx
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400'
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>
          )}

          {/* Audio Player Transport Controls */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4 dark:border-slate-800 dark:bg-[#0B0F17]/70">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (dictIsPlaying) {
                      stopDictationAudio();
                    } else {
                      playDictationFrom(dictChunkIdx);
                    }
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 sm:py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    dictIsPlaying
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950'
                  }`}
                >
                  {dictIsPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>{t.games.dictationPause}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>{t.games.dictationPlayAll}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const prev = Math.max(0, dictChunkIdx - 1);
                    stopSpeaking();
                    playDictationFrom(prev);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                  <span>{t.games.dictationRewind}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    playDictationFrom(dictChunkIdx);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.games.dictationRepeat}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(dictChunks.length - 1, dictChunkIdx + 1);
                    stopSpeaking();
                    playDictationFrom(next);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 sm:py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <span>{t.games.dictationForward}</span>
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              </div>

              <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                {t.games.dictationChunkLabel} {dictChunks.length ? dictChunkIdx + 1 : 0} / {dictChunks.length}
              </span>
            </div>

            {/* Speed Controls + Auto-Advance */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400 mr-1">
                  {t.games.dictationSpeedLabel}
                </span>
                {DICTATION_SPEEDS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => {
                      setDictRate(spd);
                      dictRateRef.current = spd;
                      if (dictIsPlaying) {
                        stopSpeaking();
                        playDictationFrom(dictChunkIdxRef.current);
                      }
                    }}
                    className={`rounded-md px-2.5 py-1 font-mono tabular-nums cursor-pointer ${
                      dictRate === spd
                        ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 font-semibold'
                        : 'bg-white border border-slate-300 text-slate-700 dark:bg-[#131924] dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {spd.toFixed(2)}×
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dictAutoNext}
                  onChange={(e) => setDictAutoNext(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                />
                <span>{t.games.dictationAutoNext}</span>
              </label>
            </div>

            {/* Optional Word meaning cue during Word Dictation */}
            {dictMode === 'words' && dictTargetWords[dictChunkIdx] && (
              <div className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                {t.games.dictationHintMeaning}{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {getWordMeaning(dictTargetWords[dictChunkIdx], effectivePromptLang)}
                </strong>
              </div>
            )}
          </div>

          {/* Dictation Writing Area */}
          <div className="space-y-3">
            <textarea
              rows={6}
              disabled={Boolean(dictResult)}
              value={dictInput}
              onChange={(e) => setDictInput(e.target.value)}
              placeholder={t.games.dictationInputPlaceholder}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm sm:text-base leading-relaxed text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
            {dictWarn && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{dictWarn}</p>
            )}

            {!dictResult && (
              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleGradeDictation}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t.games.dictationGradeBtn}</span>
                </button>
              </div>
            )}
          </div>

          {/* Dictation Diff Grade Breakdown */}
          {dictResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4 dark:border-slate-800 dark:bg-[#0B0F17]/70">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.games.dictationGradeTitle}
                  </p>
                  <h3 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {dictResult.scorePct}% · {dictResult.gradeLetter}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setupDictationSession(dictMode, dictPassageIdx)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.games.playAgain}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setupDictationSession(
                        dictMode,
                        dictMode === 'passages' ? dictPassageIdx + 1 : 0
                      )
                    }
                    className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                  >
                    {t.games.dictationNextPassage}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
                  <span className="block text-slate-600 dark:text-slate-300">
                    {t.games.dictationExactWords}
                  </span>
                  <strong className="font-mono text-base text-emerald-700 dark:text-emerald-300">
                    {dictResult.exactCount}
                  </strong>
                </div>
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2">
                  <span className="block text-slate-600 dark:text-slate-300">
                    {t.games.dictationWrongWords}
                  </span>
                  <strong className="font-mono text-base text-rose-700 dark:text-rose-300">
                    {dictResult.wrongCount}
                  </strong>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                  <span className="block text-slate-600 dark:text-slate-300">
                    {t.games.dictationMissingWords}
                  </span>
                  <strong className="font-mono text-base text-amber-700 dark:text-amber-300">
                    {dictResult.missingCount}
                  </strong>
                </div>
                <div className="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#131924]">
                  <span className="block text-slate-600 dark:text-slate-300">
                    {t.games.dictationExtraWords}
                  </span>
                  <strong className="font-mono text-base text-slate-800 dark:text-slate-100">
                    {dictResult.extraCount}
                  </strong>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.games.dictationDiffLegend}
              </p>

              <div className="rounded-lg border border-slate-200 bg-white p-4 leading-loose text-sm sm:text-base flex flex-wrap gap-x-2 gap-y-1.5 dark:border-slate-800 dark:bg-[#131924]">
                {dictResult.tokens.map((tok, idx) => {
                  if (tok.kind === 'correct') {
                    return (
                      <span
                        key={idx}
                        className="text-emerald-700 dark:text-emerald-300 font-medium"
                      >
                        {tok.expected}
                      </span>
                    );
                  }
                  if (tok.kind === 'wrong') {
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-700 dark:text-rose-300 font-medium"
                      >
                        <del className="opacity-75">{tok.actual}</del>
                        <span>→</span>
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          {tok.expected}
                        </strong>
                      </span>
                    );
                  }
                  if (tok.kind === 'missing') {
                    return (
                      <span
                        key={idx}
                        className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-800 dark:text-amber-200 font-semibold"
                      >
                        [{tok.expected}]
                      </span>
                    );
                  }
                  return (
                    <span
                      key={idx}
                      className="rounded bg-slate-200/80 px-1.5 py-0.5 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400"
                    >
                      {tok.actual}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. MATCHING PAIRS */}
      {activeGame === 'matching_pairs' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              {t.games.matchingPairsTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t.games.matchingInstruction}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              {matchLeft.map((w) => {
                const isMatched = matchedIds.has(w.id);
                const isPicked = pickedLeftId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => {
                      setPickedLeftId(w.id);
                      speakEnglish(w.word, { rate: 0.95 });
                    }}
                    className={`w-full rounded-lg border px-4 py-3 min-h-[44px] text-left transition-colors cursor-pointer ${
                      isMatched
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 opacity-60'
                        : isPicked
                        ? 'border-sky-500 bg-sky-500/15 text-sky-900 dark:text-sky-100'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-400 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-100'
                    }`}
                  >
                    <span className="font-display font-semibold">{w.word}</span>
                    <span className="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {w.transcription}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {matchRight.map((w) => {
                const isMatched = matchedIds.has(w.id);
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isMatched || !pickedLeftId}
                    onClick={() => handleMatchRightPick(w)}
                    className={`w-full rounded-lg border px-4 py-3 min-h-[44px] text-left text-sm transition-colors cursor-pointer ${
                      isMatched
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 opacity-60'
                        : 'border-slate-200 bg-slate-50 hover:border-emerald-500/60 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-200'
                    }`}
                  >
                    {getWordMeaning(w, effectivePromptLang)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

const FeedbackBox: React.FC<{
  lang: AppLanguage;
  feedback: QuestionReviewItem;
  isLast: boolean;
  nextLabel?: string;
  onNext: () => void;
}> = ({ lang, feedback, isLast, nextLabel, onNext }) => {
  const t = getT(lang);
  return (
    <div
      className={`rounded-lg border p-4 space-y-2.5 ${
        feedback.isCorrect
          ? 'border-emerald-500/40 bg-emerald-500/10'
          : 'border-rose-500/40 bg-rose-500/10'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
            feedback.isCorrect
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.isCorrect ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>{t.games.correct}</span>
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4" />
              <span>
                {t.games.wrong} — {t.games.correctAnswer}: {feedback.correctAnswer}
              </span>
            </>
          )}
        </span>
      </div>

      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed flex items-start gap-2">
        <BookOpen className="h-4 w-4 shrink-0 mt-0.5 text-slate-500 dark:text-slate-400" />
        <span>{feedback.explanationTk}</span>
      </p>

      <div className="pt-1 flex items-center gap-3">
        <button
          type="button"
          onClick={onNext}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white cursor-pointer"
        >
          {nextLabel || (isLast ? t.games.seeResultsEnter : t.games.nextQuestionEnter)}
        </button>
      </div>
    </div>
  );
};
