import { AnalyzedText, AppLanguage, VocabWord, WordGlossaryEntry } from '../types';
import { apiPostJson } from './aiFetch';
import {
  enrichTextOfflineTranslations,
  enrichWordOfflineTranslations,
} from './storage';
import {
  compressImageDataUrlToCompactJpeg,
  sanitizeSvgToDataUrl,
} from './wordIllustrations';

export function wordNeedsMultilang(w: VocabWord): boolean {
  if (!w.turkmenTranslation?.trim()) return true;
  if (!w.russianTranslation?.trim()) return true;
  if (!w.englishDefinition?.trim()) return true;
  if (
    w.examples.some(
      (ex) => ex.en?.trim() && (!ex.tk?.trim() || !ex.ru?.trim())
    )
  ) {
    return true;
  }
  return false;
}

export function textNeedsMultilang(text: AnalyzedText): boolean {
  if (
    !text.fullTranslation?.trim() ||
    !text.fullTranslationRu?.trim() ||
    !text.fullTranslationEn?.trim()
  ) {
    return true;
  }
  if (
    text.sentences.some(
      (s) => s.en?.trim() && (!s.tk?.trim() || !s.ru?.trim())
    )
  ) {
    return true;
  }
  const glossaryVals = Object.values(text.glossary || {});
  if (
    glossaryVals.some(
      (g) => !g.tk?.trim() || !g.ru?.trim() || !g.en?.trim()
    )
  ) {
    return true;
  }
  return false;
}

