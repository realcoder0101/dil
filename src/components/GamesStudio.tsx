import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  CEFR_LEVELS,
  CEFRLevel,
  GrammarQuestion,
  TestResultRecord,
  VocabWord,
} from '../types';
import { speakEnglish } from '../utils/speech';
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
  words: VocabWord[];
  grammarQuestions: GrammarQuestion[];
  isOnline: boolean;
  onAddGrammarQuestions: (qs: GrammarQuestion[]) => void;
  onFinishGame: (
    gameLabel: string,
    outcomes: Array<{ wordId?: string; wordText: string; isCorrect: boolean }>
  ) => TestResultRecord;
}

interface QuestionReviewItem {
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanationTk: string;
  wordId?: string;
  wordText: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const GAME_CARDS: Array<{
  id: GameKind;
  title: string;
  subtitle: string;
  detail: string;
}> = [
  {
    id: 'word_builder',
    title: 'Söz Döretmek',
    subtitle: 'Harplary düzmek we dogry ýazuw',
    detail:
      'Türkmençe manysy boýunça garyşyk harplardan ýa-da klawiaturadan iňlis sözüni dogry dözüň.',
  },
  {
    id: 'sentence_translate',
    title: 'Sözlem Terjimesi',
    subtitle: 'Türkmençe → Iňlisçe terjime',
    detail:
      'Türkmen dilinde berlen sözlemi iňlisçä terjime ediň we grammatika düşündirişini alyň.',
  },
  {
    id: 'grammar_blank',
    title: 'Grammatika Boşluk',
    subtitle: 'Sözlem içinde dogry görnüşi ýazmak',
    detail:
      'Sözlemde haýsy wagt ýa-da sözüň ulanylmalydygyny tapyp boşluga ýazyň, netijäni görüň.',
  },
  {
    id: 'multiple_choice',
    title: 'Tiz Saýlama Testi',
    subtitle: '4 wariantdan dogry manyny saýlamak',
    detail:
      'Tötänleýin çykýan sözleriň takyk türkmençe terjimesini tiz tapyp özüňizi barlaň.',
  },
  {
    id: 'dictation',
    title: 'Eşit we Ýaz',
    subtitle: 'Aýdylyşy diňläp ýazmak',
    detail:
      'Iňlis sözüniň aýdylyşyny diňläň we harplaryny ýalňyşsyz ýazmagy türgenleşdiriň.',
  },
  {
    id: 'matching_pairs',
    title: 'Jübüt Tapmak',
    subtitle: 'Iňlisçe–Türkmençe jübütlemek',
    detail:
      'Tötänleýin saýlanan sözleri we terjimeleri çalt jübütläp ýatkeşligiňizi berkidiň.',
  },
];

export const GamesStudio: React.FC<GamesStudioProps> = ({
  words,
  grammarQuestions,
  isOnline,
  onAddGrammarQuestions,
  onFinishGame,
}) => {
  const [scope, setScope] = useState<ScopeKind>('all');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [questionLimit, setQuestionLimit] = useState<number>(10); // 0 = Ählisi
  const [activeGame, setActiveGame] = useState<GameKind | null>(null);
  const [isGeneratingGrammar, setIsGeneratingGrammar] = useState(false);
  const [genNotice, setGenNotice] = useState<string | null>(null);

  // Active session state
  const [roundWords, setRoundWords] = useState<VocabWord[]>([]);
  const [roundGrammar, setRoundGrammar] = useState<GrammarQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [reviews, setReviews] = useState<QuestionReviewItem[]>([]);
  const [lastRecord, setLastRecord] = useState<TestResultRecord | null>(null);

  // Per-question UI inputs
  const [textInput, setTextInput] = useState('');
  const [tileSlots, setTileSlots] = useState<Array<{ char: string; idx: number }>>([]);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [currentFeedback, setCurrentFeedback] = useState<QuestionReviewItem | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);

