import { Toefl2026TaskType, ToeflSectionSkill, ToeflTaskQuestion } from '../types';

export interface ToeflTaskMeta {
  type: Toefl2026TaskType;
  section: ToeflSectionSkill;
  labelEn: string;
  labelTk: string;
  labelRu: string;
  descTk: string;
  descRu: string;
  descEn: string;
}

export const TOEFL_2026_TASK_CATALOG: ToeflTaskMeta[] = [
  // Reading
  {
    type: 'complete_words',
    section: 'reading',
    labelEn: 'Complete the Words',
    labelTk: 'Sözleri tamamla',
    labelRu: 'Дополни слова',
    descTk: 'Gysga akademiki abzasda ýarym berlen sözleri dogry tamamlaň.',
    descRu: 'Завершите неполные слова в коротком академическом тексте.',
    descEn: 'Complete partially masked words inside a short reading paragraph.',
  },
  {
    type: 'read_daily_life',
    section: 'reading',
    labelEn: 'Read in Daily Life',
    labelTk: 'Gündelik durmuşda okamak',
    labelRu: 'Чтение в повседневной жизни',
    descTk: 'Bildirişler, e-poçtalar we kampus habarnamalary boýunça soraglar.',
    descRu: 'Вопросы по объявлениям, письмам и сообщениям кампуса.',
    descEn: 'Comprehension questions on notices, emails, and campus flyers.',
  },
  {
    type: 'academic_passage',
    section: 'reading',
    labelEn: 'Academic Passage',
    labelTk: 'Akademiki tekst',
    labelRu: 'Академический текст',
    descTk: 'Ylmy we uniwersitet tekstlerinden esasy pikir, sebäp we netije çykarmak.',
    descRu: 'Главная мысль, детали и выводы по академическим статьям.',
    descEn: 'Main idea, inference, and detail analysis on university passages.',
  },
  // Listening
  {
    type: 'choose_response',
    section: 'listening',
    labelEn: 'Choose a Response',
    labelTk: 'Dogry jogap saýla',
    labelRu: 'Выбери ответную реплику',
    descTk: 'Gysga sözlemi diňläň we iň tebigy jogap sözlemini saýlaň.',
    descRu: 'Прослушайте реплику и выберите наиболее естественный ответ.',
    descEn: 'Listen to one spoken prompt and pick the most natural reply.',
  },
  {
    type: 'conversation',
    section: 'listening',
    labelEn: 'Conversation',
    labelTk: 'Söhbetdeşlik',
    labelRu: 'Диалог',
    descTk: 'Iki adamyň kampus ýa-da okuw baradaky söhbetdeşligini diňläp jogap beriň.',
    descRu: 'Прослушайте диалог студентов или преподавателей и ответьте на вопросы.',
    descEn: 'Listen to a two-person campus or academic conversation.',
  },
  {
    type: 'announcement',
    section: 'listening',
    labelEn: 'Announcement',
    labelTk: 'Bildiriş',
    labelRu: 'Объявление',
    descTk: 'Uniwersitet kitaphanasy, syýahat ýa-da sapak tertibi barada gysga bildiriş.',
    descRu: 'Короткое объявление в университете или на мероприятии.',
    descEn: 'Short spoken announcement about schedules, venues, or rules.',
  },
  {
    type: 'academic_talk',
    section: 'listening',
    labelEn: 'Academic Talk',
    labelTk: 'Akademiki leksiýa',
    labelRu: 'Академическая лекция',
    descTk: 'Professoryň gysga leksiýasyny diňläp esasy ylmy pikiri anyklaň.',
    descRu: 'Прослушайте мини-лекцию профессора и ответьте на вопросы.',
    descEn: 'Short professor talk testing key concepts and examples.',
  },
  // Writing
  {
    type: 'build_sentence',
    section: 'writing',
    labelEn: 'Build a Sentence',
    labelTk: 'Sözlem düz',
    labelRu: 'Составь предложение',
    descTk: 'Berlen sözlerden grammatik taýdan dogry iňlis sözlemini düzüň.',
    descRu: 'Соберите грамматически верное предложение из предложенных слов.',
    descEn: 'Order or assemble provided words into a natural grammatical sentence.',
  },
  {
    type: 'write_email',
    section: 'writing',
    labelEn: 'Write an Email',
    labelTk: 'E-poçta ýaz',
    labelRu: 'Напиши письмо',
    descTk: 'Berlen ýagdaý boýunça resmi ýa-da ýarym resmi e-poçta ýazyň.',
    descRu: 'Напишите чёткое письмо по заданной академической или деловой ситуации.',
    descEn: 'Compose a clear, polite email addressing specific prompt bullet points.',
  },
  {
    type: 'academic_discussion',
    section: 'writing',
    labelEn: 'Academic Discussion',
    labelTk: 'Akademiki çekişme',
    labelRu: 'Академическая дискуссия',
    descTk: 'Professoryň soragyna we beýleki talyplaryň pikirine öz esasly jogabyňyzy goşuň.',
    descRu: 'Добавьте аргументированный пост в учебное обсуждение.',
    descEn: 'Write a well-supported contribution to an online class discussion.',
  },
  // Speaking
  {
    type: 'listen_repeat',
    section: 'speaking',
    labelEn: 'Listen and Repeat',
    labelTk: 'Diňle we gaýtala',
    labelRu: 'Слушай и повторяй',
    descTk: 'Eşidilen akademiki ýa-da kampus sözlemini takyk we tebigy gaýtalaň.',
    descRu: 'Прослушайте фразу и чётко повторите её с правильным ритмом.',
    descEn: 'Hear a spoken prompt and repeat it clearly with accurate rhythm.',
  },
  {
    type: 'take_interview',
    section: 'speaking',
    labelEn: 'Take an Interview',
    labelTk: 'Söhbetdeşlige gatnaş',
    labelRu: 'Пройди интервью',
    descTk: 'Soraga 3–5 sözlemli doly we yzygiderli jogap beriň.',
    descRu: 'Дайте развёрнутый и связный устный ответ на вопрос интервью.',
    descEn: 'Answer an interviewer question clearly with reasons and examples.',
  },
];