export async function localizeWordsListOnline(
  words: VocabWord[],
  options?: { maxWords?: number; skipIds?: Set<string> }
): Promise<{ words: VocabWord[]; updatedCount: number }> {
  let working = words.map((w) => enrichWordOfflineTranslations(w));

  const candidates = working.filter((w) => {
    if (!wordNeedsMultilang(w)) return false;
    if (options?.skipIds?.has(w.id)) return false;
    return true;
  });

  if (candidates.length === 0) {
    return { words: working, updatedCount: 0 };
  }

  const targetList = options?.maxWords
    ? candidates.slice(0, options.maxWords)
    : candidates;

  const patchById = new Map<
    string,
    {
      turkmenTranslation?: string;
      russianTranslation?: string;
      englishDefinition?: string;
      examplesTk?: string[];
      examplesRu?: string[];
    }
  >();

  const chunkSize = 40;
  for (let i = 0; i < targetList.length; i += chunkSize) {
    const batch = targetList.slice(i, i + chunkSize);
    if (options?.skipIds) {
      for (const w of batch) options.skipIds.add(w.id);
    }

    try {
      const res = await apiPostJson('/api/words/localize-batch', {
        words: batch.map((w) => ({
          id: w.id,
          word: w.word,
          partOfSpeech: w.partOfSpeech,
          turkmenTranslation: w.turkmenTranslation,
          russianTranslation: w.russianTranslation,
          englishDefinition: w.englishDefinition,
          examples: w.examples.slice(0, 2),
        })),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      for (const item of items) {
        if (item && item.id) {
          patchById.set(String(item.id), {
            turkmenTranslation: item.turkmenTranslation
              ? String(item.turkmenTranslation).trim()
              : undefined,
            russianTranslation: item.russianTranslation
              ? String(item.russianTranslation).trim()
              : undefined,
            englishDefinition: item.englishDefinition
              ? String(item.englishDefinition).trim()
              : undefined,
            examplesTk: Array.isArray(item.examplesTk)
              ? item.examplesTk.map((s: unknown) => String(s ?? '').trim())
              : undefined,
            examplesRu: Array.isArray(item.examplesRu)
              ? item.examplesRu.map((s: unknown) => String(s ?? '').trim())
              : undefined,
          });
        }
      }
    } catch {
      // continue with remaining chunks or offline values
    }
  }

  if (patchById.size === 0) {
    return { words: working, updatedCount: 0 };
  }

  let updatedCount = 0;
  working = working.map((w) => {
    const patch = patchById.get(w.id);
    if (!patch) return w;
    updatedCount++;
    const nextExamples = w.examples.map((ex, idx) => ({
      ...ex,
      tk: ex.tk?.trim() || patch.examplesTk?.[idx] || '',
      ru: ex.ru?.trim() || patch.examplesRu?.[idx] || undefined,
    }));
    return {
      ...w,
      turkmenTranslation:
        w.turkmenTranslation?.trim() || patch.turkmenTranslation || '',
      russianTranslation:
        w.russianTranslation?.trim() || patch.russianTranslation || undefined,
      englishDefinition:
        w.englishDefinition?.trim() || patch.englishDefinition || undefined,
      examples: nextExamples,
    };
  });

  return { words: working, updatedCount };
}

export async function localizeSingleTextOnline(
  text: AnalyzedText
): Promise<AnalyzedText> {
  const enriched = enrichTextOfflineTranslations(text);
  if (!textNeedsMultilang(enriched)) {
    return enriched;
  }

  let nextFullTk = enriched.fullTranslation;
  let nextFullRu = enriched.fullTranslationRu;
  let nextFullEn = enriched.fullTranslationEn;
  const nextSentences = enriched.sentences.map((s) => ({ ...s }));
  const nextGlossary: Record<string, WordGlossaryEntry> = {
    ...(enriched.glossary || {}),
  };

  const missingGlossaryEntries = Object.entries(nextGlossary)
    .filter(([, entry]) => !entry.tk?.trim() || !entry.ru?.trim() || !entry.en?.trim())
    .map(([key, entry]) => ({
      key: key.toLowerCase().trim(),
      word: entry.word || key,
      lemma: entry.lemma || key,
      tk: entry.tk || '',
      ru: entry.ru || '',
      en: entry.en || '',
    }));

  const sentenceChunks: number[][] = [];
  const sentencesNeeding = nextSentences.some(
    (s) => !s.tk?.trim() || !s.ru?.trim()
  ) || !nextFullTk?.trim() || !nextFullRu?.trim() || !nextFullEn?.trim();

  if (sentencesNeeding) {
    for (let i = 0; i < Math.max(1, nextSentences.length); i += 25) {
      const idxs: number[] = [];
      for (let j = i; j < Math.min(nextSentences.length, i + 25); j++) {
        idxs.push(j);
      }
      sentenceChunks.push(idxs);
    }
  }

  const glossaryChunks: typeof missingGlossaryEntries[] = [];
  for (let i = 0; i < missingGlossaryEntries.length; i += 45) {
    glossaryChunks.push(missingGlossaryEntries.slice(i, i + 45));
  }

  const totalPasses = Math.max(sentenceChunks.length, glossaryChunks.length);
  for (let p = 0; p < totalPasses; p++) {
    const sIdxs = sentenceChunks[p] || [];
    const gChunk = glossaryChunks[p] || [];
    try {
      const res = await apiPostJson('/api/text/localize', {
        sentencesEn: sIdxs.map((idx) => nextSentences[idx]?.en || ''),
        glossaryItems: gChunk,
      });
      if (!res.ok) continue;
      const data = await res.json();

      if (p === 0) {
        if (!nextFullEn?.trim() && data?.fullTranslationEn) {
          nextFullEn = String(data.fullTranslationEn);
        }
      }

      const sTkArr = Array.isArray(data?.sentencesTk) ? data.sentencesTk : [];
      const sRuArr = Array.isArray(data?.sentencesRu) ? data.sentencesRu : [];
      sIdxs.forEach((origIdx, localIdx) => {
        if (!nextSentences[origIdx]) return;
        if (!nextSentences[origIdx].tk?.trim() && sTkArr[localIdx]) {
          nextSentences[origIdx].tk = String(sTkArr[localIdx]);
        }
        if (!nextSentences[origIdx].ru?.trim() && sRuArr[localIdx]) {
          nextSentences[origIdx].ru = String(sRuArr[localIdx]);
        }
      });

      const gLoc = Array.isArray(data?.glossaryLocalized)
        ? data.glossaryLocalized
        : [];
      const locMap = new Map<string, { tk?: string; ru?: string; en?: string }>();
      for (const item of gLoc) {
        if (item?.key) {
          locMap.set(String(item.key).toLowerCase().trim(), {
            tk: item.tk ? String(item.tk).trim() : undefined,
            ru: item.ru ? String(item.ru).trim() : undefined,
            en: item.en ? String(item.en).trim() : undefined,
          });
        }
      }

      for (const [k, entry] of Object.entries(nextGlossary)) {
        const patch =
          locMap.get(k.toLowerCase().trim()) ||
          locMap.get((entry.word || '').toLowerCase().trim());
        if (patch) {
          nextGlossary[k] = {
            ...entry,
            tk: entry.tk?.trim() || patch.tk || '',
            ru: entry.ru?.trim() || patch.ru || undefined,
            en: entry.en?.trim() || patch.en || undefined,
          };
        }
      }
    } catch {
      // continue on transient errors
    }
  }

  const joinedTk = nextSentences.map((s) => s.tk?.trim()).filter(Boolean).join(' ');
  const joinedRu = nextSentences.map((s) => s.ru?.trim()).filter(Boolean).join(' ');
  if (joinedTk && (!nextFullTk?.trim() || nextFullTk.trim().length < joinedTk.length * 0.55)) {
    nextFullTk = joinedTk;
  }
  if (joinedRu && (!nextFullRu?.trim() || nextFullRu.trim().length < joinedRu.length * 0.55)) {
    nextFullRu = joinedRu;
  }

  return {
    ...enriched,
    fullTranslation: nextFullTk || enriched.fullTranslation,
    fullTranslationRu: nextFullRu,
    fullTranslationEn: nextFullEn,
    sentences: nextSentences,
    glossary: nextGlossary,
  };
}

export async function localizeTextsListOnline(
  texts: AnalyzedText[]
): Promise<{ texts: AnalyzedText[]; updatedCount: number }> {
  const result: AnalyzedText[] = [];
  let updatedCount = 0;

  for (const t of texts) {
    const preEnriched = enrichTextOfflineTranslations(t);
    if (!textNeedsMultilang(preEnriched)) {
      result.push(preEnriched);
      continue;
    }
    const localized = await localizeSingleTextOnline(preEnriched);
    result.push(localized);
    updatedCount++;
  }

  return { texts: result, updatedCount };
}

export async function fetchWordImageDataUrlOnline(
  wordObj: Pick<VocabWord, 'word' | 'partOfSpeech' | 'level' | 'turkmenTranslation' | 'russianTranslation' | 'englishDefinition'>,
  meaningLang: AppLanguage = 'tk',
  preferSvg = false
): Promise<{ imageUrl: string | null; source?: string; error?: string }> {
  const meaning =
    meaningLang === 'ru'
      ? wordObj.russianTranslation || wordObj.turkmenTranslation
      : meaningLang === 'en'
      ? wordObj.englishDefinition || wordObj.turkmenTranslation
      : wordObj.turkmenTranslation;
  try {
    const res = await apiPostJson('/api/word/illustrate', {
      word: wordObj.word,
      meaning,
      partOfSpeech: wordObj.partOfSpeech,
      level: wordObj.level,
      preferSvg,
    });
    const data = await res.json();
    if (!res.ok) {
      return { imageUrl: null, error: data?.error || `HTTP ${res.status}` };
    }
    if (typeof data?.imageDataUrl === 'string' && data.imageDataUrl.startsWith('data:image/')) {
      const compact = await compressImageDataUrlToCompactJpeg(data.imageDataUrl, 240, 0.6);
      return { imageUrl: compact, source: String(data.source || 'wikimedia') };
    }
    if (typeof data?.svg === 'string') {
      const svgUrl = sanitizeSvgToDataUrl(data.svg);
      if (svgUrl) return { imageUrl: svgUrl, source: 'ai-svg' };
    }
    return { imageUrl: null, error: 'Invalid image payload' };
  } catch (err) {
    return {
      imageUrl: null,
      error: err instanceof Error ? err.message : 'Failed to fetch image',
    };
  }
}

export async function fetchImagesForMissingWordsOnline(
  words: VocabWord[],
  meaningLang: AppLanguage = 'tk',
  onProgress?: (done: number, total: number) => void
): Promise<{ words: VocabWord[]; updatedCount: number }> {
  const missing = words.filter((w) => !w.imageUrl);
  if (missing.length === 0) {
    return { words, updatedCount: 0 };
  }

  const patchById = new Map<string, string>();
  const chunkSize = 10;
  for (let i = 0; i < missing.length; i += chunkSize) {
    const batch = missing.slice(i, i + chunkSize);
    try {
      const res = await apiPostJson('/api/words/illustrate-batch', {
        words: batch.map((w) => ({
          id: w.id,
          word: w.word,
          level: w.level,
          meaning:
            meaningLang === 'ru'
              ? w.russianTranslation || w.turkmenTranslation
              : meaningLang === 'en'
              ? w.englishDefinition || w.turkmenTranslation
              : w.turkmenTranslation,
        })),
      });
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        for (const item of items) {
          if (!item?.id) continue;
          if (typeof item.imageDataUrl === 'string' && item.imageDataUrl.startsWith('data:image/')) {
            const compact = await compressImageDataUrlToCompactJpeg(item.imageDataUrl, 200, 0.56);
            patchById.set(String(item.id), compact);
          } else if (typeof item.svg === 'string') {
            const svgUrl = sanitizeSvgToDataUrl(item.svg);
            if (svgUrl) patchById.set(String(item.id), svgUrl);
          }
        }
      }
    } catch {
      // ignore chunk error and continue
    }
    if (onProgress) {
      onProgress(Math.min(missing.length, i + batch.length), missing.length);
    }
  }

  if (patchById.size === 0) {
    return { words, updatedCount: 0 };
  }

  let updatedCount = 0;
  const nextWords = words.map((w) => {
    const img = patchById.get(w.id);
    if (!img) return w;
    updatedCount++;
    return { ...w, imageUrl: img, updatedAt: Date.now() };
  });

  return { words: nextWords, updatedCount };
}


