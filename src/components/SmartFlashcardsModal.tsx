import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Layers, RotateCcw, Volume2, X, XCircle } from 'lucide-react';
import { GRAMMAR_CURRICULUM } from '../data/grammarCurriculum';
import { getWordMeaning } from '../i18n/offlineGlosses';
import { AppLanguage, VocabWord } from '../types';
import { computeNextSrsUpdate, isWordDueForReview } from '../utils/adaptiveEngine';
import { speakEnglish } from '../utils/speech';

interface SmartFlashcardsModalProps {
  lang: AppLanguage;
  meaningLang: AppLanguage;
  words: VocabWord[];
  onUpdateWord: (word: VocabWord) => void;
  onClose: () => void;
}

type DeckMode = 'srs_due' | 'context' | 'grammar_rules' | 'phrases';

export const SmartFlashcardsModal: React.FC<SmartFlashcardsModalProps> = ({
  lang,
  meaningLang,
  words,
  onUpdateWord,
  onClose,
}) => {
  const L = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const [deckMode, setDeckMode] = useState<DeckMode>('srs_due');
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [contextInput, setContextInput] = useState('');
  const [contextFeedback, setContextFeedback] = useState<'correct' | 'wrong' | null>(null);
  const cardStartRef = useRef<number>(Date.now());

  const dueWords = useMemo(() => {
    const due = words.filter((w) => isWordDueForReview(w));
    return due.length > 0 ? due : words.slice(0, 15);
  }, [words]);

  const phraseWords = useMemo(() => {
    const p = words.filter(
      (w) =>
        w.category === 'phrasal_verbs' ||
        w.category === 'idioms' ||
        w.category === 'collocations' ||
        w.word.includes(' ')
    );
    return p.length > 0 ? p : words.slice(0, 12);
  }, [words]);

  const grammarCards = useMemo(
    () =>
      GRAMMAR_CURRICULUM.slice(0, 12).map((u) => ({
        id: u.id,
        title: u.titleTk,
        level: u.level,
        rule: u.summaryTk,
        example: u.examples?.[0]?.en || '',
        translation: u.examples?.[0]?.tk || '',
      })),
    [lang]
  );

  const activeWordDeck = deckMode === 'phrases' ? phraseWords : dueWords;
  const totalCards =
    deckMode === 'grammar_rules' ? grammarCards.length : activeWordDeck.length;
  const safeIdx = totalCards > 0 ? cardIdx % totalCards : 0;
  const currentWord =
    deckMode !== 'grammar_rules' ? activeWordDeck[safeIdx] || null : null;
  const currentGrammar =
    deckMode === 'grammar_rules' ? grammarCards[safeIdx] || null : null;

  const resetCard = (nextIdx: number) => {
    setCardIdx(nextIdx);
    setFlipped(false);
    setContextInput('');
    setContextFeedback(null);
    cardStartRef.current = Date.now();
  };

  const handleGradeWord = (isCorrect: boolean, usedInContext = false) => {
    if (!currentWord) return;
    const responseMs = Math.max(400, Date.now() - cardStartRef.current);
    const updated = computeNextSrsUpdate(currentWord, {
      isCorrect,
      responseMs,
      usedInContext,
    });
    onUpdateWord(updated);
    resetCard((safeIdx + 1) % Math.max(1, activeWordDeck.length));
  };

  const handleCheckContextSentence = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWord || !contextInput.trim()) return;
    const targetLower = currentWord.word.toLowerCase().split('/')[0].trim();
    const stem = targetLower.length > 4 ? targetLower.slice(0, -1) : targetLower;
    const ok =
      contextInput.toLowerCase().includes(targetLower) ||
      (stem.length >= 4 && contextInput.toLowerCase().includes(stem)) ||
      contextInput.trim().split(/\s+/).length >= 3 &&
        contextInput.toLowerCase().includes(targetLower.split(' ')[0]);
    setContextFeedback(ok ? 'correct' : 'wrong');
    setFlipped(true);
  };

  return (
    <div className="rounded-xl border border-emerald-500/40 bg-white p-5 space-y-4 dark:bg-[#131924]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
            {L('Akylly Kartlar we SRS Gaýtalama', 'Умные карточки и SRS', 'Smart Flashcards & SRS')}
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {totalCards > 0 ? `${safeIdx + 1} / ${totalCards}` : '0 / 0'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs dark:bg-[#0B0F17]">
            {(
              [
                ['srs_due', L('SRS Nobaty', 'SRS Очередь', 'SRS Due')],
                ['context', L('Kontekstde ulan', 'В контексте', 'Use in Context')],
                ['phrases', L('Düzümler', 'Фразы', 'Phrases & Idioms')],
                ['grammar_rules', L('Grammatika', 'Грамматика', 'Grammar Rules')],
              ] as Array<[DeckMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setDeckMode(id);
                  resetCard(0);
                }}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  deckMode === id
                    ? 'bg-white text-emerald-700 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {deckMode === 'grammar_rules' && currentGrammar ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{currentGrammar.level}</span>
            <span>{currentGrammar.title}</span>
          </div>
          <p className="text-base font-medium text-slate-900 dark:text-slate-100">
            {currentGrammar.rule}
          </p>
          {flipped && currentGrammar.example && (
            <div className="border-t border-slate-200 pt-3 text-sm space-y-1 dark:border-slate-800">
              <p className="font-medium text-emerald-700 dark:text-emerald-400">
                {currentGrammar.example}
              </p>
              {currentGrammar.translation && (
                <p className="text-slate-600 dark:text-slate-400">{currentGrammar.translation}</p>
              )}
            </div>
          )}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
            >
              {flipped
                ? L('Mysaly gizle', 'Скрыть пример', 'Hide Example')
                : L('Mysaly görkez', 'Показать пример', 'Reveal Example')}
            </button>
            <button
              type="button"
              onClick={() => resetCard((safeIdx + 1) % Math.max(1, grammarCards.length))}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-500 dark:text-slate-950"
            >
              {L('Indiki düzgün', 'Следующее правило', 'Next Rule')}
            </button>
          </div>
        </div>
      ) : currentWord ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-4 dark:border-slate-800 dark:bg-[#0B0F17]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              <span>{currentWord.level}</span>
              <span className="mx-1.5">·</span>
              <span>{currentWord.partOfSpeech}</span>
              {currentWord.avgResponseMs ? (
                <>
                  <span className="mx-1.5">·</span>
                  <span className="font-mono tabular-nums">
                    {(currentWord.avgResponseMs / 1000).toFixed(1)}s
                  </span>
                </>
              ) : null}
              <span className="mx-1.5">·</span>
              <span>
                {L('Kontekst:', 'Контекст:', 'Context:')} {currentWord.contextUsedCount ?? 0}x
              </span>
            </div>
            <button
              type="button"
              onClick={() => speakEnglish(currentWord.word)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200"
            >
              <Volume2 className="h-3.5 w-3.5 text-sky-500" />
              <span>{L('Diňle', 'Слушать', 'Listen')}</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {currentWord.imageUrl && (
              <img
                src={currentWord.imageUrl}
                alt={currentWord.word}
                className="h-24 w-32 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            )}
            <div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
                {currentWord.word}
              </h3>
              <p className="font-mono text-xs text-sky-700 dark:text-sky-300 mt-0.5">
                {currentWord.transcription}
              </p>
            </div>
          </div>

          {deckMode === 'context' && (
            <form onSubmit={handleCheckContextSentence} className="space-y-2 pt-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {L(
                  `«${currentWord.word}» sözüni ulanyp iňlisçe 1 sözlem ýazyň:`,
                  `Напишите 1 предложение на английском со словом «${currentWord.word}»:`,
                  `Write 1 English sentence using "${currentWord.word}":`
                )}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={contextInput}
                  onChange={(e) => setContextInput(e.target.value)}
                  placeholder={`Example using "${currentWord.word}"...`}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 cursor-pointer"
                >
                  {L('Barla', 'Проверить', 'Check')}
                </button>
              </div>
              {contextFeedback && (
                <p
                  className={`text-xs font-medium ${
                    contextFeedback === 'correct'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {contextFeedback === 'correct'
                    ? L(
                        'Gowy! Sözlem içinde dogry ulanyldy — indiki SRS aralygy uzaldy.',
                        'Отлично! Слово использовано в контексте — интервал SRS увеличен.',
                        'Nice! Word used in context — SRS interval extended.'
                      )
                    : L(
                        `Sözlemde «${currentWord.word}» sözi we azyndan 3 söz bolmaly.`,
                        `В предложении должно быть слово «${currentWord.word}» и минимум 3 слова.`,
                        `Sentence should include "${currentWord.word}" (at least 3 words).`
                      )}
                </p>
              )}
            </form>
          )}

          {flipped ? (
            <div className="border-t border-slate-200 pt-3 space-y-2 dark:border-slate-800">
              <p className="text-base font-semibold text-emerald-700 dark:text-emerald-300">
                {getWordMeaning(currentWord, meaningLang)}
              </p>
              {currentWord.examples[0] && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  “{currentWord.examples[0].en}” — {currentWord.examples[0].tk}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleGradeWord(false, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 cursor-pointer dark:text-rose-300"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{L('Kynçylyk çekdim (Şu gün)', 'Сложно (Сегодня)', 'Missed (Today)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleGradeWord(true, deckMode === 'context' && contextFeedback === 'correct')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-500 dark:text-slate-950"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {L('Bildim (SRS öňe süýşür)', 'Знаю (Продвинуть SRS)', 'Got It (Advance SRS)')}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-500 dark:text-slate-950"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{L('Jogaby görkez', 'Показать перевод', 'Reveal Meaning')}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-500">{L('Söz tapylmady.', 'Слова не найдены.', 'No words available.')}</p>
      )}
    </div>
  );
};