export const TOEFL_2026_STARTER_QUESTIONS: ToeflTaskQuestion[] = [
  // READING
  {
    id: 't26-r-1',
    section: 'reading',
    taskType: 'complete_words',
    title: 'Urban Microclimates (Complete the Words)',
    passageText:
      'Large cities often absorb more solar heat than nearby rural areas. As a result, urban planners are plant___ more street trees to lower afternoon temperatures and reduce energy demand.',
    prompt: 'Which completed word fits "plant___" accurately in context?',
    options: ['planted', 'planting', 'planter', 'plants'],
    correctIndex: 1,
    explanationTk: '"are + -ing" (Present Continuous) görnüşi häzirki dowam edýän işi görkezýär: "are planting".',
    explanationRu: 'После "are" для описания текущего действия нужен глагол с -ing: "are planting".',
    explanationEn: '"are planting" forms the present continuous tense matching the ongoing action.',
  },
  {
    id: 't26-r-2',
    section: 'reading',
    taskType: 'read_daily_life',
    title: 'University Library Maintenance Notice',
    passageText:
      'Notice: The North Wing Study Hall will close at 6:00 PM this Thursday for electrical upgrades. Quiet study tables remain open 24 hours on the second floor of the Main Building. Laptops may be borrowed until 9:00 PM at the front desk.',
    prompt: 'Where can a student study after 8:00 PM on Thursday?',
    options: [
      'In the North Wing Study Hall',
      'At the front desk laptop bar',
      'On the second floor of the Main Building',
      'Nowhere, because the whole library closes at 6:00 PM',
    ],
    correctIndex: 2,
    explanationTk: 'Bildirişde Esasy binanyň ikinji gatynyň 24 sagat açykdygy görkezilen.',
    explanationRu: 'В объявлении сказано, что второй этаж главного здания открыт круглосуточно.',
    explanationEn: 'The notice states quiet study tables on the second floor of the Main Building remain open 24 hours.',
  },
  {
    id: 't26-r-3',
    section: 'reading',
    taskType: 'academic_passage',
    title: 'Bioluminescent Deep-Sea Communication',
    passageText:
      'Below two hundred meters, sunlight fades almost completely. Many deep-sea organisms produce their own light through chemical reactions known as bioluminescence. While predators sometimes use glowing lures to attract prey, the majority of marine species flash brief signals primarily to startle attackers or locate potential mates in total darkness.',
    prompt: 'According to the passage, why do most marine species use bioluminescence?',
    options: [
      'To warm the surrounding cold water',
      'To deter predators or find mates',
      'To replace photosynthesis at the surface',
      'To navigate toward coastal reefs',
    ],
    correctIndex: 1,
    explanationTk: 'Tekstde deňiz görnüşleriniň köpüsiniň hüjümçileri gorkuzmak (startle attackers) ýa-da jübüt tapmak üçin ýagtylyk çykarýandygy aýdylýar.',
    explanationRu: 'В тексте указано, что большинство морских видов используют свет, чтобы отпугивать хищников или находить партнёров.',
    explanationEn: 'The passage notes most marine species flash signals primarily to startle attackers or locate mates.',
  },
  {
    id: 't26-r-4',
    section: 'reading',
    taskType: 'academic_passage',
    title: 'Early Polynesians and Wayfinding',
    passageText:
      'Long before magnetic compasses reached the Pacific, Polynesian navigators crossed thousands of kilometers of open ocean in double-hulled canoes. By memorizing star paths, reading ocean swell patterns, and observing seabird flight directions at dawn and dusk, wayfinders located distant islands with remarkable precision.',
    prompt: 'What can be inferred about Polynesian navigators from the passage?',
    options: [
      'They relied exclusively on coastal landmarks.',
      'They combined multiple natural cues into a systematic method.',
      'They waited for European instruments before sailing far.',
      'They only traveled during calm winter months.',
    ],
    correctIndex: 1,
    explanationTk: 'Ýyldyzlary, tolkunlary we guşlaryň ugruny bilelikde ulanmaklary olaryň tebigy alamatlary ulgamlaýyn ulanandygyny görkezýär.',
    explanationRu: 'Сочетание звёзд, течений и полёта птиц показывает системное использование природных ориентиров.',
    explanationEn: 'Using stars, swells, and birds together demonstrates a systematic reliance on multiple natural cues.',
  },
  // LISTENING
  {
    id: 't26-l-1',
    section: 'listening',
    taskType: 'choose_response',
    title: 'Quick Campus Question',
    audioScript: 'Excuse me, do you know if the registration office is still open for schedule changes?',
    prompt: 'Choose the most natural response to what you just heard.',
    options: [
      'Yes, it stays open until five o’clock on Fridays.',
      'I registered for three science classes last semester.',
      'The office chair was moved near the window.',
      'No, I prefer studying in the morning.',
    ],
    correctIndex: 0,
    explanationTk: 'Sorag ofisiň henizem açykdygyny soraýar, şonuň üçin sagat 17:00-a çenli açykdygyny aýdýan jogap iň dogrusy.',
    explanationRu: 'Собеседник спрашивает, открыт ли офис, поэтому логичный ответ — указать время работы.',
    explanationEn: 'Option A directly answers whether the registration office is currently open.',
  },
  {
    id: 't26-l-2',
    section: 'listening',
    taskType: 'conversation',
    title: 'Lab Partner Discussion',
    audioScript:
      'Woman: Hey Liam, did Professor Chen approve our updated chemistry proposal? Man: She liked our hypothesis, though she asked us to cut the sample size in half so we can finish measurements before next Tuesday.',
    prompt: 'Why did Professor Chen ask the students to reduce their sample size?',
    options: [
      'The laboratory ran out of glassware.',
      'Their original hypothesis was incorrect.',
      'To make sure they complete measurements on time.',
      'Because another team already tested those samples.',
    ],
    correctIndex: 2,
    explanationTk: 'Professor geljek sişenbeden öň ölçegleri tamamlap bilmekleri üçin mysal sanyny azaltmagy haýyş etdi.',
    explanationRu: 'Профессор попросила уменьшить выборку, чтобы студенты успели закончить измерения до вторника.',
    explanationEn: 'She asked them to halve the sample size so measurements finish before next Tuesday.',
  },
  {
    id: 't26-l-3',
    section: 'listening',
    taskType: 'announcement',
    title: 'Museum Audio Guide Update',
    audioScript:
      'Attention visitors: The Ancient Ceramics Gallery on Level Two is hosting a live restoration demonstration in fifteen minutes. Free printed brochures are available at the information desk near the south entrance.',
    prompt: 'Where can visitors pick up free printed brochures?',
    options: [
      'Inside the restoration studio',
      'At the information desk by the south entrance',
      'On Level Three beside the cafe',
      'From the security guard at the north gate',
    ],
    correctIndex: 1,
    explanationTk: 'Bildirişde mugt broşýuralaryň günorta girelgäniň ýanyndaky maglumat stolundadygy aýdylýar.',
    explanationRu: 'В объявлении указано, что брошюры лежат на стойке информации у южного входа.',
    explanationEn: 'Printed brochures are available at the information desk near the south entrance.',
  },
  {
    id: 't26-l-4',
    section: 'listening',
    taskType: 'academic_talk',
    title: 'Cognitive Psychology: Spacing Effect',
    audioScript:
      'In today’s lecture, let us examine why cramming fails compared to spaced repetition. When learners revisit vocabulary across several days, the brain must work slightly harder to retrieve each memory trace. That retrieval effort strengthens neural pathways and dramatically improves long-term recall.',
    prompt: 'According to the lecturer, why does spaced repetition improve long-term memory?',
    options: [
      'It reduces total study time to under two minutes.',
      'The effort of retrieving memories strengthens neural connections.',
      'Cramming prevents the brain from sleeping deeply.',
      'Students only need to read words once without testing.',
    ],
    correctIndex: 1,
    explanationTk: 'Lektor ýatdan çykarmazlyk üçin biraz güýç sarp edip ýada salmagyň nerw baglanyşyklaryny güýçlendirýändigini düşündirýär.',
    explanationRu: 'Лектор объясняет, что усилие при извлечении информации из памяти укрепляет нейронные связи.',
    explanationEn: 'The mental effort required to retrieve each memory trace strengthens neural pathways.',
  },
  // WRITING
  {
    id: 't26-w-1',
    section: 'writing',
    taskType: 'build_sentence',
    title: 'Academic Clause Ordering',
    prompt:
      'Arrange into one grammatical English sentence: [despite / the / heavy / rain / the / outdoor / concert / continued / on / schedule]',
    expectedText: 'Despite the heavy rain, the outdoor concert continued on schedule.',
    hint: 'Start with "Despite the heavy rain,"',
    explanationTk: '"Despite + at söz düzümi" (garamazdan) gurluşyndan soň otur goýlup, esasy sözlem gelýär.',
    explanationRu: 'После оборота с "Despite" ставится запятая, затем следует основная часть предложения.',
    explanationEn: 'Start with the prepositional phrase "Despite the heavy rain," followed by the main clause.',
  },
  {
    id: 't26-w-2',
    section: 'writing',
    taskType: 'write_email',
    title: 'Reschedule Academic Advising Appointment',
    prompt:
      'Write a polite 40–90 word email to Dr. Patel asking to move your Tuesday advising meeting to Thursday afternoon because you have a conflicting biology lab. Propose two available times and thank her.',
    expectedText:
      'Dear Dr. Patel, I hope you are well. Unfortunately, my biology laboratory session conflicts with our Tuesday advising meeting. Could we reschedule for Thursday afternoon? I am available at 2:00 PM or 3:30 PM. Thank you very much for your understanding. Best regards, Maya.',
    hint: 'Include greeting, clear reason, two time options, polite closing.',
    explanationTk: 'Resmi e-poçtada salamlaşma, sebäbi gysga düşündirmek, iki wagt teklibi we minnetdarlyk bolmalydyr.',
    explanationRu: 'В вежливом письме нужны приветствие, причина переноса, два варианта времени и благодарность.',
    explanationEn: 'A strong email states the conflict politely, offers two concrete slots, and thanks the advisor.',
  },
  {
    id: 't26-w-3',
    section: 'writing',
    taskType: 'academic_discussion',
    title: 'AI Tools in University Research',
    prompt:
      'Professor: Should universities allow students to use AI grammar assistants on first drafts? Write 60–120 words giving your opinion with one clear reason and a concrete example.',
    expectedText:
      'I believe universities should allow AI grammar assistants on first drafts as long as students write their own ideas. Used responsibly, these tools act like a tutor that highlights awkward phrasing and repeated errors, helping learners improve faster. For example, seeing why a preposition or article changed teaches the rule far better than waiting two weeks for grading.',
    hint: 'State your stance clearly, support it with a reason, and add a real example.',
    explanationTk: 'Akademiki çekişmede öz pikiriňi aýdyň beýan etmek, esaslandyrmak we anyk mysal getirmek esasy talapdyr.',
    explanationRu: 'В академической дискуссии важно чётко выразить позицию, аргумент и конкретный пример.',
    explanationEn: 'State a clear position, explain your reasoning, and give a specific illustrative example.',
  },
  // SPEAKING
  {
    id: 't26-s-1',
    section: 'speaking',
    taskType: 'listen_repeat',
    title: 'Campus Tour Sentence',
    audioScript:
      'Welcome to the engineering library, where students collaborate on group design projects every afternoon.',
    prompt: 'Listen carefully and repeat the sentence aloud with clear word stress.',
    expectedText:
      'Welcome to the engineering library, where students collaborate on group design projects every afternoon.',
    explanationTk: '"engineering", "collaborate" we "design projects" sözleriniň urgusyny dogry aýtmagy ünsde saklaň.',
    explanationRu: 'Обратите внимание на ударения в словах engineering, collaborate и ритм паузы после запятой.',
    explanationEn: 'Keep clear stress on "engineering" and "collaborate" with a brief pause at the comma.',
  },
  {
    id: 't26-s-2',
    section: 'speaking',
    taskType: 'take_interview',
    title: 'TOEFL Speaking Interview: Study Habits',
    audioScript:
      'Some students prefer studying alone in a quiet room, while others prefer studying in a small group. Which do you prefer, and why?',
    prompt:
      'Answer in 3–5 clear spoken (or typed) sentences giving your preference and a specific reason or example.',
    expectedText:
      'I prefer studying alone in a quiet room first so I can concentrate deeply on new material. Once I understand the main concepts, reviewing with one or two classmates helps me test what I actually remember. Combining focused solo study with short group discussion works best for me.',
    explanationTk: 'Söhbetdeşlikde ilki saýlawyňyzy aýdyň, soň iki sebäp ýa-da mysal bilen berkidiň.',
    explanationRu: 'В интервью сначала назовите выбор, затем приведите 1–2 причины и пример.',
    explanationEn: 'State your preference right away, then back it up with a reason and concrete example.',
  },
];

export function scoreToToeflBand(pct: number): number {
  const clamped = Math.max(0, Math.min(100, pct));
  // Maps 0-100% into 1.0 - 6.0 in 0.5 increments
  const raw = 1.0 + (clamped / 100) * 5.0;
  return Math.round(raw * 2) / 2;
}

export function toeflBandToCefr(band: number): 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' {
  if (band >= 5.75) return 'C2';
  if (band >= 5.0) return 'C1';
  if (band >= 4.0) return 'B2';
  if (band >= 3.0) return 'B1';
  if (band >= 2.0) return 'A2';
  return 'A1';
}
