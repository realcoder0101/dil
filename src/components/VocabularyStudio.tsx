import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { CURATED_WORD_PACKS, packToVocabWords, WORD_CATEGORIES } from '../data/wordPacks';
import { getExampleTranslation, getWordMeaning } from '../i18n/offlineGlosses';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  VocabWord,
  WordCategory,
  WordExample,
  WordStatus,
} from '../types';
import { getWordSrsDisplay, isWordDueForReview } from '../utils/adaptiveEngine';
import { apiPostJson } from '../utils/aiFetch';
import { fetchWordImageDataUrlOnline } from '../utils/localizeSync';
import { speakEnglish } from '../utils/speech';
import {
  buildSyncBundle,
  downloadJsonFile,
  inferHeuristicCefrLevel,
} from '../utils/storage';
import {
  compressImageFileToDataUrl,
  getOfflineWordIllustrationSvgDataUrl,
} from '../utils/wordIllustrations';
import { SmartFlashcardsModal } from './SmartFlashcardsModal';

interface VocabularyStudioProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  enGlossMode?: AppLanguage;
  onChangeEnGlossMode?: (mode: AppLanguage) => void;
  isLocalizingWords?: boolean;
  onLocalizeMissingWords?: () => void;
  isFetchingImages?: boolean;
  onFetchMissingImages?: () => void;
  words: VocabWord[];
  isOnline: boolean;
  canUseAi?: boolean;
  onAddWord: (word: VocabWord) => void;
  onUpdateWord: (word: VocabWord) => void;
  onToggleStatus: (id: string, nextStatus: WordStatus) => void;
  onDeleteWord: (id: string) => void;
  onOpenSync: () => void;
}

