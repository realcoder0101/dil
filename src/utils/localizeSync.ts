import { AnalyzedText, VocabWord, WordGlossaryEntry } from '../types';
import {
  enrichTextOfflineTranslations,
  enrichWordOfflineTranslations,
} from './storage';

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
      const res = await fetch('/api/words/localize-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          words: batch.map((w) => ({
            id: w.id,
            word: w.word,
            partOfSpeech: w.partOfSpeech,
            turkmenTranslation: w.turkmenTranslation,
            russianTranslation: w.russianTranslation,
            englishDefinition: w.englishDefinition,
            examples: w.examples.slice(0, 2),
          })),
        }),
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
    for (let i = 0; i < Math.max(1, nextSentences.length); i += 80) {
      const idxs: number[] = [];
      for (let j = i; j < Math.min(nextSentences.length, i + 80); j++) {
        idxs.push(j);
      }
      sentenceChunks.push(idxs);
    }
  }

  const glossaryChunks: typeof missingGlossaryEntries[] = [];
  for (let i = 0; i < missingGlossaryEntries.length; i += 120) {
    glossaryChunks.push(missingGlossaryEntries.slice(i, i + 120));
  }

  const totalPasses = Math.max(sentenceChunks.length, glossaryChunks.length);
  for (let p = 0; p < totalPasses; p++) {
    const sIdxs = sentenceChunks[p] || [];
    const gChunk = glossaryChunks[p] || [];
    try {
      const res = await fetch('/api/text/localize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sentencesEn: sIdxs.map((idx) => nextSentences[idx]?.en || ''),
          glossaryItems: gChunk,
        }),
      });
      if (!res.ok) continue;
      const data = await res.json();

      if (p === 0) {
        if (!nextFullTk?.trim() && data?.fullTranslation) {
          nextFullTk = String(data.fullTranslation);
        }
        if (!nextFullRu?.trim() && data?.fullTranslationRu) {
          nextFullRu = String(data.fullTranslationRu);
        }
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
