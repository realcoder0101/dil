import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookPlus,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileUp,
  Loader2,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  getGlossaryMeaning,
  getSentenceTranslation,
  getTextFullTranslation,
} from '../i18n/offlineGlosses';
import { getT } from '../i18n/translations';
import {
  AnalyzedText,
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  SentencePair,
  VocabWord,
  WordGlossaryEntry,
} from '../types';
import { extractPdfPages, getPdfPageCount } from '../utils/pdfExtractor';
import {
  speakEnglish,
  speakSentencesSequentially,
  stopSpeaking,
} from '../utils/speech';
import { localizeSingleTextOnline } from '../utils/localizeSync';
import {
  buildSyncBundle,
  downloadJsonFile,
  extractUniqueWordTokens,
  glossaryEntriesToVocabWords,
  inferHeuristicCefrLevel,
  normalizePdfText,
  resolveGlossaryEntry,
  splitSentencesFallback,
} from '../utils/storage';
import { MistakeRecord, ReadingSpeedRecord, TopicStatRecord } from '../types';
import { apiPostJson } from '../utils/aiFetch';

interface TextReaderStudioProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  enGlossMode?: AppLanguage;
  onChangeEnGlossMode?: (mode: AppLanguage) => void;
  texts: AnalyzedText[];
  words: VocabWord[];
  isOnline: boolean;
  canUseAi?: boolean;
  onAddText: (text: AnalyzedText) => void;
  onUpdateText: (text: AnalyzedText) => void;
  onDeleteText: (id: string) => void;
  onAddWordFromReader: (word: VocabWord) => void;
  onAddWordsBatch: (newWords: VocabWord[]) => number;
  onRecordTopicResult?: (
    topicKey: string,
    topicName: string,
    category: TopicStatRecord['category'],
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
  onRecordReadingSpeed?: (record: ReadingSpeedRecord) => void;
}

interface TokenPart {
  raw: string;
  isWord: boolean;
  cleanKey: string;
}

