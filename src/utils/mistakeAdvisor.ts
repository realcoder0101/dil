import {
  AppLanguage,
  CefrExamAttempt,
  DailyTasksState,
  GrammarChallengeAttempt,
  GrammarProgressData,
  MistakeRecord,
  MistakeSkill,
  TopicStatRecord,
  VocabWord,
  WritingSubmission,
} from '../types';

export interface MistakePatternInsight {
  skill: MistakeSkill;
  topic: string;
  count: number;
  title: string;
  detail: string;
  action: string;
}

export interface OfflineCoachDiagnosis {
  headline: string;
  summary: string;
  weakestSkill: MistakeSkill | null;
  patterns: MistakePatternInsight[];
  recommendations: string[];
}

export function buildOfflineCoachDiagnosis(params: {
  lang: AppLanguage;
  words: VocabWord[];
  mistakes: MistakeRecord[];
  challengeAttempts: GrammarChallengeAttempt[];
  grammarProgress: GrammarProgressData;
  topicStats: Record<string, TopicStatRecord>;
  writingSubmissions: WritingSubmission[];
  cefrExamAttempts: CefrExamAttempt[];
  dailyTasks: DailyTasksState;
}): OfflineCoachDiagnosis {
  const { lang, words, mistakes, challengeAttempts, topicStats, writingSubmissions, cefrExamAttempts } = params;

  const skillCounts: Partial<Record<MistakeSkill, number>> = {};
  const topicGroups = new Map<string, { skill: MistakeSkill; topic: string; items: MistakeRecord[] }>();

  for (const m of mistakes) {
    skillCounts[m.skill] = (skillCounts[m.skill] ?? 0) + 1;
    const key = `${m.skill}::${m.topic || 'General'}`;
    const cur = topicGroups.get(key);
    if (cur) {
      cur.items.push(m);
    } else {
      topicGroups.set(key, { skill: m.skill, topic: m.topic || 'General', items: [m] });
    }
  }

  let weakestSkill: MistakeSkill | null = null;
  let maxSkillMistakes = 0;
  for (const [skill, count] of Object.entries(skillCounts) as Array<[MistakeSkill, number]>) {
    if (count > maxSkillMistakes) {
      maxSkillMistakes = count;
      weakestSkill = skill;
    }
  }

  const weakWords = words
    .filter((w) => w.wrongCount > 0 && (w.status === 'unknown' || w.wrongCount >= w.correctCount))
    .sort((a, b) => b.wrongCount - a.wrongCount)
    .slice(0, 6);

  const weakTopics = Object.values(topicStats)
    .filter((t) => t.attempts > 0 && t.lastPct < 80)
    .sort((a, b) => a.lastPct - b.lastPct)
    .slice(0, 4);

  const latestChallenge = challengeAttempts[0];
  const needsToeflRetake = challengeAttempts.some((a) => a.needsRetake || a.toeflBand < 5.0);

  const sortedTopicGroups = Array.from(topicGroups.values())
    .sort((a, b) => b.items.length - a.items.length)
    .slice(0, 5);

  const skillLabel = (skill: MistakeSkill): string => {
    const map: Record<AppLanguage, Record<MistakeSkill, string>> = {
      tk: {
        vocabulary: 'Sözlük',
        grammar: 'Grammatika',
        listening: 'Diňlemek',
        speaking: 'Geplemek',
        reading: 'Okamak',
        writing: 'Ýazmak',
        games: 'Oýunlar we Diktant',
        exams: 'CEFR Synaglar',
        tasks: 'Gündelik Ýumuşlar',
      },
      ru: {
        vocabulary: 'Словарь',
        grammar: 'Грамматика',
        listening: 'Аудирование',
        speaking: 'Говорение',
        reading: 'Чтение',
        writing: 'Письмо',
        games: 'Игры и Диктант',
        exams: 'CEFR Экзамены',
        tasks: 'Ежедневные задания',
      },
      en: {
        vocabulary: 'Vocabulary',
        grammar: 'Grammar',
        listening: 'Listening',
        speaking: 'Speaking',
        reading: 'Reading',
        writing: 'Writing',
        games: 'Games & Dictation',
        exams: 'CEFR Exams',
        tasks: 'Daily Tasks',
      },
    };
    return map[lang][skill];
  };

  const patterns: MistakePatternInsight[] = sortedTopicGroups.map((grp) => {
    const sample = grp.items[0];
    if (lang === 'ru') {
      return {
        skill: grp.skill,
        topic: grp.topic,
        count: grp.items.length,
        title: `${skillLabel(grp.skill)}: ${grp.topic} (${grp.items.length} ош.)`,
        detail: sample
          ? `Типичная ошибка: «${sample.userAnswer || '—'}» вместо «${sample.expectedAnswer}».`
          : 'Повторяющиеся ошибки в этой теме.',
        action:
          grp.skill === 'grammar'
            ? 'Повторите правило этого юнита и пройдите мини-тест заново.'
            : grp.skill === 'games' || grp.skill === 'vocabulary'
            ? 'Проиграйте эти слова в «Word Recall» и диктанте 2 раза.'
            : `Откройте раздел «${skillLabel(grp.skill)}» и отработайте тему «${grp.topic}».`,
      };
    }
    if (lang === 'en') {
      return {
        skill: grp.skill,
        topic: grp.topic,
        count: grp.items.length,
        title: `${skillLabel(grp.skill)}: ${grp.topic} (${grp.items.length} mistakes)`,
        detail: sample
          ? `Common slip: "${sample.userAnswer || '—'}" instead of "${sample.expectedAnswer}".`
          : 'Recurring errors detected in this area.',
        action:
          grp.skill === 'grammar'
            ? 'Review the rule card and retake this unit drill until 85%+.'
            : grp.skill === 'games' || grp.skill === 'vocabulary'
            ? 'Run a 20-word Word Recall & Dictation round on these items.'
            : `Revisit "${skillLabel(grp.skill)}" and practice "${grp.topic}".`,
      };
    }
    return {
      skill: grp.skill,
      topic: grp.topic,
      count: grp.items.length,
      title: `${skillLabel(grp.skill)}: ${grp.topic} (${grp.items.length} ýalňyş)`,
      detail: sample
        ? `Mysal ýalňyşlyk: "${sample.userAnswer || '—'}" ýerine dogry görnüşi "${sample.expectedAnswer}".`
        : 'Bu temada gaýtalanýan ýalňyşlyklar bar.',
      action:
        grp.skill === 'grammar'
          ? 'Şu unitiň düzgünini täzeden okap, maşklary 85%+ bilen geçiň.'
          : grp.skill === 'games' || grp.skill === 'vocabulary'
          ? 'Şu sözleri oýunlar we diktant arkaly 100% bilýänçäňiz gaýtalaň.'
          : `"${skillLabel(grp.skill)}" bölümine girip, "${grp.topic}" temasyny täzeden işläň.`,
    };
  });

  const recommendations: string[] = [];

  if (weakWords.length > 0) {
    const sampleWords = weakWords.map((w) => w.word).join(', ');
    recommendations.push(
      lang === 'ru'
        ? `Частые ошибки в словах: ${sampleWords}. Повторите их в карточках и диктанте.`
        : lang === 'en'
        ? `Most missed words: ${sampleWords}. Drill them in Recall & Dictation today.`
        : `Iň köp ýalňyşylan sözler: ${sampleWords}. Olary oýunlar we diktantda gaýtalaň.`
    );
  }

  if (needsToeflRetake && latestChallenge) {
    recommendations.push(
      lang === 'ru'
        ? `Для цели TOEFL 5.0+ пересдайте грамматический тест «${latestChallenge.testTitle}» (сейчас ${latestChallenge.toeflBand}/6.0).`
        : lang === 'en'
        ? `For your TOEFL 5.0+ goal, retake "${latestChallenge.testTitle}" (currently ${latestChallenge.toeflBand}/6.0).`
        : `TOEFL 5.0+ maksadyňyz üçin "${latestChallenge.testTitle}" synagyny täzeden tabşyryň (häzirki: ${latestChallenge.toeflBand}/6.0).`
    );
  }

  for (const wt of weakTopics) {
    recommendations.push(
      lang === 'ru'
        ? `Слабая тема «${wt.topicName}» (${wt.lastPct}%): пройдите тренировку повторно до ≥80%.`
        : lang === 'en'
        ? `Low score on "${wt.topicName}" (${wt.lastPct}%): review notes and aim for ≥80%.`
        : `"${wt.topicName}" temasynda netije pes (${wt.lastPct}%): gaýtalap ≥80% derejesine ýetiriň.`
    );
  }

  if (writingSubmissions.length === 0 || cefrExamAttempts.length === 0) {
    recommendations.push(
      lang === 'ru'
        ? 'Пройдите хотя бы 1 письменное задание и 1 пробный экзамен CEFR для полной картины.'
        : lang === 'en'
        ? 'Complete at least 1 Writing practice and 1 CEFR exam for full skill calibration.'
        : 'Ähli başarnyklaryň doly statistikasy üçin Ýazmak we CEFR Synag bölümlerinden hem iň az 1 maşk ediň.'
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      lang === 'ru'
        ? 'Отличный баланс! Продолжайте ежедневные 5 этапов и добавляйте новые слова C1–C2.'
        : lang === 'en'
        ? 'Strong balance across skills! Keep completing the 5 daily stages and adding C1–C2 words.'
        : 'Netijeleriňiz deňagramly! Gündelik 5 tapgyry dowam ediň we täze C1–C2 sözleri goşuň.'
    );
  }

  const totalMistakes = mistakes.length;
  const headline =
    lang === 'ru'
      ? totalMistakes > 0
        ? `Проанализировано ${totalMistakes} ошибок по всем разделам`
        : 'Журнал ошибок пока пуст — продолжайте практику'
      : lang === 'en'
      ? totalMistakes > 0
        ? `Analyzed ${totalMistakes} recorded mistakes across skills`
        : 'No mistakes logged yet — keep practicing'
      : totalMistakes > 0
      ? `Ähli bölümler boýunça ${totalMistakes} ýalňyşlyk seljerildi`
      : 'Häzirlikçe ýalňyşlyk ýazgysy ýok — maşklary dowam ediň';

  const summary =
    weakestSkill && maxSkillMistakes > 0
      ? lang === 'ru'
        ? `Больше всего ошибок в разделе «${skillLabel(weakestSkill)}» (${maxSkillMistakes}). Сфокусируйтесь на темах ниже, чтобы быстрее достичь TOEFL 5.0+.`
        : lang === 'en'
        ? `Most slips happened in "${skillLabel(weakestSkill)}" (${maxSkillMistakes}). Focus on the items below to accelerate toward TOEFL 5.0+.`
        : `Iň köp ýalňyşlyk "${skillLabel(weakestSkill)}" bölüminde (${maxSkillMistakes} gezek) gabat geldi. Aşakdaky temalara üns berseňiz, TOEFL 5.0+ maksadyňyza has çalt ýetersiňiz.`
      : lang === 'ru'
      ? 'Выполняйте тесты по грамматике, аудированию, чтению, письму и играм — каждая ошибка автоматически фиксируется здесь с персональным советом.'
      : lang === 'en'
      ? 'Practice Grammar, Listening, Reading, Writing, and Games — every slip is automatically logged here with targeted coaching.'
      : 'Grammatika, Diňlemek, Okamak, Ýazmak we Oýunlarda işledigiňizçe, goýberen her bir ýalňyşlygyňyz şu ýerde ýazylyp, size ýörite maslahat berler.';

  return {
    headline,
    summary,
    weakestSkill,
    patterns,
    recommendations,
  };
}
