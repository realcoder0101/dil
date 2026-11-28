import {
  ChallengeItemFeedback,
  GrammarChallengeAttempt,
  GrammarChallengeTest,
  GrammarDifficulty,
} from '../types';

export const DIFFICULTY_META: Record<
  GrammarDifficulty,
  { labelTk: string; cefr: string; maxToeflCeiling: number; passThresholdPct: number }
> = {
  Beginner: {
    labelTk: 'Başlangyç (Beginner)',
    cefr: 'A1',
    maxToeflCeiling: 3.0,
    passThresholdPct: 85,
  },
  Elementary: {
    labelTk: 'Esasy (Elementary)',
    cefr: 'A1–A2',
    maxToeflCeiling: 3.5,
    passThresholdPct: 85,
  },
  'Pre-Intermediate': {
    labelTk: 'Orta başlangyç (Pre-Intermediate)',
    cefr: 'A2+',
    maxToeflCeiling: 4.0,
    passThresholdPct: 85,
  },
  Intermediate: {
    labelTk: 'Orta (Intermediate)',
    cefr: 'B1',
    maxToeflCeiling: 4.5,
    passThresholdPct: 85,
  },
  'Upper-Intermediate': {
    labelTk: 'Ýokary orta (Upper-Intermediate)',
    cefr: 'B2',
    maxToeflCeiling: 5.5,
    passThresholdPct: 80,
  },
  Advanced: {
    labelTk: 'Ösen / TOEFL (Advanced)',
    cefr: 'C1',
    maxToeflCeiling: 6.0,
    passThresholdPct: 80,
  },
};

function roundToHalf(n: number): number {
  return Math.round(n * 2) / 2;
}

export function calculateToeflMetrics(
  difficulty: GrammarDifficulty,
  scorePoints: number,
  maxPoints: number
): {
  percentage: number;
  toeflBand: number;
  needsRetake: boolean;
  retakeMessageTk: string;
} {
  const safeMax = Math.max(1, maxPoints);
  const percentage = Math.round((scorePoints / safeMax) * 100);
  const meta = DIFFICULTY_META[difficulty];

  let rawBand = 1.0 + (percentage / 100) * (meta.maxToeflCeiling - 1.0);
  if (difficulty === 'Advanced' && percentage >= 85) {
    rawBand = Math.max(rawBand, 5.0 + ((percentage - 85) / 15) * 1.0);
  } else if (difficulty === 'Upper-Intermediate' && percentage >= 85) {
    rawBand = Math.max(rawBand, 5.0 + ((percentage - 85) / 15) * 0.5);
  }
  const toeflBand = Math.min(6.0, Math.max(1.0, roundToHalf(rawBand)));

  const needsRetake = percentage < meta.passThresholdPct;

  let retakeMessageTk: string;
  if (needsRetake) {
    retakeMessageTk = `Täzeden geçmeli: Netijäňiz ${percentage}% (maksat: iň az ${meta.passThresholdPct}%). TOEFL-dan 5.0+ bal almak üçin bu bölümdäki ýalňyşlaryňyzy öwrenip, täze synag wariantyny tabşyryň.`;
  } else if (toeflBand >= 5.0) {
    retakeMessageTk = `Täzeden geçmek hökman däl: ${percentage}% netije bilen TOEFL 5.0+ maksadyňyza (${toeflBand.toFixed(1)} / 6.0) laýyk derejede ýetdiňiz!`;
  } else {
    retakeMessageTk = `Bu derejäni üstünlikli tamamladyňyz (${percentage}%, täzeden geçmek hökman däl). TOEFL 5.0+ maksadyňyz üçin indi indiki has kyn derejä (Upper-Intermediate / Advanced) geçiň!`;
  }

  return { percentage, toeflBand, needsRetake, retakeMessageTk };
}