  // Input refs for automatic cursor focus on Enter / question change
  const textInputRef = useRef<HTMLInputElement>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  // Matching pairs state
  const [matchLeft, setMatchLeft] = useState<VocabWord[]>([]);
  const [matchRight, setMatchRight] = useState<VocabWord[]>([]);
  const [pickedLeftId, setPickedLeftId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [wrongMatchAttempts, setWrongMatchAttempts] = useState<Set<string>>(new Set());

  const scopedWords = useMemo(() => {
    const filtered = words.filter((w) => {
      if (scope !== 'all' && w.status !== scope) return false;
      if (levelFilter !== 'ALL' && w.level !== levelFilter) return false;
      return true;
    });
    return filtered.length > 0 ? filtered : words;
  }, [words, scope, levelFilter]);

  const startGame = (kind: GameKind) => {
    setActiveGame(kind);
    setCurrentIdx(0);
    setReviews([]);
    setLastRecord(null);
    setCurrentFeedback(null);
    setTextInput('');
    setTileSlots([]);
    setSelectedChoice(null);

    const applyLimit = <T,>(arr: T[]): T[] =>
      questionLimit > 0 ? arr.slice(0, questionLimit) : arr;

    if (kind === 'sentence_translate') {
      const vocabSentences: GrammarQuestion[] = scopedWords
        .filter((w) => w.examples.length > 0)
        .map((w) => ({
          id: `vg-${w.id}`,
          type: 'translate_tk_to_en',
          promptTk: w.examples[0].tk,
          hint: `Ulanylýan söz: ${w.word} (${w.turkmenTranslation})`,
          expectedAnswers: [w.examples[0].en],
          explanationTk: `Bu sözlemde "${w.word}" (${w.turkmenTranslation}) sözi ulanylýar. Dogry iňlisçe görnüşi: "${w.examples[0].en}".`,
          topic: 'Söz baýlygy we Sözlem',
          targetWord: w.word,
          level: w.level,
        }));
      const explicitTranslate = grammarQuestions.filter(
        (g) =>
          g.type === 'translate_tk_to_en' &&
          (levelFilter === 'ALL' || !g.level || g.level === levelFilter)
      );
      const pool = applyLimit(shuffle([...explicitTranslate, ...vocabSentences]));
      setRoundGrammar(pool);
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
          return {
            id: `vb-${w.id}`,
            type: 'fill_blank',
            promptTk: ex.tk,
            englishTemplate: template === ex.en ? `${ex.en} (Söz: ___)` : template,
            hint: `${w.turkmenTranslation} (${w.word[0]}...)`,
            expectedAnswers: [w.word],
            explanationTk: `Sözlemiň manysyna görä "${w.turkmenTranslation}" manysyny berýän "${w.word}" (${w.transcription}) sözi goýulmalydyr.`,
            topic: 'Kontekstde söz ulanylyşy',
            targetWord: w.word,
            level: w.level,
          };
        });
      const pool = applyLimit(shuffle([...blanks, ...vocabBlanks]));
      setRoundGrammar(pool);
      return;
    }

    const picked =
      kind === 'matching_pairs'
        ? shuffle(scopedWords).slice(0, Math.min(questionLimit > 0 ? questionLimit : 8, 10))
        : applyLimit(shuffle(scopedWords));
    setRoundWords(picked);