export const VocabularyStudio: React.FC<VocabularyStudioProps> = ({
  lang,
  meaningLang,
  enGlossMode = 'tk',
  onChangeEnGlossMode,
  isLocalizingWords = false,
  onLocalizeMissingWords,
  isFetchingImages = false,
  onFetchMissingImages,
  words,
  isOnline,
  canUseAi,
  onAddWord,
  onUpdateWord,
  onToggleStatus,
  onDeleteWord,
  onOpenSync,
}) => {
  const t = getT(lang);
  const effectiveMeaningLang = meaningLang ?? lang;
  const aiReady = canUseAi ?? true;

  const [newWordInput, setNewWordInput] = useState('');
  const [contextInput, setContextInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual offline entry fallback
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTranslation, setManualTranslation] = useState('');
  const [manualRu, setManualRu] = useState('');
  const [manualEn, setManualEn] = useState('');
  const [manualTranscription, setManualTranscription] = useState('');
  const [manualLevel, setManualLevel] = useState<CEFRLevel>('B1');
  const [manualExampleEn, setManualExampleEn] = useState('');
  const [manualExampleTk, setManualExampleTk] = useState('');

  // List filter & selection
  const [filter, setFilter] = useState<'all' | 'unknown' | 'known'>('unknown');
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | WordCategory>('ALL');
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [showPackMenu, setShowPackMenu] = useState(false);
  const [packNotice, setPackNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => words[0]?.id ?? '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  // In-place word edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editWord, setEditWord] = useState('');
  const [editPartOfSpeech, setEditPartOfSpeech] = useState('');
  const [editLevel, setEditLevel] = useState<CEFRLevel>('B1');
  const [editTranslation, setEditTranslation] = useState('');
  const [editRussianTranslation, setEditRussianTranslation] = useState('');
  const [editEnglishDefinition, setEditEnglishDefinition] = useState('');
  const [editOtherMeanings, setEditOtherMeanings] = useState('');
  const [editTranscription, setEditTranscription] = useState('');
  const [editPhoneticGuide, setEditPhoneticGuide] = useState('');
  const [editPronunciationNote, setEditPronunciationNote] = useState('');
  const [editExamples, setEditExamples] = useState<WordExample[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return words.filter((w) => {
      if (filter !== 'all' && w.status !== filter) return false;
      if (levelFilter !== 'ALL' && w.level !== levelFilter) return false;
      if (categoryFilter !== 'ALL' && (w.category || 'general') !== categoryFilter) return false;
      if (!q) return true;
      return (
        w.word.toLowerCase().includes(q) ||
        w.turkmenTranslation.toLowerCase().includes(q) ||
        (w.russianTranslation || '').toLowerCase().includes(q) ||
        (w.englishDefinition || '').toLowerCase().includes(q) ||
        getWordMeaning(w, effectiveMeaningLang).toLowerCase().includes(q)
      );
    });
  }, [words, filter, levelFilter, categoryFilter, searchQuery, effectiveMeaningLang]);

  const activeWord = useMemo(() => {
    return (
      filteredWords.find((w) => w.id === selectedId) ||
      words.find((w) => w.id === selectedId) ||
      filteredWords[0] ||
      words[0] ||
      null
    );
  }, [filteredWords, words, selectedId]);

  const unknownCount = words.filter((w) => w.status === 'unknown').length;
  const knownCount = words.filter((w) => w.status === 'known').length;
  const dueSrsCount = useMemo(
    () => words.filter((w) => isWordDueForReview(w)).length,
    [words]
  );
  const missingMultilangCount = useMemo(
    () => words.filter((w) => !w.russianTranslation?.trim() || !w.englishDefinition?.trim()).length,
    [words]
  );
  const missingImagesCount = useMemo(
    () => words.filter((w) => !w.imageUrl).length,
    [words]
  );

  const handleAnalyzeAndAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWordInput.trim();
    if (!trimmed) return;
    setErrorMsg(null);

    if (showManualForm) {
      if (!manualTranslation.trim() && !manualRu.trim() && !manualEn.trim()) {
        setErrorMsg(t.vocab.errEmptyManual);
        return;
      }
      const now = Date.now();
      const primaryTk =
        manualTranslation.trim() || manualRu.trim() || manualEn.trim();
      const created: VocabWord = {
        id: `w-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
        word: trimmed,
        partOfSpeech: 'word',
        level: manualLevel,
        turkmenTranslation: primaryTk,
        russianTranslation: manualRu.trim() || undefined,
        englishDefinition: manualEn.trim() || undefined,
        otherMeanings: [],
        transcription: manualTranscription.trim() || `/${trimmed.toLowerCase()}/`,
        phoneticGuide: trimmed,
        examples: manualExampleEn.trim()
          ? [
              {
                en: manualExampleEn.trim(),
                tk: manualExampleTk.trim() || primaryTk,
                ru: manualRu.trim() || undefined,
              },
            ]
          : [],
        status: 'unknown',
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
        source: 'imported',
      };
      onAddWord(created);
      setSelectedId(created.id);
      setNewWordInput('');
      setManualTranslation('');
      setManualRu('');
      setManualEn('');
      setManualTranscription('');
      setManualExampleEn('');
      setManualExampleTk('');
      setShowManualForm(false);
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await apiPostJson('/api/word/analyze', {
        word: trimmed,
        contextSentence: contextInput.trim() || undefined,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze word.');
      }

      const now = Date.now();
      const detectedLevel: CEFRLevel = CEFR_LEVELS.includes(data.level)
        ? data.level
        : inferHeuristicCefrLevel(data.word || trimmed);

      const created: VocabWord = {
        id: `w-${String(data.word || trimmed).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
        word: data.word || trimmed,
        partOfSpeech: data.partOfSpeech || 'word',
        level: detectedLevel,
        turkmenTranslation: data.turkmenTranslation || '',
        russianTranslation: data.russianTranslation || undefined,
        englishDefinition: data.englishDefinition || undefined,
        otherMeanings: Array.isArray(data.otherMeanings) ? data.otherMeanings : [],
        transcription: data.transcription || '',
        phoneticGuide: data.phoneticGuide || '',
        pronunciationNote: data.pronunciationNote || '',
        examples: Array.isArray(data.examples) ? data.examples : [],
        status: 'unknown',
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
        source: isOnline ? 'online' : 'imported',
      };

      onAddWord(created);
      setSelectedId(created.id);
      setFilter('unknown');
      setNewWordInput('');
      setContextInput('');

      // Auto-fetch real word photo or SVG illustration in background
      void fetchWordImageDataUrlOnline(created, effectiveMeaningLang).then((imgRes) => {
        if (imgRes.imageUrl) {
          onUpdateWord({ ...created, imageUrl: imgRes.imageUrl, updatedAt: Date.now() });
        }
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t.vocab.errOfflineAdd
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePlay = (text: string, rate = 0.95) => {
    setSpeakingText(text);
    speakEnglish(text, {
      rate,
      onEnd: () => setSpeakingText(null),
      onError: () => setSpeakingText(null),
    });
  };

  const handleCopyWordJson = async (word: VocabWord) => {
    const bundle = buildSyncBundle({ type: 'word', words: [word] });
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedId(word.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      downloadJsonFile(bundle, `dilci-${word.word.toLowerCase()}.json`);
    }
  };

  const startEditing = (wordObj: VocabWord) => {
    setEditWord(wordObj.word);
    setEditPartOfSpeech(wordObj.partOfSpeech);
    setEditLevel(wordObj.level);
    setEditTranslation(wordObj.turkmenTranslation);
    setEditRussianTranslation(wordObj.russianTranslation ?? '');
    setEditEnglishDefinition(wordObj.englishDefinition ?? '');
    setEditOtherMeanings(wordObj.otherMeanings.join(', '));
    setEditTranscription(wordObj.transcription);
    setEditPhoneticGuide(wordObj.phoneticGuide);
    setEditPronunciationNote(wordObj.pronunciationNote ?? '');
    setEditExamples(wordObj.examples.map((e) => ({ ...e })));
    setEditError(null);
    setIsEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWord) return;
    if (!editWord.trim() || !editTranslation.trim()) {
      setEditError(t.vocab.errEmptyEdit);
      return;
    }

    const cleanedOther = editOtherMeanings
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const cleanedExamples = editExamples
      .map((ex) => ({
        en: ex.en.trim(),
        tk: ex.tk.trim(),
        ru: ex.ru?.trim() || undefined,
      }))
      .filter((ex) => ex.en.length > 0);

    onUpdateWord({
      ...activeWord,
      word: editWord.trim(),
      partOfSpeech: editPartOfSpeech.trim() || 'word',
      level: editLevel,
      turkmenTranslation: editTranslation.trim(),
      russianTranslation: editRussianTranslation.trim() || undefined,
      englishDefinition: editEnglishDefinition.trim() || undefined,
      otherMeanings: cleanedOther,
      transcription: editTranscription.trim(),
      phoneticGuide: editPhoneticGuide.trim(),
      pronunciationNote: editPronunciationNote.trim() || undefined,
      examples: cleanedExamples,
      updatedAt: Date.now(),
    });
    setIsEditing(false);
    setEditError(null);
  };

  const handleUploadWordImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeWord) return;
    setImageFeedback(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      onUpdateWord({ ...activeWord, imageUrl: dataUrl, updatedAt: Date.now() });
    } catch {
      setImageFeedback('Surat ýüklenende näsazlyk boldy.');
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateWordIllustration = async () => {
    if (!activeWord) return;
    setImageFeedback(null);
    if (!isOnline) {
      const fallbackSvg = getOfflineWordIllustrationSvgDataUrl(
        activeWord.word,
        activeWord.partOfSpeech,
        activeWord.level
      );
      onUpdateWord({ ...activeWord, imageUrl: fallbackSvg, updatedAt: Date.now() });
      setImageFeedback(t.vocab.imageFallbackOfflineNote);
      return;
    }
    setIsGeneratingImage(true);
    try {
      const result = await fetchWordImageDataUrlOnline(activeWord, effectiveMeaningLang, false);
      if (result.imageUrl) {
        onUpdateWord({ ...activeWord, imageUrl: result.imageUrl, updatedAt: Date.now() });
        setImageFeedback(null);
      } else {
        throw new Error(result.error || 'Surat tapylmady.');
      }
    } catch (err) {
      const fallbackSvg = getOfflineWordIllustrationSvgDataUrl(
        activeWord.word,
        activeWord.partOfSpeech,
        activeWord.level
      );
      onUpdateWord({ ...activeWord, imageUrl: fallbackSvg, updatedAt: Date.now() });
      setImageFeedback(err instanceof Error ? err.message : t.vocab.imageFallbackOfflineNote);
    } finally {
      setIsGeneratingImage(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Add Word Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {t.vocab.title}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {t.vocab.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setShowFlashcards((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-500 dark:text-slate-950"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>
                {lang === 'ru'
                  ? `Умные карточки SRS (${dueSrsCount})`
                  : lang === 'en'
                  ? `Smart Flashcards SRS (${dueSrsCount})`
                  : `Akylly SRS Kartlar (${dueSrsCount})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowPackMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-200"
            >
              <Plus className="h-3.5 w-3.5 text-sky-500" />
              <span>
                {lang === 'ru'
                  ? 'Тематические наборы'
                  : lang === 'en'
                  ? 'Word Packs'
                  : 'Söz toparlary'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              {showManualForm ? t.vocab.switchOnline : t.vocab.switchManual}
            </button>
            <button
              type="button"
              onClick={onOpenSync}
              className="font-medium text-emerald-600 hover:text-emerald-700 underline underline-offset-4 dark:text-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
            >
              {t.vocab.openSync}
            </button>
          </div>
        </div>

        {showPackMenu && (
          <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'ru'
                  ? 'Готовые офлайн-коллекции (Academic, Business, Phrasal Verbs, Idioms...)'
                  : lang === 'en'
                  ? 'Curated Offline Word Collections (add straight to your deck)'
                  : 'Taýýar offline söz toparlary (Academic, Business, Phrasal Verbs, Idioms...)'}
              </p>
              <button
                type="button"
                onClick={() => setShowPackMenu(false)}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {CURATED_WORD_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => {
                    const existingSet = new Set(words.map((w) => w.word.toLowerCase()));
                    const candidates = packToVocabWords(pack).filter(
                      (cw) => !existingSet.has(cw.word.toLowerCase())
                    );
                    for (const cw of candidates) onAddWord(cw);
                    setCategoryFilter(pack.category);
                    setFilter('all');
                    setPackNotice(
                      lang === 'ru'
                        ? `Добавлено слов: ${candidates.length} (${pack.titleRu})`
                        : lang === 'en'
                        ? `Added ${candidates.length} words from ${pack.titleEn}`
                        : `Goşulan söz sany: ${candidates.length} (${pack.titleTk})`
                    );
                  }}
                  className="rounded-lg border border-slate-200 bg-white p-3 text-left hover:border-emerald-500/50 transition-colors cursor-pointer dark:border-slate-800 dark:bg-[#131924]"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'ru' ? pack.titleRu : lang === 'en' ? pack.titleEn : pack.titleTk}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {lang === 'ru'
                      ? pack.descriptionRu
                      : lang === 'en'
                      ? pack.descriptionEn
                      : pack.descriptionTk}
                  </p>
                </button>
              ))}
            </div>
            {packNotice && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {packNotice}
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleAnalyzeAndAdd} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="word-input" className="sr-only">
                {t.vocab.englishWordLabel}
              </label>
              <input
                id="word-input"
                type="text"
                value={newWordInput}
                onChange={(e) => setNewWordInput(e.target.value)}
                placeholder={t.vocab.wordPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {!showManualForm && (
              <div className="md:col-span-5">
                <label htmlFor="context-input" className="sr-only">
                  {t.vocab.contextPlaceholder}
                </label>
                <input
                  id="context-input"
                  type="text"
                  value={contextInput}
                  onChange={(e) => setContextInput(e.target.value)}
                  placeholder={t.vocab.contextPlaceholder}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            )}

            <div className={showManualForm ? 'md:col-span-7 flex justify-end' : 'md:col-span-2'}>
              <button
                type="submit"
                disabled={isAnalyzing || !newWordInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t.vocab.analyzing}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>{showManualForm ? t.vocab.saveWord : t.vocab.addAndTranslate}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {showManualForm && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={manualTranslation}
                onChange={(e) => setManualTranslation(e.target.value)}
                placeholder={t.vocab.manualTranslationPlaceholder}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <input
                type="text"
                value={manualRu}
                onChange={(e) => setManualRu(e.target.value)}
                placeholder={t.vocab.manualRuPlaceholder}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <input
                type="text"
                value={manualEn}
                onChange={(e) => setManualEn(e.target.value)}
                placeholder={t.vocab.manualEnPlaceholder}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <input
                type="text"
                value={manualTranscription}
                onChange={(e) => setManualTranscription(e.target.value)}
                placeholder={t.vocab.manualTranscriptionPlaceholder}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <select
                value={manualLevel}
                onChange={(e) => setManualLevel(e.target.value as CEFRLevel)}
                aria-label={t.vocab.cefrLevelLabel}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              >
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {t.vocab.levelPrefix}: {lvl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={manualExampleEn}
                onChange={(e) => setManualExampleEn(e.target.value)}
                placeholder={t.vocab.manualExampleEnPlaceholder}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
              <input
                type="text"
                value={manualExampleTk}
                onChange={(e) => setManualExampleTk(e.target.value)}
                placeholder={t.vocab.manualExampleTkPlaceholder}
                className="md:col-span-3 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-sm text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}
        </form>
      </div>

      {showFlashcards && (
        <SmartFlashcardsModal
          lang={lang}
          meaningLang={effectiveMeaningLang}
          words={words}
          onUpdateWord={onUpdateWord}
          onClose={() => setShowFlashcards(false)}
        />
      )}

      {/* Main Split Workspace: Left Word List + Right Rich Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-[#131924]">
          <div className="border-b border-slate-200 p-4 space-y-3 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.vocab.searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
              />
            </div>

            {/* EN-mode meaning switcher, missing translation sync & missing images batch fetch */}
            {(lang === 'en' ||
              isLocalizingWords ||
              isFetchingImages ||
              ((aiReady && missingMultilangCount > 0) ||
                (isOnline && missingImagesCount > 0))) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                {lang === 'en' && onChangeEnGlossMode && (
                  <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-[#0B0F17]">
                    <span className="px-1.5 text-slate-500 dark:text-slate-400">
                      {t.topbar.meaningLangLabel}:
                    </span>
                    {(['tk', 'ru', 'en'] as AppLanguage[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onChangeEnGlossMode(opt)}
                        className={`rounded px-2 py-0.5 font-bold uppercase cursor-pointer ${
                          enGlossMode === opt
                            ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {aiReady && (isLocalizingWords || missingMultilangCount > 0) && (
                    <button
                      type="button"
                      disabled={isLocalizingWords}
                      onClick={onLocalizeMissingWords}
                      className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 font-medium text-sky-700 hover:bg-sky-500/20 disabled:opacity-70 dark:text-sky-300 cursor-pointer"
                    >
                      {isLocalizingWords && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>
                        {isLocalizingWords
                          ? t.vocab.syncingTranslations
                          : `${t.vocab.translateMissingBtn} (${missingMultilangCount})`}
                      </span>
                    </button>
                  )}

                  {isOnline && onFetchMissingImages && (isFetchingImages || missingImagesCount > 0) && (
                    <button
                      type="button"
                      disabled={isFetchingImages}
                      onClick={onFetchMissingImages}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-70 dark:text-emerald-300 cursor-pointer"
                    >
                      {isFetchingImages ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ImageIcon className="h-3 w-3" />
                      )}
                      <span>
                        {isFetchingImages
                          ? t.vocab.fetchingImagesBtn
                          : `${t.vocab.fetchMissingImagesBtn} (${missingImagesCount})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Segmented Filter Control */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0B0F17]">
              <button
                type="button"
                onClick={() => setFilter('unknown')}
                className={`flex-1 rounded-md px-2 sm:px-3 py-1.5 min-h-[36px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'unknown'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-amber-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.vocab.unknownTab} ({unknownCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('known')}
                className={`flex-1 rounded-md px-2 sm:px-3 py-1.5 min-h-[36px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'known'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.vocab.knownTab} ({knownCount})
              </button>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`flex-1 rounded-md px-2 sm:px-3 py-1.5 min-h-[36px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#1A2232] dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.vocab.allTab} ({words.length})
              </button>
            </div>

            {/* CEFR Level Filter Strip */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setLevelFilter('ALL')}
                className={`rounded-md px-2.5 py-1.5 sm:px-2 sm:py-1 shrink-0 cursor-pointer transition-colors ${
                  levelFilter === 'ALL'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232]'
                }`}
              >
                {t.vocab.allLevels}
              </button>
              {CEFR_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-md px-2.5 py-1.5 sm:px-2 sm:py-1 shrink-0 cursor-pointer transition-colors ${
                    levelFilter === lvl
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            {/* Category / Word Collection Filter */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`rounded-md px-2 py-1 shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === 'ALL'
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232]'
                }`}
              >
                {t.vocab.allTab}
              </button>
              {WORD_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-md px-2 py-1 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                    categoryFilter === cat.id
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232]'
                  }`}
                >
                  {lang === 'ru' ? cat.labelRu : lang === 'en' ? cat.labelEn : cat.labelTk}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[320px] lg:max-h-[540px] divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800/80">
            {filteredWords.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {t.vocab.emptyListTitle}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.vocab.emptyListSub}
                </p>
              </div>
            ) : (
              filteredWords.map((item) => {
                const selected = activeWord?.id === item.id;
                const displayMeaning = getWordMeaning(item, effectiveMeaningLang);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setIsEditing(false);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      selected
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1A2232]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {item.word}
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.transcription}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 line-clamp-1">
                        {displayMeaning}
                      </p>
                    </div>
                    <span className="text-xs font-mono whitespace-nowrap shrink-0 pt-0.5 text-slate-500 dark:text-slate-400">
                      {item.level}
                      <span className="mx-1.5">·</span>
                      <span
                        className={`font-sans font-medium ${
                          item.status === 'known'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {item.status === 'known' ? t.vocab.knownBadge : t.vocab.unknownBadge}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Card */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
          {activeWord && isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                  {t.vocab.editHeading}: {activeWord.word}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                  <span>{t.vocab.cancel}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.englishWordLabel}
                  </label>
                  <input
                    type="text"
                    value={editWord}
                    onChange={(e) => setEditWord(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.partOfSpeechLabel}
                  </label>
                  <input
                    type="text"
                    value={editPartOfSpeech}
                    onChange={(e) => setEditPartOfSpeech(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.cefrLevelLabel}
                  </label>
                  <select
                    value={editLevel}
                    onChange={(e) => setEditLevel(e.target.value as CEFRLevel)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  >
                    {CEFR_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.vocab.primaryTranslationLabel}
                </label>
                <input
                  type="text"
                  value={editTranslation}
                  onChange={(e) => setEditTranslation(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.russianTranslationLabel}
                  </label>
                  <input
                    type="text"
                    value={editRussianTranslation}
                    onChange={(e) => setEditRussianTranslation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.englishDefinitionLabel}
                  </label>
                  <input
                    type="text"
                    value={editEnglishDefinition}
                    onChange={(e) => setEditEnglishDefinition(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.vocab.otherMeaningsInputLabel}
                </label>
                <input
                  type="text"
                  value={editOtherMeanings}
                  onChange={(e) => setEditOtherMeanings(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.ipaLabel}
                  </label>
                  <input
                    type="text"
                    value={editTranscription}
                    onChange={(e) => setEditTranscription(e.target.value)}
                    placeholder="/rɪˈzɪliənt/"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.vocab.phoneticLabel}
                  </label>
                  <input
                    type="text"
                    value={editPhoneticGuide}
                    onChange={(e) => setEditPhoneticGuide(e.target.value)}
                    placeholder="ri-ZIL-yent"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.vocab.noteLabel}
                </label>
                <input
                  type="text"
                  value={editPronunciationNote}
                  onChange={(e) => setEditPronunciationNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                />
              </div>

              <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {t.vocab.examplesSectionLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditExamples((prev) => [...prev, { en: '', tk: '', ru: '' }])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.vocab.addExampleBtn}</span>
                  </button>
                </div>

                {editExamples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {t.vocab.examplePrefix} {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditExamples((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-xs text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
                      >
                        {t.vocab.remove}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ex.en}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditExamples((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, en: val } : item
                          )
                        );
                      }}
                      placeholder={t.vocab.manualExampleEnPlaceholder}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={ex.tk}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditExamples((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, tk: val } : item
                          )
                        );
                      }}
                      placeholder="TK"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={ex.ru ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditExamples((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, ru: val } : item
                          )
                        );
                      }}
                      placeholder="RU"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                    />
                  </div>
                ))}
              </div>

              {editError && (
                <p className="text-sm text-rose-600 dark:text-rose-400">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                >
                  {t.vocab.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                >
                  {t.vocab.saveChanges}
                </button>
              </div>
            </form>
          ) : activeWord ? (
            <div className="space-y-6">
              {/* Header row */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    <span className="font-mono font-semibold text-sky-700 dark:text-sky-300">
                      {t.vocab.levelPrefix} {activeWord.level}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeWord.partOfSpeech}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        activeWord.status === 'known'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-amber-600 dark:text-amber-400 font-semibold'
                      }
                    >
                      {activeWord.status === 'known'
                        ? t.vocab.knownWordLabel
                        : t.vocab.unknownWordLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono">
                      {t.vocab.correctWrongLabel}: {activeWord.correctCount} / {activeWord.wrongCount}
                    </span>
                    <span aria-hidden="true">·</span>
                    {(() => {
                      const srs = getWordSrsDisplay(activeWord, lang);
                      return (
                        <span
                          className={
                            srs.tone === 'amber'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : srs.tone === 'emerald'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : 'text-sky-600 dark:text-sky-400 font-medium'
                          }
                        >
                          {srs.statusLabel} ({srs.dueLabel})
                          {activeWord.avgResponseMs
                            ? ` · ${(activeWord.avgResponseMs / 1000).toFixed(1)}s`
                            : ''}
                        </span>
                      );
                    })()}
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {activeWord.word}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="font-mono text-sky-700 dark:text-sky-300">
                      {activeWord.transcription}
                    </span>
                    {activeWord.phoneticGuide && (
                      <span className="text-slate-600 dark:text-slate-300">
                        {t.vocab.pronunciationLabel}:{' '}
                        <strong className="font-semibold text-slate-900 dark:text-slate-100">
                          {activeWord.phoneticGuide}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Audio Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlay(activeWord.word, 0.95)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      speakingText === activeWord.word
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]'
                    }`}
                  >
                    <Volume2 className="h-4 w-4 text-sky-500" />
                    <span>{t.vocab.listen}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlay(activeWord.word, 0.65)}
                    className="inline-flex items-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
                  >
                    {t.vocab.slowListen}
                  </button>
                </div>
              </div>

              {/* Word Visual Card (Offline SVG + Uploaded Photo + AI Illustration) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/70">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-full sm:w-52 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700">
                    <img
                      src={
                        activeWord.imageUrl ||
                        getOfflineWordIllustrationSvgDataUrl(
                          activeWord.word,
                          activeWord.partOfSpeech,
                          activeWord.level
                        )
                      }
                      alt={activeWord.word}
                      className="h-32 w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
                      <span>{t.vocab.visualHeading}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {t.vocab.visualHint}
                    </p>
                    <input
                      ref={imageUploadRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadWordImage}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => imageUploadRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{t.vocab.uploadImageBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isGeneratingImage}
                        onClick={handleGenerateWordIllustration}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-500/20 disabled:opacity-60 dark:text-sky-300 cursor-pointer"
                      >
                        {isGeneratingImage ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>{t.vocab.generateImageBtn}</span>
                      </button>
                      {activeWord.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateWord({ ...activeWord, imageUrl: undefined, updatedAt: Date.now() })
                          }
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{t.vocab.resetImageBtn}</span>
                        </button>
                      )}
                    </div>
                    {imageFeedback && (
                      <p className="text-xs text-rose-500">{imageFeedback}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Localized Meaning */}
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                  {t.vocab.translationHeading}
                </h3>
                <p className="mt-1.5 text-xl font-semibold text-emerald-700 dark:text-emerald-300 leading-snug">
                  {getWordMeaning(activeWord, effectiveMeaningLang)}
                </p>
                {effectiveMeaningLang !== 'tk' && activeWord.turkmenTranslation && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    TK: {activeWord.turkmenTranslation}
                  </p>
                )}
                {effectiveMeaningLang !== 'ru' && activeWord.russianTranslation && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    RU: {activeWord.russianTranslation}
                  </p>
                )}
                {activeWord.otherMeanings.length > 0 && (
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    {t.vocab.otherMeaningsLabel}: {activeWord.otherMeanings.join(' · ')}
                  </p>
                )}
                {activeWord.pronunciationNote && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    {t.vocab.pronunciationNoteLabel}: {activeWord.pronunciationNote}
                  </p>
                )}
              </div>

              {/* Example Sentences */}
              <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                  {t.vocab.examplesHeading}
                </h3>
                {activeWord.examples.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t.vocab.noExamples}
                  </p>
                ) : (
                  <div className="space-y-4">
                    {activeWord.examples.map((ex, idx) => {
                      const subEx = getExampleTranslation(ex, lang, enGlossMode);
                      return (
                        <div
                          key={idx}
                          className="flex items-start justify-between gap-3 rounded-lg border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                        >
                          <div className="space-y-1">
                            <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                              {ex.en}
                            </p>
                            {subEx && (
                              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                                {subEx}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePlay(ex.en, 0.92)}
                            aria-label={t.vocab.listen}
                            className="shrink-0 rounded-md p-2 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onToggleStatus(
                        activeWord.id,
                        activeWord.status === 'unknown' ? 'known' : 'unknown'
                      )
                    }
                    className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeWord.status === 'unknown'
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400'
                        : 'border border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {activeWord.status === 'unknown'
                        ? t.vocab.markKnown
                        : t.vocab.markUnknown}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditing(activeWord)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] whitespace-nowrap"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{t.vocab.edit}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyWordJson(activeWord)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] whitespace-nowrap"
                  >
                    {copiedId === activeWord.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedId === activeWord.id ? t.vocab.jsonCopied : t.vocab.jsonCopy}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonFile(
                        buildSyncBundle({ type: 'word', words: [activeWord] }),
                        `dilci-${activeWord.word.toLowerCase()}.json`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.vocab.jsonDownload}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteWord(activeWord.id)}
                  aria-label={t.vocab.delete}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.vocab.delete}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t.vocab.selectPrompt}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