function tokenizeSentence(sentence: string): TokenPart[] {
  const parts = sentence.split(/([A-Za-z]+(?:['’-][A-Za-z]+)*)/g);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const isWord = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(part);
      return {
        raw: part,
        isWord,
        cleanKey: part.toLowerCase().replace(/’/g, "'"),
      };
    });
}

export const TextReaderStudio: React.FC<TextReaderStudioProps> = ({
  lang,
  meaningLang,
  enGlossMode = 'tk',
  onChangeEnGlossMode,
  texts,
  words,
  isOnline,
  canUseAi,
  onAddText,
  onUpdateText,
  onDeleteText,
  onAddWordFromReader,
  onAddWordsBatch,
  onRecordTopicResult,
  onRecordMistakes,
  onRecordReadingSpeed,
}) => {
  const t = getT(lang);
  const aiReady = canUseAi ?? true;
  const effectiveMeaningLang = meaningLang ?? lang;
  const effectiveSentenceLang: AppLanguage =
    lang === 'en' ? (enGlossMode || 'tk') : lang;
  const loc = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const [selectedTextId, setSelectedTextId] = useState<string>(
    () => texts[0]?.id ?? ''
  );
  const [levelFilter, setLevelFilter] = useState<'ALL' | CEFRLevel>('ALL');
  const [showNewComposer, setShowNewComposer] = useState<boolean>(
    () => texts.length === 0
  );
  const [titleInput, setTitleInput] = useState('');
  const [levelInput, setLevelInput] = useState<'AUTO' | CEFRLevel>('AUTO');
  const [rawInput, setRawInput] = useState('');
  const [autoAddVocab, setAutoAddVocab] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFillingGlossary, setIsFillingGlossary] = useState(false);
  const [isAddingBatch, setIsAddingBatch] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizChecked, setQuizChecked] = useState(false);

  // Search filter inside reader sentences
  const [readerSearch, setReaderSearch] = useState('');

  // PDF book upload state
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [pdfStartPage, setPdfStartPage] = useState(1);
  const [pdfEndPage, setPdfEndPage] = useState(2);
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [scannedPageImages, setScannedPageImages] = useState<
    Array<{ mimeType: string; data: string }>
  >([]);

  // Reading state
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number | null>(null);
  const [isReadingAll, setIsReadingAll] = useState(false);
  const readingFlagRef = useRef(false);
  const [speechRate, setSpeechRate] = useState<number>(0.95);
  const [showPerSentenceTk, setShowPerSentenceTk] = useState<boolean>(true);
  const [noTranslationMode, setNoTranslationMode] = useState<boolean>(false);
  const [readingTimerStart, setReadingTimerStart] = useState<number | null>(null);
  const [lastMeasuredWpm, setLastMeasuredWpm] = useState<number | null>(null);
  const [paragraphAnalyses, setParagraphAnalyses] = useState<
    Array<{ index: number; mainIdea: string; keyTerms: string[] }>
  >([]);
  const [isAnalyzingParagraphs, setIsAnalyzingParagraphs] = useState<boolean>(false);

  // Viewport-positioned hover tooltip (never clipped inside scroll container)
  const [hoveredWord, setHoveredWord] = useState<{
    key: string;
    display: string;
    entry: WordGlossaryEntry | null;
    sentenceIdx: number;
    left: number;
    top: number;
    bottom: number;
  } | null>(null);

  const [inspectedWord, setInspectedWord] = useState<{
    key: string;
    display: string;
    contextSentence: string;
    entry: WordGlossaryEntry | null;
  } | null>(null);
  const [isEnrichingWord, setIsEnrichingWord] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const autoFilledTextIdsRef = useRef<Set<string>>(new Set());
  const localizedTextIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      readingFlagRef.current = false;
      stopSpeaking();
    };
  }, []);

  const filteredTexts = useMemo(() => {
    if (levelFilter === 'ALL') return texts;
    return texts.filter((tItem) => (tItem.level || 'B1') === levelFilter);
  }, [texts, levelFilter]);

  const activeText = useMemo(() => {
    return (
      filteredTexts.find((tItem) => tItem.id === selectedTextId) ||
      filteredTexts[0] ||
      texts.find((tItem) => tItem.id === selectedTextId) ||
      texts[0] ||
      null
    );
  }, [filteredTexts, texts, selectedTextId]);

  const filteredSentences = useMemo(() => {
    if (!activeText) return [];
    const q = readerSearch.trim().toLowerCase();
    return activeText.sentences
      .map((sentence, origIdx) => ({ sentence, origIdx }))
      .filter(({ sentence, origIdx }) => {
        if (!q) return true;
        const localized = getSentenceTranslation(
          activeText,
          origIdx,
          effectiveSentenceLang
        ).toLowerCase();
        return (
          sentence.en.toLowerCase().includes(q) ||
          sentence.tk.toLowerCase().includes(q) ||
          localized.includes(q)
        );
      });
  }, [activeText, readerSearch, effectiveSentenceLang]);

  const wordLookupIndex = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of words) {
      map.set(w.word.toLowerCase().trim(), w);
    }
    return map;
  }, [words]);

  const lookupWord = (
    cleanKey: string,
    textGlossary?: Record<string, WordGlossaryEntry>
  ): WordGlossaryEntry | null => {
    return resolveGlossaryEntry(cleanKey, textGlossary, wordLookupIndex);
  };

  const missingGlossaryTokens = useMemo(() => {
    if (!activeText) return [];
    const combined = `${activeText.sentences.map((s) => s.en).join(' ')} ${activeText.rawText || ''}`;
    const tokens = extractUniqueWordTokens(combined);
    return tokens.filter(
      (tok) => !resolveGlossaryEntry(tok, activeText.glossary, wordLookupIndex)?.tk
    );
  }, [activeText, wordLookupIndex]);

  const handlePdfSelect = async (file: File) => {
    setErrorMsg(null);
    setBatchNotice(null);
    setPdfFile(file);
    setScannedPageImages([]);
    try {
      setIsExtractingPdf(true);
      const count = await getPdfPageCount(file);
      setPdfTotalPages(count);
      const initialEnd = Math.min(count, 2);
      setPdfStartPage(1);
      setPdfEndPage(initialEnd);
      if (!titleInput.trim()) {
        setTitleInput(file.name.replace(/\.pdf$/i, ''));
      }
      const res = await extractPdfPages(file, 1, initialEnd, true);
      if (res.extractedText && !res.isScannedLikely) {
        setRawInput(res.extractedText);
      } else if (res.isScannedLikely) {
        setScannedPageImages(res.pageImages);
        setRawInput(
          res.extractedText ||
            '[Scanned PDF detected — OCR will run on analyze]'
        );
      }
    } catch {
      setErrorMsg('PDF error');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleExtractPageRange = async () => {
    if (!pdfFile) return;
    setErrorMsg(null);
    setIsExtractingPdf(true);
    setScannedPageImages([]);
    try {
      const clampedEnd = Math.min(
        pdfTotalPages,
        Math.max(pdfStartPage, pdfEndPage),
        pdfStartPage + 3
      );
      setPdfEndPage(clampedEnd);
      const res = await extractPdfPages(pdfFile, pdfStartPage, clampedEnd, true);
      if (res.extractedText && !res.isScannedLikely) {
        setRawInput(res.extractedText);
      } else if (res.isScannedLikely) {
        setScannedPageImages(res.pageImages);
        setRawInput(res.extractedText || '[Scanned PDF ready]');
      }
    } catch {
      setErrorMsg('PDF extract error');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const mapServerGlossary = (entries: unknown): Record<string, WordGlossaryEntry> => {
    const glossaryMap: Record<string, WordGlossaryEntry> = {};
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (entry && typeof entry === 'object' && 'word' in entry && entry.word) {
          const e = entry as Record<string, unknown>;
          const key = String(e.word).toLowerCase().replace(/’/g, "'").trim();
          const lvl = CEFR_LEVELS.includes(e.level as CEFRLevel)
            ? (e.level as CEFRLevel)
            : inferHeuristicCefrLevel(key);
          glossaryMap[key] = {
            word: key,
            lemma: String(e.lemma || key),
            partOfSpeech: String(e.partOfSpeech || 'word'),
            level: lvl,
            tk: String(e.tk || ''),
            ru: e.ru ? String(e.ru) : undefined,
            en: e.en ? String(e.en) : undefined,
            transcription: String(e.transcription || ''),
            phoneticGuide: String(e.phoneticGuide || ''),
            exampleEn: String(e.exampleEn || ''),
            exampleTk: String(e.exampleTk || ''),
          };
        }
      }
    }
    return glossaryMap;
  };

  const fillMissingTokensForText = async (
    targetText: AnalyzedText,
    tokensToFill: string[]
  ): Promise<AnalyzedText> => {
    if (!aiReady || tokensToFill.length === 0) return targetText;
    setIsFillingGlossary(true);
    try {
      const res = await apiPostJson('/api/glossary/batch', {
        tokens: tokensToFill,
        context: targetText.rawText.slice(0, 1200),
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(String(data?.error || 'Error'));
      }
      const addedGlossary = mapServerGlossary(data.entries);
      if (Object.keys(addedGlossary).length === 0) return targetText;

      const updatedText: AnalyzedText = {
        ...targetText,
        glossary: {
          ...(targetText.glossary || {}),
          ...addedGlossary,
        },
      };
      onUpdateText(updatedText);
      return updatedText;
    } catch (err) {
      console.warn('Glossary batch fill failed:', err);
      return targetText;
    } finally {
      setIsFillingGlossary(false);
    }
  };

  useEffect(() => {
    if (!activeText || !aiReady || missingGlossaryTokens.length === 0) return;
    if (autoFilledTextIdsRef.current.has(activeText.id)) return;
    autoFilledTextIdsRef.current.add(activeText.id);
    void fillMissingTokensForText(activeText, missingGlossaryTokens);
  }, [activeText?.id, aiReady, missingGlossaryTokens.length]);

  // Complete missing/truncated sentences and localize TK/RU/EN when online
  useEffect(() => {
    if (!activeText || !aiReady) return;
    if (localizedTextIdsRef.current.has(activeText.id)) return;

    const rawSentences =
      activeText.source !== 'starter' && activeText.rawText
        ? splitSentencesFallback(activeText.rawText)
        : [];
    const hasTruncatedSentences =
      rawSentences.length > activeText.sentences.length + 2;

    const glossaryVals = Object.values(activeText.glossary || {});
    const needsSentences =
      hasTruncatedSentences ||
      !activeText.fullTranslation?.trim() ||
      !activeText.fullTranslationRu?.trim() ||
      !activeText.fullTranslationEn?.trim() ||
      activeText.sentences.some((s) => !s.tk?.trim() || !s.ru?.trim());
    const needsGlossaryLoc = glossaryVals.some(
      (g) => !g.tk?.trim() || !g.ru?.trim() || !g.en?.trim()
    );

    if (!needsSentences && !needsGlossaryLoc) return;

    localizedTextIdsRef.current.add(activeText.id);
    let targetText = activeText;
    if (hasTruncatedSentences) {
      const existingByEn = new Map<string, SentencePair>();
      for (const s of activeText.sentences) {
        const k = s.en.trim().toLowerCase();
        if (k && (s.tk?.trim() || s.ru?.trim())) {
          existingByEn.set(k, s);
        }
      }
      targetText = {
        ...activeText,
        sentences: rawSentences.map(
          (en) => existingByEn.get(en.trim().toLowerCase()) || { en, tk: '' }
        ),
      };
    }

    void (async () => {
      try {
        const updated = await localizeSingleTextOnline(targetText);
        onUpdateText(updated);
      } catch {
        // silent fallback
      }
    })();
  }, [activeText?.id, aiReady, lang, effectiveMeaningLang]);

  const handleAnalyzeText = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizePdfText(rawInput);
    const hasScannedOcr = scannedPageImages.length > 0 && isOnline;
    if (!cleaned && !hasScannedOcr) {
      if (scannedPageImages.length > 0 && !isOnline) {
        setErrorMsg(t.reader.offlineBadge);
      }
      return;
    }
    setErrorMsg(null);
    setBatchNotice(null);

    if (scannedPageImages.length > 0 && !isOnline && cleaned.startsWith('[Scanned')) {
      setErrorMsg(t.reader.offlineBadge);
      return;
    }

    setIsAnalyzing(true);
    try {
      let data: Record<string, unknown>;
      if (hasScannedOcr) {
        const res = await apiPostJson('/api/pdf/ocr-analyze', {
          images: scannedPageImages,
          title: titleInput.trim() || undefined,
          uiLang: lang,
        });
        data = await res.json();
        if (!res.ok) throw new Error(String(data.error || 'PDF OCR error'));
      } else {
        const res = await apiPostJson('/api/text/analyze', {
          text: cleaned,
          title: titleInput.trim() || undefined,
          uiLang: lang,
        });
        data = await res.json();
        if (!res.ok) throw new Error(String(data.error || 'Text analysis error'));
      }

      const finalRaw = String(data.rawText || cleaned);
      const glossaryMap = mapServerGlossary(data.glossaryEntries);
      const resolvedLevel: CEFRLevel =
        levelInput !== 'AUTO'
          ? levelInput
          : CEFR_LEVELS.includes(data.level as CEFRLevel)
          ? (data.level as CEFRLevel)
          : 'B1';

      const created: AnalyzedText = {
        id: `t-${Date.now()}`,
        title: String(data.title || titleInput.trim() || 'Analyzed Text'),
        level: resolvedLevel,
        rawText: finalRaw,
        fullTranslation: String(data.fullTranslation || ''),
        fullTranslationRu: data.fullTranslationRu
          ? String(data.fullTranslationRu)
          : undefined,
        fullTranslationEn: data.fullTranslationEn
          ? String(data.fullTranslationEn)
          : undefined,
        sentences: Array.isArray(data.sentences)
          ? (data.sentences as SentencePair[])
          : splitSentencesFallback(finalRaw).map((en) => ({ en, tk: '' })),
        glossary: glossaryMap,
        comprehensionQuestions: Array.isArray(data.comprehensionQuestions)
          ? (data.comprehensionQuestions as AnalyzedText['comprehensionQuestions'])
          : undefined,
        createdAt: Date.now(),
        source: 'online',
      };

      onAddText(created);
      if (autoAddVocab) {
        const { created: newVocabs } = glossaryEntriesToVocabWords(created, words);
        if (newVocabs.length > 0) {
          const addedCount = onAddWordsBatch(newVocabs);
          setBatchNotice(`+${addedCount}`);
        }
      }

      setSelectedTextId(created.id);
      setShowNewComposer(false);
      setRawInput('');
      setTitleInput('');
      setPdfFile(null);
      setScannedPageImages([]);
      setInspectedWord(null);
      setReaderSearch('');
      setQuizAnswers({});
      setQuizChecked(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddAllWordsFromActiveText = async () => {
    if (!activeText || isAddingBatch) return;
    setIsAddingBatch(true);
    setBatchNotice(null);
    try {
      let workingText = activeText;
      if (aiReady && missingGlossaryTokens.length > 0) {
        workingText = await fillMissingTokensForText(activeText, missingGlossaryTokens);
      }

      const { created: newVocabs, untranslatedTokens } = glossaryEntriesToVocabWords(
        workingText,
        words
      );

      if (newVocabs.length === 0 && untranslatedTokens.length === 0) {
        setBatchNotice('0 (OK)');
        return;
      }

      const addedCount = newVocabs.length > 0 ? onAddWordsBatch(newVocabs) : 0;
      setBatchNotice(
        untranslatedTokens.length > 0
          ? `+${addedCount} (missing: ${untranslatedTokens.length})`
          : `+${addedCount}`
      );
    } finally {
      setIsAddingBatch(false);
    }
  };

  const handleReadAll = () => {
    if (!activeText) return;
    if (isReadingAll) {
      readingFlagRef.current = false;
      stopSpeaking();
      setIsReadingAll(false);
      setActiveSentenceIdx(null);
      return;
    }

    readingFlagRef.current = true;
    setIsReadingAll(true);
    speakSentencesSequentially(
      activeText.sentences.map((s) => s.en),
      {
        rate: speechRate,
        shouldContinue: () => readingFlagRef.current,
        onSentenceStart: (idx) => setActiveSentenceIdx(idx),
        onComplete: () => {
          readingFlagRef.current = false;
          setIsReadingAll(false);
          setActiveSentenceIdx(null);
        },
      }
    );
  };

  const handleReadSingleSentence = (idx: number, en: string) => {
    readingFlagRef.current = false;
    setIsReadingAll(false);
    setActiveSentenceIdx(idx);
    speakEnglish(en, {
      rate: speechRate,
      onEnd: () => setActiveSentenceIdx(null),
      onError: () => setActiveSentenceIdx(null),
    });
  };

  const handleSelectWordInText = (
    cleanKey: string,
    display: string,
    contextSentence: string
  ) => {
    const entry = lookupWord(cleanKey, activeText?.glossary);
    setInspectedWord({
      key: cleanKey,
      display,
      contextSentence,
      entry,
    });
  };

  const handleAddInspectedToUnknown = async () => {
    if (!inspectedWord) return;
    const targetWord = inspectedWord.entry?.lemma || inspectedWord.display;
    const now = Date.now();

    if (inspectedWord.entry && (inspectedWord.entry.tk || inspectedWord.entry.ru)) {
      const vocab: VocabWord = {
        id: `w-${targetWord.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
        word: targetWord,
        partOfSpeech: inspectedWord.entry.partOfSpeech || 'word',
        level: inspectedWord.entry.level || inferHeuristicCefrLevel(targetWord),
        turkmenTranslation: inspectedWord.entry.tk || inspectedWord.entry.ru || targetWord,
        russianTranslation: inspectedWord.entry.ru,
        englishDefinition: inspectedWord.entry.en,
        otherMeanings: [],
        transcription: inspectedWord.entry.transcription || '',
        phoneticGuide: inspectedWord.entry.phoneticGuide || '',
        examples: (() => {
          const matchedSent = activeText?.sentences.find(
            (s) => s.en === inspectedWord.contextSentence
          );
          return inspectedWord.entry.exampleEn
            ? [
                {
                  en: inspectedWord.entry.exampleEn,
                  tk: inspectedWord.entry.exampleTk || '',
                  ru: matchedSent?.ru,
                },
              ]
            : [
                {
                  en: inspectedWord.contextSentence,
                  tk: matchedSent?.tk || '',
                  ru: matchedSent?.ru,
                },
              ];
        })(),
        status: 'unknown',
        correctCount: 0,
        wrongCount: 0,
        createdAt: now,
        updatedAt: now,
        source: activeText?.source || 'online',
      };
      onAddWordFromReader(vocab);
      return;
    }

    if (aiReady) {
      setIsEnrichingWord(true);
      try {
        const res = await apiPostJson('/api/word/analyze', {
          word: targetWord,
          contextSentence: inspectedWord.contextSentence,
          uiLang: lang,
        });
        const data = await res.json();
        if (res.ok) {
          const lvl: CEFRLevel = CEFR_LEVELS.includes(data.level)
            ? data.level
            : inferHeuristicCefrLevel(data.word || targetWord);
          const vocab: VocabWord = {
            id: `w-${String(data.word || targetWord).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
            word: data.word || targetWord,
            partOfSpeech: data.partOfSpeech || 'word',
            level: lvl,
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
            source: 'online',
          };
          onAddWordFromReader(vocab);
          setInspectedWord({
            ...inspectedWord,
            entry: {
              word: vocab.word.toLowerCase(),
              lemma: vocab.word,
              partOfSpeech: vocab.partOfSpeech,
              level: vocab.level,
              tk: vocab.turkmenTranslation,
              ru: vocab.russianTranslation,
              en: vocab.englishDefinition,
              transcription: vocab.transcription,
              phoneticGuide: vocab.phoneticGuide,
              exampleEn: vocab.examples[0]?.en,
              exampleTk: vocab.examples[0]?.tk,
            },
          });
        }
      } finally {
        setIsEnrichingWord(false);
      }
    }
  };

  const existingWordStatus = useMemo(() => {
    if (!inspectedWord) return null;
    const candidate = (inspectedWord.entry?.lemma || inspectedWord.key).toLowerCase();
    return words.find(
      (w) =>
        w.word.toLowerCase() === candidate ||
        w.word.toLowerCase() === inspectedWord.key.toLowerCase()
    );
  }, [inspectedWord, words]);

  const handleCopyTextJson = async () => {
    if (!activeText) return;
    const bundle = buildSyncBundle({ type: 'text', texts: [activeText] });
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      downloadJsonFile(bundle, `dilci-tekst-${activeText.id}.json`);
    }
  };

  // Compute clamped fixed position for hover tooltip so it never clips inside overflow-y-auto
  const hoveredTooltipStyle = useMemo(() => {
    if (!hoveredWord || typeof window === 'undefined') return undefined;
    const flipBelow = hoveredWord.top < 110;
    const clampedLeft = Math.max(110, Math.min(window.innerWidth - 110, hoveredWord.left));
    return {
      left: `${clampedLeft}px`,
      top: flipBelow ? `${hoveredWord.bottom + 8}px` : `${hoveredWord.top - 8}px`,
      transform: flipBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
    };
  }, [hoveredWord]);

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {t.reader.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.reader.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lang === 'en' && onChangeEnGlossMode && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/5 px-2 py-1 text-xs">
              <span className="text-sky-700 dark:text-sky-300 font-medium">
                {t.topbar.meaningLangLabel}:
              </span>
              {(['tk', 'ru', 'en'] as AppLanguage[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChangeEnGlossMode(opt)}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase cursor-pointer ${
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

          <button
            type="button"
            onClick={() => setShowNewComposer((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{showNewComposer ? t.reader.backToReader : t.reader.addNewBtn}</span>
          </button>
        </div>
      </div>

      {batchNotice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          {batchNotice}
        </div>
      )}

      {/* Paste or Upload PDF Composer */}
      {showNewComposer && (
        <form
          onSubmit={handleAnalyzeText}
          className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-[#131924]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t.reader.composerTitle}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {aiReady ? t.reader.onlineBadge : t.reader.offlineBadge}
            </span>
          </div>

          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-[#0B0F17]/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {pdfFile ? pdfFile.name : t.reader.pdfUploadLabel}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pdfTotalPages > 0
                      ? `${pdfTotalPages} ${t.reader.pdfPagesInfo}`
                      : t.reader.pdfDefaultInfo}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                disabled={isExtractingPdf}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                {isExtractingPdf
                  ? t.reader.pdfReading
                  : pdfFile
                  ? t.reader.pdfChooseOther
                  : t.reader.pdfChoose}
              </button>
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handlePdfSelect(f);
                  e.target.value = '';
                }}
              />
            </div>

            {pdfFile && pdfTotalPages > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span>{t.reader.pageFrom}</span>
                  <input
                    type="number"
                    min={1}
                    max={pdfTotalPages}
                    value={pdfStartPage}
                    onChange={(e) => setPdfStartPage(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#131924]"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span>{t.reader.pageTo}</span>
                  <input
                    type="number"
                    min={pdfStartPage}
                    max={pdfTotalPages}
                    value={pdfEndPage}
                    onChange={(e) =>
                      setPdfEndPage(
                        Math.max(pdfStartPage, Number(e.target.value) || pdfStartPage)
                      )
                    }
                    className="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#131924]"
                  />
                </label>
                <button
                  type="button"
                  disabled={isExtractingPdf}
                  onClick={() => void handleExtractPageRange()}
                  className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
                >
                  {isExtractingPdf ? t.reader.extracting : t.reader.extractPages}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder={t.reader.titlePlaceholder}
              className="sm:col-span-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            />
            <select
              value={levelInput}
              onChange={(e) => setLevelInput(e.target.value as 'AUTO' | CEFRLevel)}
              aria-label={t.vocab.cefrLevelLabel}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
            >
              <option value="AUTO">{t.reader.autoLevelLabel}</option>
              {CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={7}
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              if (scannedPageImages.length > 0) setScannedPageImages([]);
            }}
            placeholder={t.reader.textPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none leading-relaxed dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
          />

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoAddVocab}
              onChange={(e) => setAutoAddVocab(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>{t.reader.autoAddLabel}</span>
          </label>

          {errorMsg && (
            <p className="text-sm text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3">
            {texts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNewComposer(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
              >
                {t.reader.cancel}
              </button>
            )}
            <button
              type="submit"
              disabled={isAnalyzing || (!rawInput.trim() && scannedPageImages.length === 0)}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t.reader.analyzingText}</span>
                </>
              ) : (
                <span>
                  {aiReady ? t.reader.analyzeSubmit : t.reader.offlineSubmit}
                </span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* CEFR Level Filter & Saved Texts Switcher */}
      {texts.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setLevelFilter('ALL')}
              className={`rounded-md px-2.5 py-1.5 shrink-0 cursor-pointer transition-colors ${
                levelFilter === 'ALL'
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-[#131924] dark:border-slate-800 dark:text-slate-400'
              }`}
            >
              {t.vocab.allLevels} ({texts.length})
            </button>
            {CEFR_LEVELS.map((lvl) => {
              const count = texts.filter((item) => (item.level || 'B1') === lvl).length;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`rounded-md px-2.5 py-1.5 shrink-0 cursor-pointer transition-colors ${
                    levelFilter === lvl
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-[#131924] dark:border-slate-800 dark:text-slate-400'
                  }`}
                >
                  {lvl} {count > 0 ? `(${count})` : ''}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {filteredTexts.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-slate-400 py-1.5">
                {t.reader.noTextsForLevel}
              </span>
            ) : (
              filteredTexts.map((textItem) => {
                const active = activeText?.id === textItem.id;
                return (
                  <button
                    key={textItem.id}
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      readingFlagRef.current = false;
                      setIsReadingAll(false);
                      setActiveSentenceIdx(null);
                      setSelectedTextId(textItem.id);
                      setInspectedWord(null);
                      setBatchNotice(null);
                      setReaderSearch('');
                      setQuizAnswers({});
                      setQuizChecked(false);
                      setReadingTimerStart(null);
                      setLastMeasuredWpm(null);
                      setParagraphAnalyses([]);
                    }}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-400">
                      {textItem.level || 'B1'}
                    </span>
                    <span>{textItem.title}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Active Interactive Reader + Word Inspector */}
      {activeText && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Reader Column */}
          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-[#131924]">
              {/* Reader Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-4 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300">
                      {activeText.level || 'B1'}
                    </span>
                    <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {activeText.title}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {activeText.sentences.length} {t.reader.sentencesCount}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReadAll}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isReadingAll
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400'
                    }`}
                  >
                    {isReadingAll ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>{t.reader.stopAll}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>{t.reader.readAll}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSpeechRate((r) => (r === 0.95 ? 0.72 : 0.95))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    {speechRate === 0.95 ? t.reader.speedNormal : t.reader.speedSlow}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPerSentenceTk((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    {showPerSentenceTk ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    <span>{t.reader.sentenceTranslationToggle}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNoTranslationMode((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      noTranslationMode
                        ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]'
                    }`}
                  >
                    <span>
                      {noTranslationMode
                        ? loc('Terjimesiz: AÇYK', 'Без перевода: ВКЛ', 'No-Translation: ON')
                        : loc('Terjimesiz tertip', 'Режим без перевода', 'No-Translation Mode')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!readingTimerStart) {
                        setReadingTimerStart(Date.now());
                        setLastMeasuredWpm(null);
                      } else {
                        const secs = Math.max(3, Math.round((Date.now() - readingTimerStart) / 1000));
                        const wc = Math.max(10, (activeText.rawText || activeText.sentences.map((s) => s.en).join(' ')).trim().split(/\s+/).length);
                        const wpm = Math.round((wc / secs) * 60);
                        setLastMeasuredWpm(wpm);
                        setReadingTimerStart(null);
                        onRecordReadingSpeed?.({
                          id: `rspd-${Date.now()}`,
                          textId: activeText.id,
                          textTitle: activeText.title,
                          level: activeText.level || 'B1',
                          wordCount: wc,
                          durationSec: secs,
                          wpm,
                          timestamp: Date.now(),
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-mono font-semibold cursor-pointer ${
                      readingTimerStart
                        ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]'
                    }`}
                  >
                    <span>
                      {readingTimerStart
                        ? loc('Okap boldum (WPM)', 'Завершить (WPM)', 'Finish Read (WPM)')
                        : lastMeasuredWpm
                        ? `${lastMeasuredWpm} WPM`
                        : loc('Tizlik ölçäp oka', 'Замер скорости (WPM)', 'Track WPM')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isAnalyzingParagraphs}
                    onClick={async () => {
                      setIsAnalyzingParagraphs(true);
                      try {
                        if (aiReady) {
                          const res = await apiPostJson('/api/reader/paragraphs', {
                            title: activeText.title,
                            text: activeText.rawText || activeText.sentences.map((s) => s.en).join(' '),
                            uiLang: lang,
                          });
                          const data = await res.json();
                          if (res.ok && Array.isArray(data?.paragraphs) && data.paragraphs.length > 0) {
                            setParagraphAnalyses(data.paragraphs);
                            return;
                          }
                        }
                        // Offline deterministic fallback per chunk of 3-4 sentences
                        const chunks: Array<{ index: number; mainIdea: string; keyTerms: string[] }> = [];
                        const sents = activeText.sentences;
                        for (let i = 0; i < sents.length; i += 3) {
                          const slice = sents.slice(i, i + 3);
                          const lead = slice[0]?.en || '';
                          const tokens = Array.from(
                            new Set(
                              slice
                                .map((x) => x.en)
                                .join(' ')
                                .toLowerCase()
                                .match(/\b[a-z]{5,}\b/g) || []
                            )
                          ).slice(0, 4);
                          chunks.push({
                            index: Math.floor(i / 3) + 1,
                            mainIdea: lead,
                            keyTerms: tokens,
                          });
                        }
                        setParagraphAnalyses(chunks);
                      } finally {
                        setIsAnalyzingParagraphs(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232] cursor-pointer"
                  >
                    {isAnalyzingParagraphs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{loc('Abzas seljermesi', 'Анализ абзацев', 'Paragraph Analysis')}</span>
                  </button>

                  {aiReady && (missingGlossaryTokens.length > 0 || isFillingGlossary) && (
                    <button
                      type="button"
                      disabled={isFillingGlossary}
                      onClick={() =>
                        void fillMissingTokensForText(activeText, missingGlossaryTokens)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 disabled:opacity-60 dark:text-sky-300 cursor-pointer"
                    >
                      {isFillingGlossary ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>{t.reader.fillingMissing}</span>
                        </>
                      ) : (
                        <span>
                          {t.reader.fillMissing} ({missingGlossaryTokens.length})
                        </span>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isAddingBatch || isFillingGlossary}
                    onClick={() => void handleAddAllWordsFromActiveText()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-60 dark:text-emerald-300 cursor-pointer"
                  >
                    {isAddingBatch ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{t.reader.addingBatch}</span>
                      </>
                    ) : (
                      <>
                        <BookPlus className="h-3.5 w-3.5" />
                        <span>{t.reader.addAllNewWords}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Search Input inside Reader */}
              <div className="mb-4 flex items-center gap-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={readerSearch}
                    onChange={(e) => setReaderSearch(e.target.value)}
                    placeholder={t.reader.searchPlaceholder}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                  />
                  {readerSearch && (
                    <button
                      type="button"
                      onClick={() => setReaderSearch('')}
                      aria-label={t.reader.clearSearch}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {readerSearch.trim() && (
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {filteredSentences.length} / {activeText.sentences.length}{' '}
                    {t.reader.sentencesShowing}
                  </span>
                )}
              </div>

              {/* Bounded Scrollable Sentences Container (matches VocabularyStudio ergonomics) */}
              <div
                onScroll={() => hoveredWord && setHoveredWord(null)}
                className="max-h-[380px] lg:max-h-[540px] overflow-y-auto pr-1 space-y-4"
              >
                {filteredSentences.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 p-8 text-center dark:border-slate-800">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {t.reader.searchNoResults}
                    </p>
                    <button
                      type="button"
                      onClick={() => setReaderSearch('')}
                      className="mt-2 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400 cursor-pointer"
                    >
                      {t.reader.clearSearch}
                    </button>
                  </div>
                ) : (
                  filteredSentences.map(({ sentence, origIdx }) => {
                    const isActiveSentence = activeSentenceIdx === origIdx;
                    const tokens = tokenizeSentence(sentence.en);
                    const localizedSentTranslation = getSentenceTranslation(
                      activeText,
                      origIdx,
                      effectiveSentenceLang
                    );

                    return (
                      <div
                        key={origIdx}
                        className={`rounded-lg border p-4 transition-colors ${
                          isActiveSentence
                            ? 'border-sky-500/70 bg-sky-500/10'
                            : 'border-slate-200/80 bg-slate-50/50 dark:border-slate-800/90 dark:bg-[#0B0F17]/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-base sm:text-[17px] leading-[1.75] text-slate-900 dark:text-slate-100">
                            {tokens.map((tok, tIdx) => {
                              if (!tok.isWord) {
                                return <span key={tIdx}>{tok.raw}</span>;
                              }
                              const entry = lookupWord(
                                tok.cleanKey,
                                activeText.glossary
                              );
                              const isSavedUnknown = words.some(
                                (w) =>
                                  w.status === 'unknown' &&
                                  (w.word.toLowerCase() === tok.cleanKey ||
                                    w.word.toLowerCase() ===
                                      entry?.lemma?.toLowerCase())
                              );
                              const isSelected =
                                inspectedWord?.key === tok.cleanKey;

                              return (
                                <button
                                  key={tIdx}
                                  type="button"
                                  onMouseEnter={(e) => {
                                    const rect =
                                      e.currentTarget.getBoundingClientRect();
                                    setHoveredWord({
                                      key: tok.cleanKey,
                                      display: tok.raw,
                                      entry,
                                      sentenceIdx: origIdx,
                                      left: rect.left + rect.width / 2,
                                      top: rect.top,
                                      bottom: rect.bottom,
                                    });
                                  }}
                                  onMouseLeave={() => setHoveredWord(null)}
                                  onClick={() =>
                                    handleSelectWordInText(
                                      tok.cleanKey,
                                      tok.raw,
                                      sentence.en
                                    )
                                  }
                                  className={`inline rounded px-0.5 transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-emerald-500/25 text-emerald-700 dark:text-emerald-200 underline decoration-emerald-500'
                                      : isSavedUnknown
                                      ? 'underline decoration-amber-500/80 decoration-dotted underline-offset-4 hover:bg-amber-500/15'
                                      : 'hover:bg-sky-500/15 hover:text-sky-700 dark:hover:text-sky-300'
                                  }`}
                                >
                                  {tok.raw}
                                </button>
                              );
                            })}
                          </p>

                          <button
                            type="button"
                            onClick={() =>
                              handleReadSingleSentence(origIdx, sentence.en)
                            }
                            aria-label={`${origIdx + 1}`}
                            className={`shrink-0 rounded-lg p-2 transition-colors cursor-pointer ${
                              isActiveSentence
                                ? 'bg-sky-500 text-white'
                                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                            }`}
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>

                        {showPerSentenceTk &&
                          (!noTranslationMode || quizChecked) &&
                          effectiveSentenceLang !== 'en' &&
                          localizedSentTranslation && (
                            <p className="mt-2 border-t border-slate-200/80 pt-2 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400 leading-relaxed">
                              {localizedSentTranslation}
                            </p>
                          )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Mobile Immediate Tapped-Word Quick Inspector (< lg) */}
              {inspectedWord && (
                <div className="mt-4 lg:hidden rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3.5 space-y-2.5 dark:bg-emerald-500/10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                          {inspectedWord.entry?.lemma || inspectedWord.display}
                        </span>
                        {inspectedWord.entry?.transcription && (
                          <span className="font-mono text-xs text-sky-700 dark:text-sky-300">
                            {inspectedWord.entry.transcription}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        {inspectedWord.entry
                          ? getGlossaryMeaning(inspectedWord.entry, effectiveMeaningLang)
                          : aiReady
                          ? t.reader.notFoundOnline
                          : t.reader.notFoundOffline}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          speakEnglish(
                            inspectedWord.entry?.lemma || inspectedWord.display,
                            { rate: 0.9 }
                          )
                        }
                        aria-label={t.games.listenBtn}
                        className="rounded-lg border border-slate-300 bg-white p-2 text-sky-600 dark:border-slate-700 dark:bg-[#131924] dark:text-sky-400 cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedWord(null)}
                        aria-label={t.reader.cancel}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {existingWordStatus ? (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      {t.reader.alreadyPrefix}{' '}
                      <strong>
                        {existingWordStatus.status === 'known'
                          ? t.reader.alreadyInKnown
                          : t.reader.alreadyInUnknown}
                      </strong>{' '}
                      {t.reader.alreadySuffix}
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={isEnrichingWord || (!inspectedWord.entry && !aiReady)}
                      onClick={() => void handleAddInspectedToUnknown()}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                    >
                      {isEnrichingWord ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isEnrichingWord ? t.reader.enriching : t.reader.addToUnknownBtn}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Paragraph Main-Idea Analysis */}
              {paragraphAnalyses.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4 space-y-2.5 dark:border-slate-800">
                  <h3 className="text-xs font-semibold tracking-wide uppercase text-slate-500 dark:text-slate-400">
                    {loc('Abzaslaryň esasy pikiri', 'Главные мысли абзацев', 'Paragraph Main-Idea Breakdown')}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {paragraphAnalyses.map((p) => (
                      <div
                        key={p.index}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-1.5 dark:border-slate-800 dark:bg-[#0B0F17]/70"
                      >
                        <p className="font-mono font-bold text-sky-700 dark:text-sky-300">
                          §{p.index}
                        </p>
                        <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                          {p.mainIdea}
                        </p>
                        {p.keyTerms.length > 0 && (
                          <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                            {p.keyTerms.join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Translation Below (hidden while No-Translation Mode is active before quiz check) */}
              {(!noTranslationMode || quizChecked) && (
                <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                    {t.reader.fullTranslationHeading}
                  </h3>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
                    {getTextFullTranslation(activeText, effectiveMeaningLang)}
                  </p>
                </div>
              )}

              {/* Reading Comprehension Check */}
              {activeText.comprehensionQuestions &&
                activeText.comprehensionQuestions.length > 0 && (
                  <div className="mt-6 border-t border-slate-200 pt-5 space-y-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold tracking-wide uppercase text-slate-500 dark:text-slate-400">
                        {t.reader.comprehensionHeading}
                      </h3>
                      {quizChecked && (
                        <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          {
                            activeText.comprehensionQuestions.filter(
                              (q) => quizAnswers[q.id] === q.correctIndex
                            ).length
                          }{' '}
                          / {activeText.comprehensionQuestions.length}
                        </span>
                      )}
                    </div>

                    <div className="space-y-4">
                      {activeText.comprehensionQuestions.map((q, qIdx) => {
                        const picked = quizAnswers[q.id];
                        const explanation =
                          effectiveMeaningLang === 'ru'
                            ? q.explanationRu || q.explanationTk
                            : effectiveMeaningLang === 'en'
                            ? q.explanationEn || q.explanationTk
                            : q.explanationTk;
                        return (
                          <div
                            key={q.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                          >
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {qIdx + 1}. {q.question}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, optIdx) => {
                                const isPicked = picked === optIdx;
                                const isRight = q.correctIndex === optIdx;
                                let btnStyle =
                                  'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300';
                                if (quizChecked) {
                                  if (isRight) {
                                    btnStyle =
                                      'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                                  } else if (isPicked && !isRight) {
                                    btnStyle =
                                      'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                                  }
                                } else if (isPicked) {
                                  btnStyle =
                                    'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold';
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    disabled={quizChecked}
                                    onClick={() =>
                                      setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                    }
                                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${btnStyle}`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {quizChecked && explanation && (
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      {!quizChecked ? (
                        <button
                          type="button"
                          onClick={() => {
                            setQuizChecked(true);
                            const qs = activeText.comprehensionQuestions || [];
                            if (qs.length > 0) {
                              const correctCount = qs.filter(
                                (q) => quizAnswers[q.id] === q.correctIndex
                              ).length;
                              if (onRecordTopicResult) {
                                onRecordTopicResult(
                                  `reading-${activeText.level || 'B1'}`,
                                  `Reading (${activeText.level || 'B1'})`,
                                  'vocab',
                                  correctCount,
                                  qs.length
                                );
                              }
                              if (onRecordMistakes) {
                                const now = Date.now();
                                const wrongItems: MistakeRecord[] = qs
                                  .filter((q) => quizAnswers[q.id] !== q.correctIndex)
                                  .map((q, idx) => ({
                                    id: `m-read-${now}-${idx}-${q.id}`,
                                    skill: 'reading',
                                    topic: `${activeText.title} (${activeText.level || 'B1'})`,
                                    itemPrompt: q.question,
                                    userAnswer:
                                      quizAnswers[q.id] !== undefined
                                        ? q.options[quizAnswers[q.id]] || '—'
                                        : '—',
                                    expectedAnswer: q.options[q.correctIndex] || '',
                                    explanation:
                                      effectiveMeaningLang === 'ru'
                                        ? q.explanationRu || q.explanationTk
                                        : effectiveMeaningLang === 'en'
                                        ? q.explanationEn || q.explanationTk
                                        : q.explanationTk,
                                    timestamp: now,
                                  }));
                                if (wrongItems.length > 0) onRecordMistakes(wrongItems);
                              }
                            }
                          }}
                          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                        >
                          {t.reader.checkQuizBtn}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setQuizAnswers({});
                            setQuizChecked(false);
                          }}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1A2232] cursor-pointer"
                        >
                          {t.reader.resetQuizBtn}
                        </button>
                      )}
                    </div>
                  </div>
                )}

              {/* Export & Delete Text Footer */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyTextJson()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 dark:hover:bg-[#232D42]"
                  >
                    {copiedJson ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedJson
                        ? t.reader.copiedTextJson
                        : t.reader.copyTextJson}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonFile(
                        buildSyncBundle({ type: 'text', texts: [activeText] }),
                        `dilci-tekst-${activeText.id}.json`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer dark:border-slate-700 dark:text-slate-300 dark:hover:bg-[#1A2232]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.reader.downloadJson}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteText(activeText.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.reader.deleteText}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Word Inspector */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131924]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 pb-3 dark:border-slate-800">
              {t.reader.inspectorTitle}
            </h3>

            {inspectedWord ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
                      {inspectedWord.entry?.lemma || inspectedWord.display}
                    </p>
                    {inspectedWord.display.toLowerCase() !==
                      (
                        inspectedWord.entry?.lemma || inspectedWord.display
                      ).toLowerCase() && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.reader.surfaceForm}: {inspectedWord.display}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {inspectedWord.entry?.level && (
                        <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 mr-1.5">
                          {inspectedWord.entry.level} ·
                        </span>
                      )}
                      {inspectedWord.entry?.partOfSpeech}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      speakEnglish(
                        inspectedWord.entry?.lemma || inspectedWord.display,
                        { rate: 0.9 }
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1A2232] dark:text-slate-100 cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-sky-500" />
                    <span>{t.games.listenBtn}</span>
                  </button>
                </div>

                {inspectedWord.entry ? (
                  <div className="space-y-2.5">
                    <div>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {t.reader.translationLabel}
                      </span>
                      <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                        {getGlossaryMeaning(inspectedWord.entry, effectiveMeaningLang)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {inspectedWord.entry.transcription && (
                        <span className="font-mono text-sky-700 dark:text-sky-300">
                          {inspectedWord.entry.transcription}
                        </span>
                      )}
                      {inspectedWord.entry.phoneticGuide && (
                        <span className="text-slate-600 dark:text-slate-300">
                          {t.reader.readingGuideLabel}:{' '}
                          <strong>{inspectedWord.entry.phoneticGuide}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {aiReady ? t.reader.notFoundOnline : t.reader.notFoundOffline}
                  </p>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-400 space-y-1.5">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {t.reader.contextSentenceLabel}
                  </span>
                  <p className="leading-relaxed">
                    {inspectedWord.contextSentence}
                  </p>
                  {inspectedWord.entry?.partOfSpeech && (
                    <p className="text-[11px] text-sky-700 dark:text-sky-300">
                      {loc('Kontekst roly:', 'Роль в контексте:', 'Contextual role:')}{' '}
                      <strong>{inspectedWord.entry.partOfSpeech}</strong>
                    </p>
                  )}
                </div>

                {existingWordStatus ? (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {t.reader.alreadyPrefix}{' '}
                    <strong>
                      {existingWordStatus.status === 'known'
                        ? t.reader.alreadyInKnown
                        : t.reader.alreadyInUnknown}
                    </strong>{' '}
                    {t.reader.alreadySuffix}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isEnrichingWord || (!inspectedWord.entry && !aiReady)}
                    onClick={() => void handleAddInspectedToUnknown()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    {isEnrichingWord ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t.reader.enriching}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        <span>{t.reader.addToUnknownBtn}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t.reader.emptyInspector1}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.reader.emptyInspector2}
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Fixed Viewport-Clamped Tooltip Portal */}
      {hoveredWord && hoveredTooltipStyle && (
        <div
          role="tooltip"
          style={hoveredTooltipStyle}
          className="pointer-events-none fixed z-50 max-w-xs rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-xl dark:border-slate-700 dark:bg-[#1A2232]"
        >
          <span className="block font-semibold text-emerald-700 dark:text-emerald-300">
            {noTranslationMode && !quizChecked
              ? loc('Terjimesiz tertip işjeň', 'Режим без перевода', 'No-Translation active')
              : hoveredWord.entry
              ? getGlossaryMeaning(hoveredWord.entry, effectiveMeaningLang)
              : t.reader.hoverNoTranslation}
          </span>
          {(hoveredWord.entry?.phoneticGuide || hoveredWord.entry?.transcription) && (
            <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-300">
              {hoveredWord.entry.phoneticGuide && (
                <span className="font-semibold">
                  {hoveredWord.entry.phoneticGuide}
                </span>
              )}
              {hoveredWord.entry.transcription && (
                <span className="ml-1.5 font-mono text-sky-600 dark:text-sky-300">
                  {hoveredWord.entry.transcription}
                </span>
              )}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