function normalizeSentence(s: string): string {
  return s
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\bi'm\b/g, 'i am')
    .replace(/\byou're\b/g, 'you are')
    .replace(/\bwe're\b/g, 'we are')
    .replace(/\bthey're\b/g, 'they are')
    .replace(/\bhe's\b/g, 'he is')
    .replace(/\bshe's\b/g, 'she is')
    .replace(/\bit's\b/g, 'it is')
    .replace(/\bisn't\b/g, 'is not')
    .replace(/\baren't\b/g, 'are not')
    .replace(/\bwasn't\b/g, 'was not')
    .replace(/\bweren't\b/g, 'were not')
    .replace(/\bdon't\b/g, 'do not')
    .replace(/\bdoesn't\b/g, 'does not')
    .replace(/\bdidn't\b/g, 'did not')
    .replace(/\bcan't\b/g, 'cannot')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\bhaven't\b/g, 'have not')
    .replace(/\bhasn't\b/g, 'has not')
    .replace(/[.,!?;:"()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function gradeChallengeTestOffline(
  test: GrammarChallengeTest,
  userAnswers: Record<string, string>
): GrammarChallengeAttempt {
  let scorePoints = 0;
  let maxPoints = 0;
  const weakSections: string[] = [];
  const itemFeedbacks: ChallengeItemFeedback[] = [];

  for (const section of test.sections) {
    let sectionEarned = 0;
    let sectionMax = 0;
    const isContractedSection =
      section.title.toLowerCase().includes('contract') ||
      section.instructionsTk.toLowerCase().includes('gysgald');

    for (const item of section.items) {
      const rawUser = (userAnswers[item.id] ?? '').trim();
      const userClean = rawUser.toLowerCase().replace(/’/g, "'").replace(/[.!?]+$/g, '').trim();
      const userNorm = normalizeSentence(rawUser);

      const isCorrect =
        rawUser.length > 0 &&
        item.expectedAnswers.some((exp) => {
          const expClean = exp.toLowerCase().replace(/’/g, "'").replace(/[.!?]+$/g, '').trim();
          if (isContractedSection) {
            return userClean === expClean;
          }
          return userClean === expClean || normalizeSentence(exp) === userNorm;
        });

      const earned = isCorrect ? item.points : 0;
      scorePoints += earned;
      maxPoints += item.points;
      sectionEarned += earned;
      sectionMax += item.points;

      itemFeedbacks.push({
        itemId: item.id,
        userAnswer: rawUser || '—',
        isCorrect,
        earnedPoints: earned,
        maxPoints: item.points,
        correctedAnswer: item.expectedAnswers[0] ?? '',
        explanationTk: item.explanationTk,
      });
    }

    if (sectionMax > 0 && sectionEarned / sectionMax < 0.8) {
      weakSections.push(`${section.code}) ${section.title}`);
    }
  }

  const metrics = calculateToeflMetrics(test.difficulty, scorePoints, maxPoints);

  return {
    id: `att-${Date.now()}`,
    testId: test.id,
    testTitle: test.title,
    unitId: test.unitId,
    unitRange: test.unitRange,
    difficulty: test.difficulty,
    scorePoints,
    maxPoints,
    percentage: metrics.percentage,
    toeflBand: metrics.toeflBand,
    needsRetake: metrics.needsRetake,
    retakeMessageTk: metrics.retakeMessageTk,
    overallAdviceTk:
      weakSections.length > 0
        ? `Üns bermeli bölümler: ${weakSections.join(', ')}. Şu bölümleriň kadalaryny ýene bir gezek gaýtalap geçiň.`
        : 'Ähli bölümlerden örän gowy we durnukly netije görkezdiňiz!',
    weakSections,
    itemFeedbacks,
    timestamp: Date.now(),
  };
}

export const STARTER_CHALLENGE_TESTS: GrammarChallengeTest[] = [
  {
    id: 'ch-u1-2-adv-1',
    unitId: 'u-1-2',
    unitRange: 'Units 1–2',
    difficulty: 'Advanced',
    testNumber: 1,
    title: 'Advanced Grammar Test №1 — Units 1–2',
    cefrLabel: 'Advanced / C1 (TOEFL taýýarlyk)',
    totalPoints: 42,
    introTk:
      'Bu synag am / is / are temalaryny çylşyrymly eýeler (neither...nor, sanalmaýan atlar, together with, everyone) bilen çuňňur özleşdirmegiňiz we TOEFL grammatika binýadyňyzy berkitmegiňiz üçin taýýarlandy.',
    rulesTk: [
      'Terjime we sözlem düzmekde Google Translate ulanmaň.',
      'Her soraga üns bilen serediň — eýäniň birlik ýa-da köplükdigini barlaň.',
      'Jogaplary doly sözlem ýa-da takyk talap edilýän görnüşde ýazyň.',
      'Ähli jogaplaryňyz aýratynlykda barlanyp, ýalňyşlaryňyz düşündiriler.',
    ],
    createdAt: 1730000100000,
    source: 'starter',
    sections: [
      {
        code: 'A',
        title: 'Choose the correct form',
        instructionsTk:
          'Boş ýerlere laýyk gelýän görnüşi ýazyň: am, is, are, am not, isn’t, aren’t (iki boşlukly soragda iki sözi vergul bilen ýazyň, mysal: are, is).',
        totalPoints: 9,
        items: [
          {
            id: 'u12-adv-a1',
            prompt: 'Neither the students nor their teacher ______ ready for the examination.',
            points: 1,
            expectedAnswers: ['is'],
            explanationTk:
              '"Neither A nor B" düzüminde işlik iň ýakyn eýä ("their teacher" — birlik) görä goýulýar: "is".',
          },
          {
            id: 'u12-adv-a2',
            prompt: 'The information in these documents ______ extremely important.',
            points: 1,
            expectedAnswers: ['is'],
            explanationTk:
              '"information" hemişe sanalmaýan (birlik) at bolany üçin "is" ulanylýar ("are" däl).',
          },
          {
            id: 'u12-adv-a3',
            prompt: 'My brother, together with his two friends, ______ at the university today.',
            points: 1,
            expectedAnswers: ['is'],
            explanationTk:
              'Esasy eýe "My brother" (birlik); ", together with his two friends," goşmaça aýyklawjy bolany üçin işlik "is" bolýar.',
          },
          {
            id: 'u12-adv-a4',
            prompt: 'Why ______ everyone in this room so quiet?',
            points: 1,
            expectedAnswers: ['is'],
            explanationTk:
              '"everyone" grammatika taýdan birlik çalyşma bolany üçin soragda "is" ulanylýar.',
          },
          {
            id: 'u12-adv-a5',
            prompt: 'There ______ several reasons why this answer ______ incorrect.',
            points: 2,
            expectedAnswers: ['are, is', 'are / is', 'are is'],
            explanationTk:
              '"several reasons" köplük bolany üçin ilkinji boşluk "are", "this answer" birlik bolany üçin ikinji boşluk "is".',
          },
          {
            id: 'u12-adv-a6',
            prompt: 'The quality of these products ______ not very good.',
            points: 1,
            expectedAnswers: ['is'],
            explanationTk:
              'Eýe "products" däl, "The quality" (birlik) — şonuň üçin "is" ulanylýar.',
          },
          {
            id: 'u12-adv-a7',
            prompt: 'I ______ sure whether these instructions ______ correct.',
            points: 2,
            expectedAnswers: [
              'am not, are',
              "'m not, are",
              'am, are',
              'am not / are',
              'am / are',
            ],
            explanationTk:
              '"I" bilen "am not" (ýa-da "am"), "these instructions" köplük bilen bolsa "are" ulanylýar.',
          },
        ],
      },
      {
        code: 'B',
        title: 'Write the contracted forms',
        instructionsTk:
          'Aşakdaky sözlemleriň gysgaldylan (contracted) görnüşini doly sözlem görnüşinde ýazyň.',
        totalPoints: 5,
        items: [
          {
            id: 'u12-adv-b1',
            prompt: 'She is not responsible for this mistake.',
            points: 1,
            expectedAnswers: [
              "She isn't responsible for this mistake.",
              "She's not responsible for this mistake.",
            ],
            explanationTk:
              '"is not" gysgaldylanda "She isn’t..." ýa-da "She’s not..." görnüşini alýar.',
          },
          {
            id: 'u12-adv-b2',
            prompt: 'They are not aware of the new requirements.',
            points: 1,
            expectedAnswers: [
              "They aren't aware of the new requirements.",
              "They're not aware of the new requirements.",
            ],
            explanationTk:
              '"are not" gysgaldylanda "They aren’t..." ýa-da "They’re not..." bolýar.',
          },
          {
            id: 'u12-adv-b3',
            prompt: 'I am not interested in that particular subject.',
            points: 1,
            expectedAnswers: ["I'm not interested in that particular subject."],
            explanationTk:
              '"I am not" diňe "I’m not" görnüşinde gysgaldylýar ("I amn’t" ýokdur!).',
          },
          {
            id: 'u12-adv-b4',
            prompt: 'He is not available at the moment.',
            points: 1,
            expectedAnswers: [
              "He isn't available at the moment.",
              "He's not available at the moment.",
            ],
            explanationTk:
              '"He isn’t available at the moment." ýa-da "He’s not available at the moment."',
          },
          {
            id: 'u12-adv-b5',
            prompt: 'We are not certain about the final result.',
            points: 1,
            expectedAnswers: [
              "We aren't certain about the final result.",
              "We're not certain about the final result.",
            ],
            explanationTk:
              '"We aren’t certain about the final result." ýa-da "We’re not..."',
          },
        ],
      },
      {
        code: 'C',
        title: 'Make questions',
        instructionsTk:
          'Berlen sözlerden grammatik taýdan dogry sorag sözlemini düzüň.',
        totalPoints: 10,
        items: [
          {
            id: 'u12-adv-c1',
            prompt: '(why / neither of your classmates / present / today)',
            points: 2,
            expectedAnswers: [
              'Why is neither of your classmates present today?',
              'Why are neither of your classmates present today?',
            ],
            explanationTk:
              'Resmi akademiki iňlis dilinde "neither of + köplük at" birlik işlik ("Why is neither of your classmates present today?") alýar.',
          },
          {
            id: 'u12-adv-c2',
            prompt: '(where / the information / available)',
            points: 2,
            expectedAnswers: ['Where is the information available?'],
            explanationTk:
              '"information" sanalmaýan birlik atdyr, şonuň üçin "Where is the information available?"',
          },
          {
            id: 'u12-adv-c3',
            prompt: '(your parents / interested / in studying abroad)',
            points: 2,
            expectedAnswers: ['Are your parents interested in studying abroad?'],
            explanationTk:
              '"your parents" köplük eýe bolany üçin sorag "Are your parents..." bilen başlaýar.',
          },
          {
            id: 'u12-adv-c4',
            prompt: '(how important / these documents)',
            points: 2,
            expectedAnswers: ['How important are these documents?'],
            explanationTk:
              '"these documents" köplük bolany üçin "How important are these documents?"',
          },
          {
            id: 'u12-adv-c5',
            prompt: '(what / the main difference / between these two answers)',
            points: 2,
            expectedAnswers: ['What is the main difference between these two answers?'],
            explanationTk:
              '"the main difference" birlik bolany üçin "What is the main difference between these two answers?"',
          },
        ],
      },
      {
        code: 'D',
        title: 'Write short answers',
        instructionsTk:
          'Görkezilen jogaplara görä dogry gysga jogap ýazyň (Mysal: Yes, they are. / No, he isn’t.).',
        totalPoints: 4,
        items: [
          {
            id: 'u12-adv-d1',
            prompt: 'Is everybody in your class ready? (Yes)',
            points: 1,
            expectedAnswers: ['Yes, everybody is.', 'Yes, everyone is.', 'Yes, they are.'],
            explanationTk:
              'Soragda "everybody" birlik bolsa-da, jogapda "Yes, everybody is." ýa-da "Yes, they are." dogry kabul edilýär.',
          },
          {
            id: 'u12-adv-d2',
            prompt: 'Are these instructions clear? (No)',
            points: 1,
            expectedAnswers: ["No, they aren't.", 'No, they are not.', "No, they're not."],
            explanationTk:
              '"these instructions" köplük at çalyşma hökmünde "they" bolýar: "No, they aren’t."',
          },
          {
            id: 'u12-adv-d3',
            prompt: 'Is the information about the examination correct? (Yes)',
            points: 1,
            expectedAnswers: ['Yes, it is.'],
            explanationTk:
              '"information" birlik sanalmaýan at bolany üçin "it" çalyşmasy bilen "Yes, it is." ulanylýar.',
          },
          {
            id: 'u12-adv-d4',
            prompt: 'Are your brother and sister at home? (No)',
            points: 1,
            expectedAnswers: ["No, they aren't.", 'No, they are not.', "No, they're not."],
            explanationTk:
              '"your brother and sister" iki adam (köplük) — şonuň üçin "No, they aren’t."',
          },
        ],
      },
      {
        code: 'E',
        title: 'Find and correct the mistakes',
        instructionsTk:
          'Her sözlemde bir grammatiki ýalňyşlyk bar. Ony tapyp, tutuş sözlemi dogry ýazyň.',
        totalPoints: 8,
        items: [
          {
            id: 'u12-adv-e1',
            prompt: 'Neither of these two explanations are completely correct.',
            points: 2,
            expectedAnswers: ['Neither of these two explanations is completely correct.'],
            explanationTk:
              'Resmi grammatikada "Neither of..." birlik işlik talap edýär: "...is completely correct."',
          },
          {
            id: 'u12-adv-e2',
            prompt: 'Why your English teacher is absent today?',
            points: 2,
            expectedAnswers: ['Why is your English teacher absent today?'],
            explanationTk:
              'Sorag sözleminde "is" eýeden ("your English teacher") öňe geçmeli: "Why is your English teacher absent today?"',
          },
          {
            id: 'u12-adv-e3',
            prompt: 'These information are not available to the public.',
            points: 2,
            expectedAnswers: [
              'This information is not available to the public.',
              "This information isn't available to the public.",
            ],
            explanationTk:
              '"information" sanalmaýan birlik atdyr: "These" däl "This", "are" däl "is" bolmaly.',
          },
          {
            id: 'u12-adv-e4',
            prompt: 'My parents and my younger brother is interested in science.',
            points: 2,
            expectedAnswers: ['My parents and my younger brother are interested in science.'],
            explanationTk:
              '"My parents and my younger brother" "and" bilen baglanan köplük eýedir — şonuň üçin "are" gerek.',
          },
        ],
      },
      {
        code: 'F',
        title: 'Translate into English',
        instructionsTk:
          'Aşakdaky sözlemleri iňlis diline grammatik taýdan takyk terjime ediň.',
        totalPoints: 6,
        items: [
          {
            id: 'u12-adv-f1',
            prompt: 'Bu maglumatlar örän möhüm, ýöne olaryň hemmesi dogry däl.',
            points: 2,
            expectedAnswers: [
              'This information is very important, but not all of it is correct.',
              'This information is extremely important, but all of it is not correct.',
              "This information is very important, yet not all of it is true.",
            ],
            explanationTk:
              '"maglumatlar" diýilse-de iňlisçede "information" birlikdir: "This information is very important, but not all of it is correct."',
          },
          {
            id: 'u12-adv-f2',
            prompt: 'Seniň mugallymyň we onuň okuwçylary şu gün uniwersitetde dälmi?',
            points: 2,
            expectedAnswers: [
              "Aren't your teacher and his students at the university today?",
              'Are your teacher and his students not at the university today?',
              "Aren't your teacher and her students at university today?",
            ],
            explanationTk:
              'Iki eýe ("your teacher and his/her students") köplük bolany üçin "Aren’t ... at the university today?" ulanylýar.',
          },
          {
            id: 'u12-adv-f3',
            prompt: 'Bu iki düşündirişiň arasynda esasy tapawut näme we näme üçin ol şeýle möhüm?',
            points: 2,
            expectedAnswers: [
              'What is the main difference between these two explanations, and why is it so important?',
              "What's the main difference between these two explanations and why is it so important?",
            ],
            explanationTk:
              'Iki sorag böleginde-de işlik eýeden öň gelmeli: "What is the main difference ... and why is it so important?"',
          },
        ],
      },
    ],
  },
  {
    id: 'ch-u1-2-beg-1',
    unitId: 'u-1-2',
    unitRange: 'Units 1–2',
    difficulty: 'Beginner',
    testNumber: 1,
    title: 'Beginner Grammar Test №1 — Units 1–2',
    cefrLabel: 'Beginner / A1',
    totalPoints: 24,
    introTk:
      'Iňlis dilinde am / is / are işliklerini ýönekeý sözlemlerde, soraglarda we gysga jogaplarda dogry ulanmak üçin başlangyç barlag synagy.',
    rulesTk: [
      'Her soraga üns bilen serediň we jogaplary özüňiz ýazyň.',
      'Baş harpy we nokat/sorag belgisini dogry goýmaga çalşyň.',
    ],
    createdAt: 1730000101000,
    source: 'starter',
    sections: [
      {
        code: 'A',
        title: 'Choose the correct form',
        instructionsTk: 'Boş ýerlere am, is ýa-da are ýazyň.',
        totalPoints: 5,
        items: [
          {
            id: 'u12-beg-a1',
            prompt: 'I ___ a student from Ashgabat.',
            points: 1,
            expectedAnswers: ['am', "'m"],
            explanationTk: '"I" çalyşmasy bilen hemişe "am" ulanylýar.',
          },
          {
            id: 'u12-beg-a2',
            prompt: 'My sister ___ twenty years old.',
            points: 1,
            expectedAnswers: ['is', "'s"],
            explanationTk: '"My sister" (she) bilen "is" ulanylýar.',
          },
          {
            id: 'u12-beg-a3',
            prompt: 'These books ___ very interesting.',
            points: 1,
            expectedAnswers: ['are'],
            explanationTk: '"These books" köplük bolany üçin "are" gerek.',
          },
          {
            id: 'u12-beg-a4',
            prompt: 'The weather ___ sunny today.',
            points: 1,
            expectedAnswers: ['is', "'s"],
            explanationTk: '"The weather" (it) birlik bolany üçin "is" ulanylýar.',
          },
          {
            id: 'u12-beg-a5',
            prompt: 'We ___ ready for the lesson.',
            points: 1,
            expectedAnswers: ['are', "'re"],
            explanationTk: '"We" bilen "are" ulanylýar.',
          },
        ],
      },
      {
        code: 'B',
        title: 'Write negative forms',
        instructionsTk: 'Berlen sözlemleri ýokluk (negative) görnüşde täzeden ýazyň.',
        totalPoints: 4,
        items: [
          {
            id: 'u12-beg-b1',
            prompt: 'He is tired.',
            points: 1,
            expectedAnswers: ["He isn't tired.", 'He is not tired.', "He's not tired."],
            explanationTk: 'Ýoklukda "is"-den soň "not" goýulýar: "He isn’t tired."',
          },
          {
            id: 'u12-beg-b2',
            prompt: 'They are at home.',
            points: 1,
            expectedAnswers: ["They aren't at home.", 'They are not at home.'],
            explanationTk: '"They aren’t at home." ýa-da "They are not at home."',
          },
          {
            id: 'u12-beg-b3',
            prompt: 'I am hungry.',
            points: 1,
            expectedAnswers: ["I'm not hungry.", 'I am not hungry.'],
            explanationTk: '"I’m not hungry." ýa-da "I am not hungry."',
          },
          {
            id: 'u12-beg-b4',
            prompt: 'This room is cold.',
            points: 1,
            expectedAnswers: ["This room isn't cold.", 'This room is not cold.'],
            explanationTk: '"This room isn’t cold." ýa-da "This room is not cold."',
          },
        ],
      },
      {
        code: 'C',
        title: 'Make questions',
        instructionsTk: 'Sözlerden sorag sözlemi düzüň.',
        totalPoints: 6,
        items: [
          {
            id: 'u12-beg-c1',
            prompt: '(you / at home)',
            points: 2,
            expectedAnswers: ['Are you at home?'],
            explanationTk: 'Soragda "Are" eýeden öňe geçýär: "Are you at home?"',
          },
          {
            id: 'u12-beg-c2',
            prompt: '(your name / Ali)',
            points: 2,
            expectedAnswers: ['Is your name Ali?'],
            explanationTk: '"your name" birlik bolany üçin "Is your name Ali?"',
          },
          {
            id: 'u12-beg-c3',
            prompt: '(where / my keys)',
            points: 2,
            expectedAnswers: ['Where are my keys?'],
            explanationTk: '"my keys" köplük bolany üçin "Where are my keys?"',
          },
        ],
      },
      {
        code: 'D',
        title: 'Write short answers',
        instructionsTk: 'Gysga jogap ýazyň.',
        totalPoints: 3,
        items: [
          {
            id: 'u12-beg-d1',
            prompt: 'Are you tired? (No)',
            points: 1,
            expectedAnswers: ["No, I'm not.", 'No, I am not.'],
            explanationTk: 'Gysga ýokluk jogaby: "No, I’m not."',
          },
          {
            id: 'u12-beg-d2',
            prompt: 'Is your friend a teacher? (Yes)',
            points: 1,
            expectedAnswers: ['Yes, he is.', 'Yes, she is.'],
            explanationTk: 'Tassyklama gysga jogapda gysgaltma bolmaýar: "Yes, he/she is."',
          },
          {
            id: 'u12-beg-d3',
            prompt: 'Are the shops open today? (No)',
            points: 1,
            expectedAnswers: ["No, they aren't.", 'No, they are not.'],
            explanationTk: '"the shops" köplük üçin "No, they aren’t."',
          },
        ],
      },
      {
        code: 'E',
        title: 'Find and correct the mistakes',
        instructionsTk: 'Her sözlemdäki ýalňyşlygy düzedip doly ýazyň.',
        totalPoints: 2,
        items: [
          {
            id: 'u12-beg-e1',
            prompt: 'My parents is in Mary today.',
            points: 1,
            expectedAnswers: ['My parents are in Mary today.'],
            explanationTk: '"My parents" köplük bolany üçin "is" däl, "are" gerek.',
          },
          {
            id: 'u12-beg-e2',
            prompt: 'Where your brother is now?',
            points: 1,
            expectedAnswers: ['Where is your brother now?'],
            explanationTk: 'Soragda "is" eýeden öň gelmeli: "Where is your brother now?"',
          },
        ],
      },
      {
        code: 'F',
        title: 'Translate into English',
        instructionsTk: 'Iňlis diline terjime ediň.',
        totalPoints: 4,
        items: [
          {
            id: 'u12-beg-f1',
            prompt: 'Bu kitap gaty gowy, ýöne ol arzan däl.',
            points: 2,
            expectedAnswers: [
              "This book is very good, but it isn't cheap.",
              'This book is very good, but it is not cheap.',
            ],
            explanationTk: '"This book is very good, but it isn’t cheap."',
          },
          {
            id: 'u12-beg-f2',
            prompt: 'Seniň dostlaryň häzir mekdepdemi?',
            points: 2,
            expectedAnswers: ['Are your friends at school now?'],
            explanationTk: '"Are your friends at school now?"',
          },
        ],
      },
    ],
  },
  {
    id: 'ch-u15-20-int-1',
    unitId: 'u-15-20',
    unitRange: 'Units 15–20',
    difficulty: 'Intermediate',
    testNumber: 1,
    title: 'Intermediate Grammar Test №1 — Units 15–20',
    cefrLabel: 'Intermediate / B1',
    totalPoints: 30,
    introTk:
      'Present Perfect we Past Simple tapawudyny (for/since, already/yet/ever, anyk geçmiş wagty) akademiki derejede barlaýan synag.',
    rulesTk: [
      'Anyk geçmiş wagty (yesterday, in 2020, two years ago) görkezilende Past Simple ulanyň.',
      'Dowamlylyk (for) we başlangyç nokady (since) bilen Present Perfect ulanyň.',
    ],
    createdAt: 1730000102000,
    source: 'starter',
    sections: [
      {
        code: 'A',
        title: 'Choose the correct tense',
        instructionsTk: 'Boş ýerlere dogry işlik görnüşini ýazyň.',
        totalPoints: 6,
        items: [
          {
            id: 'u1520-int-a1',
            prompt: 'I ___ (live) in this city since 2018.',
            points: 1,
            expectedAnswers: ['have lived', "'ve lived", 'have been living'],
            explanationTk: '"since 2018" häzire çenli dowam edýändigi üçin Present Perfect: "have lived".',
          },
          {
            id: 'u1520-int-a2',
            prompt: 'My cousin ___ (move) to Ashgabat three years ago.',
            points: 1,
            expectedAnswers: ['moved'],
            explanationTk: '"three years ago" anyk geçmiş wagty görkezýär: Past Simple ("moved").',
          },
          {
            id: 'u1520-int-a3',
            prompt: 'She ___ (not / finish) her essay yet.',
            points: 1,
            expectedAnswers: ["hasn't finished", 'has not finished'],
            explanationTk: '"yet" bilen Present Perfect ýokluk: "hasn’t finished".',
          },
          {
            id: 'u1520-int-a4',
            prompt: '___ you ever ___ (read) a book in English from start to finish? (iki sözi vergul bilen ýazyň)',
            points: 2,
            expectedAnswers: ['Have, read', 'Have / read', 'have read'],
            explanationTk: 'Tejribe soragynda "Have you ever read...?" ulanylýar.',
          },
          {
            id: 'u1520-int-a5',
            prompt: 'We have known each other ___ nearly ten years.',
            points: 1,
            expectedAnswers: ['for'],
            explanationTk: 'Wagtyň dowamlylygy ("nearly ten years") bilen "for" ulanylýar.',
          },
        ],
      },
      {
        code: 'B',
        title: 'Find and correct the mistakes',
        instructionsTk: 'Her sözlemdäki zaman ýa-da sözsoňy ýalňyşlygyny düzedip ýazyň.',
        totalPoints: 8,
        items: [
          {
            id: 'u1520-int-b1',
            prompt: 'I have seen that documentary last night.',
            points: 2,
            expectedAnswers: ['I saw that documentary last night.'],
            explanationTk: '"last night" bilen Present Perfect däl, Past Simple ("saw") ulanylýar.',
          },
          {
            id: 'u1520-int-b2',
            prompt: 'She works in this laboratory since 2022.',
            points: 2,
            expectedAnswers: [
              'She has worked in this laboratory since 2022.',
              'She has been working in this laboratory since 2022.',
            ],
            explanationTk: '"since 2022" bilen Present Simple däl, Present Perfect gerek.',
          },
          {
            id: 'u1520-int-b3',
            prompt: 'Did you already send the application?',
            points: 2,
            expectedAnswers: ['Have you already sent the application?', 'Have you sent the application yet?'],
            explanationTk: 'Netijä üns berilende "Have you already sent...?" ýa-da "Have you sent ... yet?" ulanylýar.',
          },
          {
            id: 'u1520-int-b4',
            prompt: 'They have been married since five years.',
            points: 2,
            expectedAnswers: ['They have been married for five years.'],
            explanationTk: '"five years" dowamlylyk bolany üçin "since" däl, "for" ulanylýar.',
          },
        ],
      },
      {
        code: 'C',
        title: 'Make questions with How long / When',
        instructionsTk: 'Sözlerden dogry sorag sözlemini düzüň.',
        totalPoints: 6,
        items: [
          {
            id: 'u1520-int-c1',
            prompt: '(how long / you / study / for TOEFL)',
            points: 2,
            expectedAnswers: [
              'How long have you studied for TOEFL?',
              'How long have you been studying for TOEFL?',
            ],
            explanationTk: '"How long have you been studying / studied for TOEFL?"',
          },
          {
            id: 'u1520-int-c2',
            prompt: '(when / your brother / graduate / from university)',
            points: 2,
            expectedAnswers: ['When did your brother graduate from university?'],
            explanationTk: '"When" soragy hemişe Past Simple ("When did...") talap edýär.',
          },
          {
            id: 'u1520-int-c3',
            prompt: '(she / ever / visit / another country)',
            points: 2,
            expectedAnswers: ['Has she ever visited another country?'],
            explanationTk: '"Has she ever visited another country?"',
          },
        ],
      },
      {
        code: 'D',
        title: 'Translate into English',
        instructionsTk: 'Türkmençe sözlemleri iňlisçä takyk terjime ediň.',
        totalPoints: 10,
        items: [
          {
            id: 'u1520-int-d1',
            prompt: 'Men eýýäm bäş sany akademiki makalany okadym.',
            points: 3,
            expectedAnswers: [
              'I have already read five academic articles.',
              "I've already read five academic articles.",
            ],
            explanationTk: '"I have already read five academic articles."',
          },
          {
            id: 'u1520-int-d2',
            prompt: 'Ol geçen hepde mugallymyna hat ýazdy, ýöne heniz jogap almady.',
            points: 4,
            expectedAnswers: [
              "She wrote a letter to her teacher last week, but she hasn't received a reply yet.",
              "He wrote to his teacher last week, but hasn't received an answer yet.",
            ],
            explanationTk: '"geçen hepde" → Past Simple (wrote); "heniz almady" → Present Perfect (hasn’t received ... yet).',
          },
          {
            id: 'u1520-int-d3',
            prompt: 'Siz näçe wagtdan bäri şu taslamanyň üstünde işleýärsiňiz?',
            points: 3,
            expectedAnswers: [
              'How long have you been working on this project?',
              'How long have you worked on this project?',
            ],
            explanationTk: '"How long have you been working on this project?"',
          },
        ],
      },
    ],
  },
];