    if (kind === 'matching_pairs') {
      setMatchLeft(shuffle(picked));
      setMatchRight(shuffle(picked));
      setPickedLeftId(null);
      setMatchedIds(new Set());
      setWrongMatchAttempts(new Set());
    }
  };

  const handleGenerateOnlineGrammar = async () => {
    if (!isOnline) return;
    setIsGeneratingGrammar(true);
    setGenNotice(null);
    try {
      const res = await fetch('/api/game/generate-grammar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          words: scopedWords.slice(0, 12).map((w) => ({
            word: w.word,
            tk: w.turkmenTranslation,
          })),
          count: Math.min(questionLimit > 0 ? questionLimit : 8, 12),
          level: levelFilter !== 'ALL' ? levelFilter : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sorag döredip bolmady.');
      const created: GrammarQuestion[] = (data.questions || []).map(
        (q: Omit<GrammarQuestion, 'id'>, idx: number) => ({
          ...q,
          id: `g-ai-${Date.now()}-${idx}`,
        })
      );
      if (created.length) {
        onAddGrammarQuestions(created);
        setGenNotice(`${created.length} sany täze grammatika we terjime soragy goşuldy!`);
      }
    } catch (err) {
      setGenNotice(
        err instanceof Error ? err.message : 'Soraglar döredilende säwlik boldy.'
      );
    } finally {
      setIsGeneratingGrammar(false);
    }
  };

  const currentWord = roundWords[currentIdx] ?? null;
  const currentGrammar = roundGrammar[currentIdx] ?? null;

  const scrambledTiles = useMemo(() => {
    if (activeGame !== 'word_builder' || !currentWord) return [];
    const chars = currentWord.word.toLowerCase().split('');
    return shuffle(chars.map((char, idx) => ({ char, idx })));
  }, [activeGame, currentWord]);

  const mcOptions = useMemo(() => {
    if (activeGame !== 'multiple_choice' || !currentWord) return [];
    const distractors = shuffle(
      words.filter((w) => w.id !== currentWord.id)
    )
      .slice(0, 3)
      .map((w) => w.turkmenTranslation);
    return shuffle([currentWord.turkmenTranslation, ...distractors]);
  }, [activeGame, currentWord, words]);

  const advanceOrFinish = useCallback(
    (nextReviews: QuestionReviewItem[]) => {
      const total =
        activeGame === 'sentence_translate' || activeGame === 'grammar_blank'
          ? roundGrammar.length
          : roundWords.length;

      if (currentIdx + 1 >= total) {
        const gameLabel =
          GAME_CARDS.find((c) => c.id === activeGame)?.title || 'Test';
        const record = onFinishGame(
          gameLabel,
          nextReviews.map((r) => ({
            wordId: r.wordId,
            wordText: r.wordText,
            isCorrect: r.isCorrect,
          }))
        );
        setLastRecord(record);
      } else {
        setCurrentIdx((i) => i + 1);
        setCurrentFeedback(null);
        setTextInput('');
        setTileSlots([]);
        setSelectedChoice(null);
      }
    },
    [activeGame, currentIdx, onFinishGame, roundGrammar.length, roundWords.length]
  );

  // Auto-focus cursor into input box whenever moving to a new question
  useEffect(() => {
    if (!activeGame || lastRecord || currentFeedback) return;
    const timer = setTimeout(() => {
      if (activeGame === 'word_builder' || activeGame === 'dictation') {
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

  const submitWordBuilder = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentWord || currentFeedback) return;
    const answer = (
      textInput.trim() || tileSlots.map((t) => t.char).join('')
    ).trim();
    if (!answer) return;

    const isCorrect =
      answer.toLowerCase() === currentWord.word.toLowerCase();
    const review: QuestionReviewItem = {
      prompt: currentWord.turkmenTranslation,
      userAnswer: answer,
      correctAnswer: currentWord.word,
      isCorrect,
      explanationTk: `${currentWord.word} (${currentWord.transcription} · ${currentWord.phoneticGuide}) — "${currentWord.turkmenTranslation}". ${
        currentWord.examples[0]
          ? `Mysal: ${currentWord.examples[0].en}`
          : ''
      }`,
      wordId: currentWord.id,
      wordText: currentWord.word,
    };
    setCurrentFeedback(review);
    setReviews((prev) => [...prev, review]);
  };

  const submitMultipleChoice = (choice: string) => {
    if (!currentWord || currentFeedback) return;
    setSelectedChoice(choice);
    const isCorrect = choice === currentWord.turkmenTranslation;
    const review: QuestionReviewItem = {
      prompt: `${currentWord.word} (${currentWord.transcription})`,
      userAnswer: choice,
      correctAnswer: currentWord.turkmenTranslation,
      isCorrect,
      explanationTk: `"${currentWord.word}" sözüniň takyk türkmençe terjimesi: "${currentWord.turkmenTranslation}". ${
        currentWord.examples[0]
          ? `Sözlemde: "${currentWord.examples[0].en}" — ${currentWord.examples[0].tk}`
          : ''
      }`,
      wordId: currentWord.id,
      wordText: currentWord.word,
    };
    setCurrentFeedback(review);
    setReviews((prev) => [...prev, review]);
  };

  const submitDictation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWord || currentFeedback || !textInput.trim()) return;
    const isCorrect =
      textInput.trim().toLowerCase() === currentWord.word.toLowerCase();
    const review: QuestionReviewItem = {
      prompt: `Aýdylyşy diňläp ýazmak (${currentWord.turkmenTranslation})`,
      userAnswer: textInput.trim(),
      correctAnswer: currentWord.word,
      isCorrect,
      explanationTk: `Dogry ýazuwy: "${currentWord.word}" (${currentWord.transcription}). ${
        currentWord.pronunciationNote || ''
      }`,
      wordId: currentWord.id,
      wordText: currentWord.word,
    };
    setCurrentFeedback(review);
    setReviews((prev) => [...prev, review]);
  };

  const submitGrammarOrTranslate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentGrammar || currentFeedback || !textInput.trim()) return;
    const answer = textInput.trim();

    const matchedWordObj = currentGrammar.targetWord
      ? words.find(
          (w) =>
            w.word.toLowerCase() === currentGrammar.targetWord?.toLowerCase()
        )
      : undefined;

    if (isOnline) {
      setIsEvaluating(true);
      try {
        const res = await fetch('/api/game/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: currentGrammar.type,
            promptTk: currentGrammar.promptTk,
            englishTemplate: currentGrammar.englishTemplate,
            userAnswer: answer,
            expectedAnswers: currentGrammar.expectedAnswers,
            targetWord: currentGrammar.targetWord,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          const review: QuestionReviewItem = {
            prompt: currentGrammar.englishTemplate
              ? `${currentGrammar.promptTk} — ${currentGrammar.englishTemplate}`
              : currentGrammar.promptTk,
            userAnswer: answer,
            correctAnswer:
              data.correctedAnswer || currentGrammar.expectedAnswers[0],
            isCorrect: Boolean(data.isCorrect),
            explanationTk: `${data.explanationTk || currentGrammar.explanationTk}${
              data.grammarTipTk ? ` (${data.grammarTipTk})` : ''
            }`,
            wordId: matchedWordObj?.id,
            wordText: matchedWordObj?.word || currentGrammar.topic,
          };
          setCurrentFeedback(review);
          setReviews((prev) => [...prev, review]);
          setIsEvaluating(false);
          return;
        }
      } catch {
        // Fall back to offline evaluation seamlessly
      } finally {
        setIsEvaluating(false);
      }
    }

    const normUser = normalizeAnswerForOfflineMatch(answer);
    const isCorrect = currentGrammar.expectedAnswers.some(
      (exp) => normalizeAnswerForOfflineMatch(exp) === normUser
    );
    const review: QuestionReviewItem = {
      prompt: currentGrammar.englishTemplate
        ? `${currentGrammar.promptTk} — ${currentGrammar.englishTemplate}`
        : currentGrammar.promptTk,
      userAnswer: answer,
      correctAnswer: currentGrammar.expectedAnswers[0],
      isCorrect,
      explanationTk: currentGrammar.explanationTk,
      wordId: matchedWordObj?.id,
      wordText: matchedWordObj?.word || currentGrammar.topic,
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
          return {
            prompt: w.word,
            userAnswer: hadMistake ? 'Ýalňyş synanyşyk bilen' : w.turkmenTranslation,
            correctAnswer: w.turkmenTranslation,
            isCorrect: !hadMistake,
            explanationTk: `${w.word} (${w.transcription}) — ${w.turkmenTranslation}`,
            wordId: w.id,
            wordText: w.word,
          };
        });
        setReviews(finalReviews);
        const record = onFinishGame(
          'Jübüt Tapmak',
          finalReviews.map((r) => ({
            wordId: r.wordId,
            wordText: r.wordText,
            isCorrect: r.isCorrect,
          }))
        );
        setLastRecord(record);
      }
    } else {
      setWrongMatchAttempts((prev) => new Set(prev).add(pickedLeftId));
      setPickedLeftId(null);
    }
  };

  // Hub View (No active game selected)
  if (!activeGame) {
    return (
      <section className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Öwreniş Oýunlary we Grammatika Testleri
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Ýat tutan sözleriňizi tötänleýin barlaň. Öň bilýän sözüňizde ýalňyşsaňyz, ol awtomatik «Bilmeýän sözler» sanawyna gaýdyp goşulýar.
            </p>
          </div>

          {isOnline && (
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
              <span>Sözlerimden täze grammatika soraglary döret</span>
            </button>
          )}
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
              Haýsy sözlerden test etmeli?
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
                Bilmeýän sözler ({words.filter((w) => w.status === 'unknown').length})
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
                Bilýän sözler ({words.filter((w) => w.status === 'known').length})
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
                Ähli sözler ({words.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 dark:border-slate-800/80 text-xs">
            {/* CEFR filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 mr-1">
                Dereje:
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
                Ählisi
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

            {/* Question Count Limit */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 mr-1">
                Sorag sany:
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
                  {num === 0 ? 'Ählisi' : num}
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
                placeholder="Özüň"
                aria-label="Sorag sanyny el bilen ýaz"
                className="w-16 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-[#0B0F17]"
              />
            </div>
          </div>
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
                Başla →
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
    return (
      <section className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lastRecord.gameType} · Netije
              </p>
              <h2 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                {lastRecord.correctCount} / {lastRecord.totalQuestions} Dogry ({percent}%)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startGame(activeGame)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Täzeden oýna</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Oýunlar</span>
              </button>
            </div>
          </div>

          {(lastRecord.promotedWords.length > 0 ||
            lastRecord.demotedWords.length > 0) && (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {lastRecord.promotedWords.length > 0 && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Bilýän sözlere geçdi ({lastRecord.promotedWords.length})
                  </p>
                  <p className="mt-1 text-sm text-emerald-900 dark:text-emerald-100">
                    {lastRecord.promotedWords.join(', ')}
                  </p>
                </div>
              )}
              {lastRecord.demotedWords.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Ýalňyşyldy — Bilmeýänlere gaýtaryldy ({lastRecord.demotedWords.length})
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
              Soraglar boýunça jikme-jik netije we düşündirişler
            </h3>
            {reviews.map((item, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sorag {idx + 1}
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
                        <span>Dogry</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" />
                        <span>Ýalňyş</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded bg-slate-50 px-3 py-2 dark:bg-[#0B0F17]">
                    <span className="text-slate-500 dark:text-slate-400">Siziň jogabyňyz: </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {item.userAnswer}
                    </span>
                  </div>
                  <div className="rounded bg-slate-50 px-3 py-2 dark:bg-[#0B0F17]">
                    <span className="text-slate-500 dark:text-slate-400">Dogry jogap: </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {item.correctAnswer}
                    </span>
                  </div>
                </div>

                <p className="mt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong>Düşündiriş:</strong> {item.explanationTk}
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

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setActiveGame(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Oýunlara gaýt</span>
        </button>

        {activeGame !== 'matching_pairs' && totalCount > 0 && (
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Sorag {currentIdx + 1} / {totalCount}
          </span>
        )}
      </div>

      {/* 1. WORD BUILDER */}
      {activeGame === 'word_builder' && currentWord && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Söz Döretmek · {currentWord.level} · {currentWord.partOfSpeech}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
                {currentWord.turkmenTranslation}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Başlangyç harpy: <span className="font-mono font-semibold">{currentWord.word[0]}</span> · Uzynlygy: <span className="font-mono tabular-nums">{currentWord.word.length}</span> harp
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakEnglish(currentWord.word, { rate: 0.9 })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
            >
              <Volume2 className="h-4 w-4 text-sky-500" />
              <span>Diňle</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="min-h-[48px] flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-[#0B0F17]">
              {tileSlots.length === 0 ? (
                <span className="text-xs text-slate-400">
                  Aşakdaky harplara basyň ýa-da klawiaturadan ýazyň...
                </span>
              ) : (
                tileSlots.map((slot, i) => (
                  <button
                    key={`${slot.idx}-${i}`}
                    type="button"
                    disabled={Boolean(currentFeedback)}
                    onClick={() =>
                      setTileSlots((prev) => prev.filter((_, idx) => idx !== i))
                    }
                    className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-base font-semibold text-emerald-800 dark:text-emerald-200 cursor-pointer"
                  >
                    {slot.char}
                  </button>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {scrambledTiles.map((tile) => {
                const used = tileSlots.some((s) => s.idx === tile.idx);
                return (
                  <button
                    key={tile.idx}
                    type="button"
                    disabled={used || Boolean(currentFeedback)}
                    onClick={() => setTileSlots((prev) => [...prev, tile])}
                    className={`rounded-lg border px-3.5 py-2 font-mono text-base font-semibold transition-colors cursor-pointer ${
                      used
                        ? 'opacity-30 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                        : 'border-slate-300 bg-white text-slate-900 hover:border-emerald-500 dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100'
                    }`}
                  >
                    {tile.char}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={submitWordBuilder} className="flex flex-wrap gap-3">
            <input
              ref={textInputRef}
              type="text"
              disabled={Boolean(currentFeedback)}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ýa-da göni klawiaturadan iňlis sözüni ýazyň (Enter = Barla / Indiki)..."
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
            {!currentFeedback && (
              <button
                type="submit"
                disabled={!textInput.trim() && tileSlots.length === 0}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                Barla
              </button>
            )}
          </form>

          {currentFeedback && (
            <FeedbackBox
              feedback={currentFeedback}
              isLast={currentIdx + 1 >= totalCount}
              onNext={() => advanceOrFinish(reviews)}
            />
          )}
        </div>
      )}

      {/* 2. MULTIPLE CHOICE */}
      {activeGame === 'multiple_choice' && currentWord && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tiz Saýlama · {currentWord.level} · {currentWord.partOfSpeech}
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
              <span>Diňle</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mcOptions.map((opt) => {
              const isSelected = selectedChoice === opt;
              const isTrueOption = opt === currentWord.turkmenTranslation;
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
                  className={`rounded-lg border p-4 text-left text-sm font-medium transition-colors cursor-pointer ${style}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {currentFeedback && (
            <FeedbackBox
              feedback={currentFeedback}
              isLast={currentIdx + 1 >= totalCount}
              onNext={() => advanceOrFinish(reviews)}
            />
          )}
        </div>
      )}

      {/* 3. SENTENCE TRANSLATION & GRAMMAR FILL BLANK */}
      {(activeGame === 'sentence_translate' ||
        activeGame === 'grammar_blank') &&
        currentGrammar && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentGrammar.topic} ·{' '}
                {activeGame === 'grammar_blank'
                  ? 'Boşluga dogry sözi ýazyň'
                  : 'Türkmençeden iňlisçä terjime ediň'}
              </p>
              <h2 className="mt-2 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                {currentGrammar.promptTk}
              </h2>
              {currentGrammar.englishTemplate && (
                <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-sm sm:text-base text-slate-900 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-100">
                  {currentGrammar.englishTemplate}
                </p>
              )}
              {currentGrammar.hint && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>Kömek: {currentGrammar.hint}</span>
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
                    ? 'Boşluga gelmeli sözi ýazyň (Enter = Barla)...'
                    : 'Iňlis dilindäki terjimesini ýazyň (Enter = Barla)...'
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
                      <span>Barlanýar...</span>
                    </>
                  ) : (
                    <span>Jogaby barla</span>
                  )}
                </button>
              )}
            </form>

            {currentFeedback && (
              <FeedbackBox
                feedback={currentFeedback}
                isLast={currentIdx + 1 >= totalCount}
                onNext={() => advanceOrFinish(reviews)}
              />
            )}
          </div>
        )}

      {/* 4. DICTATION (LISTEN & TYPE) */}
      {activeGame === 'dictation' && currentWord && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Eşit we Ýaz · {currentWord.level} · Many kömegi: {currentWord.turkmenTranslation}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => speakEnglish(currentWord.word, { rate: 0.95 })}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
              >
                <Volume2 className="h-4 w-4" />
                <span>Sözi diňle (1.0×)</span>
              </button>
              <button
                type="button"
                onClick={() => speakEnglish(currentWord.word, { rate: 0.65 })}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                <span>Haýal diňle (0.65×)</span>
              </button>
            </div>
          </div>

          <form onSubmit={submitDictation} className="flex flex-wrap gap-3">
            <input
              ref={textInputRef}
              type="text"
              disabled={Boolean(currentFeedback)}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Eşiden iňlis sözüňizi ýazyň (Enter = Barla)..."
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
            {!currentFeedback && (
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
              >
                Barla
              </button>
            )}
          </form>

          {currentFeedback && (
            <FeedbackBox
              feedback={currentFeedback}
              isLast={currentIdx + 1 >= totalCount}
              onNext={() => advanceOrFinish(reviews)}
            />
          )}
        </div>
      )}

      {/* 5. MATCHING PAIRS */}
      {activeGame === 'matching_pairs' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              Jübüt Tapmak
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Çepden iňlis sözüni saýlaň, soňra sagdan onuň dogry türkmençe terjimesine basyň.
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
                    className={`w-full rounded-lg border px-4 py-3 text-left transition-colors cursor-pointer ${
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
                    className={`w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                      isMatched
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 opacity-60'
                        : 'border-slate-200 bg-slate-50 hover:border-emerald-500/60 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-200'
                    }`}
                  >
                    {w.turkmenTranslation}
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
  feedback: QuestionReviewItem;
  isLast: boolean;
  onNext: () => void;
}> = ({ feedback, isLast, onNext }) => {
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
              <span>Dogry!</span>
            </>
          ) : (
            <>
              <XCircle className="h-4 w-4" />
              <span>Ýalňyş — Dogry jogap: {feedback.correctAnswer}</span>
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
          {isLast ? 'Netijeleri gör (Enter)' : 'Indiki sorag → (Enter)'}
        </button>
      </div>
    </div>
  );
};
