import { AppLanguage } from '../types';

export interface TranslationsShape {
  nav: {
    home: string;
    vocabulary: string;
    grammar: string;
    listening: string;
    speaking: string;
    reader: string;
    writing: string;
    games: string;
    exams: string;
    tasks: string;
    stats: string;
    lightTheme: string;
    darkTheme: string;
    toLightAria: string;
    toDarkAria: string;
    mainNavAria: string;
    mobileNavAria: string;
  };
  topbar: {
    onlineMode: string;
    offlineMode: string;
    today: string;
    total: string;
    jsonSync: string;
    langLabel: string;
    meaningLangLabel: string;
    meaningOptTk: string;
    meaningOptRu: string;
    meaningOptEn: string;
    installApp: string;
    installIOS: string;
    installModalTitle: string;
    installModalSub: string;
    installNowBtn: string;
    installReadyHint: string;
    installOfflineCacheLabel: string;
    installAndroidTab: string;
    installIOSTab: string;
    installDesktopTab: string;
    androidStep1: string;
    androidStep2: string;
    androidStep3: string;
    desktopStep1: string;
    desktopStep2: string;
    desktopStep3: string;
    iosGuideTitle: string;
    iosStep1: string;
    iosStep2: string;
    iosStep3: string;
    close: string;
    ollamaReady: string;
    ollamaSetup: string;
    oneClickOfflineBtn: string;
  };
  vocab: {
    title: string;
    subtitle: string;
    switchOnline: string;
    switchManual: string;
    openSync: string;
    wordPlaceholder: string;
    contextPlaceholder: string;
    saveWord: string;
    addAndTranslate: string;
    analyzing: string;
    manualTranslationPlaceholder: string;
    manualRuPlaceholder: string;
    manualEnPlaceholder: string;
    manualTranscriptionPlaceholder: string;
    levelPrefix: string;
    manualExampleEnPlaceholder: string;
    manualExampleTkPlaceholder: string;
    searchPlaceholder: string;
    unknownTab: string;
    knownTab: string;
    allTab: string;
    allLevels: string;
    emptyListTitle: string;
    emptyListSub: string;
    knownBadge: string;
    unknownBadge: string;
    knownWordLabel: string;
    unknownWordLabel: string;
    correctWrongLabel: string;
    pronunciationLabel: string;
    listen: string;
    slowListen: string;
    translationHeading: string;
    otherMeaningsLabel: string;
    pronunciationNoteLabel: string;
    examplesHeading: string;
    noExamples: string;
    markKnown: string;
    markUnknown: string;
    edit: string;
    jsonCopy: string;
    jsonCopied: string;
    jsonDownload: string;
    delete: string;
    selectPrompt: string;
    editHeading: string;
    cancel: string;
    englishWordLabel: string;
    partOfSpeechLabel: string;
    cefrLevelLabel: string;
    primaryTranslationLabel: string;
    russianTranslationLabel: string;
    englishDefinitionLabel: string;
    otherMeaningsInputLabel: string;
    ipaLabel: string;
    phoneticLabel: string;
    noteLabel: string;
    examplesSectionLabel: string;
    addExampleBtn: string;
    examplePrefix: string;
    remove: string;
    saveChanges: string;
    errEmptyManual: string;
    errEmptyEdit: string;
    errOfflineAdd: string;
    syncingTranslations: string;
    translateMissingBtn: string;
    visualHeading: string;
    visualHint: string;
    uploadImageBtn: string;
    generateImageBtn: string;
    resetImageBtn: string;
    fetchMissingImagesBtn: string;
    fetchingImagesBtn: string;
    imageFallbackOfflineNote: string;
  };
  reader: {
    title: string;
    subtitle: string;
    backToReader: string;
    addNewBtn: string;
    composerTitle: string;
    onlineBadge: string;
    offlineBadge: string;
    pdfUploadLabel: string;
    pdfPagesInfo: string;
    pdfDefaultInfo: string;
    pdfReading: string;
    pdfChooseOther: string;
    pdfChoose: string;
    pageFrom: string;
    pageTo: string;
    extractPages: string;
    extracting: string;
    titlePlaceholder: string;
    textPlaceholder: string;
    autoAddLabel: string;
    cancel: string;
    analyzeSubmit: string;
    offlineSubmit: string;
    analyzingText: string;
    sentencesCount: string;
    hoverHint: string;
    stopAll: string;
    readAll: string;
    speedNormal: string;
    speedSlow: string;
    sentenceTranslationToggle: string;
    fillMissing: string;
    fillingMissing: string;
    addAllNewWords: string;
    addingBatch: string;
    searchPlaceholder: string;
    searchNoResults: string;
    clearSearch: string;
    fullTranslationHeading: string;
    copyTextJson: string;
    copiedTextJson: string;
    downloadJson: string;
    deleteText: string;
    inspectorTitle: string;
    surfaceForm: string;
    translationLabel: string;
    readingGuideLabel: string;
    notFoundOnline: string;
    notFoundOffline: string;
    contextSentenceLabel: string;
    alreadyInKnown: string;
    alreadyInUnknown: string;
    alreadyPrefix: string;
    alreadySuffix: string;
    addToUnknownBtn: string;
    enriching: string;
    emptyInspector1: string;
    emptyInspector2: string;
    hoverNoTranslation: string;
    sentencesShowing: string;
    autoLevelLabel: string;
    noTextsForLevel: string;
    comprehensionHeading: string;
    checkQuizBtn: string;
    resetQuizBtn: string;
  };
  listening: {
    title: string;
    subtitle: string;
    playBtn: string;
    stopBtn: string;
    prevBtn: string;
    nextBtn: string;
    speedLabel: string;
    showTranscript: string;
    hideTranscript: string;
    showTranslation: string;
    hideTranslation: string;
    questionsHeading: string;
    checkAnswersBtn: string;
    retryBtn: string;
    generateTitle: string;
    topicPlaceholder: string;
    generateBtn: string;
    generating: string;
    offlineGenHint: string;
    scoreLabel: string;
    monologue: string;
    dialogue: string;
    emptyTracks: string;
  };
  speaking: {
    title: string;
    subtitle: string;
    modePrompts: string;
    modeVocab: string;
    listenRefBtn: string;
    slowRefBtn: string;
    startRecBtn: string;
    stopRecBtn: string;
    playMyVoiceBtn: string;
    stopMyVoiceBtn: string;
    recognizedLabel: string;
    accuracyLabel: string;
    pronunciationTipLabel: string;
    getAiFeedbackBtn: string;
    analyzingFeedback: string;
    noMicWarning: string;
    noSttNote: string;
    recordingActive: string;
    clearRecordingBtn: string;
    wordMatchHeading: string;
    manualSpokenPlaceholder: string;
  };
  writing: {
    title: string;
    subtitle: string;
    modeSentence: string;
    modeEssay: string;
    targetWordsLabel: string;
    wordCountLabel: string;
    minWordsLabel: string;
    draftPlaceholder: string;
    checkWritingBtn: string;
    checking: string;
    sampleToggle: string;
    correctedHeading: string;
    feedbackHeading: string;
    scoreLabel: string;
    historyHeading: string;
    emptyHistory: string;
    clearBtn: string;
  };
  exams: {
    title: string;
    subtitle: string;
    placementBadge: string;
    passRuleLabel: string;
    generateExamBtn: string;
    generatingExam: string;
    submitExamBtn: string;
    retakeExamBtn: string;
    listenAudioBtn: string;
    skillLabels: {
      vocab: string;
      grammar: string;
      reading: string;
      listening: string;
    };
    passedBadge: string;
    retryNeededBadge: string;
    recommendedLevelLabel: string;
    historyHeading: string;
    emptyHistory: string;
    offlineGenHint: string;
  };
  games: {
    title: string;
    subtitle: string;
    generateOnlineBtn: string;
    scopePrompt: string;
    unknownWords: string;
    knownWords: string;
    allWords: string;
    levelLabel: string;
    allLabel: string;
    questionLimitLabel: string;
    customLimitPlaceholder: string;
    startBtn: string;
    backToGames: string;
    questionCounter: string;
    resultLabel: string;
    playAgain: string;
    promotedTitle: string;
    demotedTitle: string;
    detailedResultsTitle: string;
    questionPrefix: string;
    correct: string;
    wrong: string;
    yourAnswer: string;
    correctAnswer: string;
    explanationLabel: string;
    checkBtn: string;
    checkingBtn: string;
    nextQuestionEnter: string;
    seeResultsEnter: string;
    listenBtn: string;
    wordBuilderTitle: string;
    wordBuilderSub: string;
    wordBuilderDesc: string;
    wordBuilderPlaceholder: string;
    wordBuilderNoHintNote: string;
    recallSentenceLabel: string;
    sentenceTranslateTitle: string;
    sentenceTranslateSub: string;
    sentenceTranslateDesc: string;
    sentenceTranslatePlaceholder: string;
    grammarBlankTitle: string;
    grammarBlankSub: string;
    grammarBlankDesc: string;
    grammarBlankPlaceholder: string;
    multipleChoiceTitle: string;
    multipleChoiceSub: string;
    multipleChoiceDesc: string;
    dictationTitle: string;
    dictationSub: string;
    dictationDesc: string;
    matchingPairsTitle: string;
    matchingPairsSub: string;
    matchingPairsDesc: string;
    matchingInstruction: string;
    repeatUntilMasteredLabel: string;
    repeatUntilMasteredHint: string;
    retryPassBadge: string;
    repeatMissedEnter: string;
    mastered100Badge: string;
    firstTryScoreLabel: string;
    passLabel: string;
    dictationModeWords: string;
    dictationModePassages: string;
    dictationSpeedLabel: string;
    dictationRewind: string;
    dictationRepeat: string;
    dictationForward: string;
    dictationPlayAll: string;
    dictationPause: string;
    dictationAutoNext: string;
    dictationChunkLabel: string;
    dictationInputPlaceholder: string;
    dictationGradeBtn: string;
    dictationGradeTitle: string;
    dictationExactWords: string;
    dictationWrongWords: string;
    dictationMissingWords: string;
    dictationExtraWords: string;
    dictationNextPassage: string;
    dictationDiffLegend: string;
    dictationHintMeaning: string;
    dictationEmptyWarn: string;
    hintPrefix: string;
    writeMissingPrompt: string;
    translatePrompt: string;
    gamePromptLangLabel: string;
  };
  tasks: {
    title: string;
    subtitle: string;
    todayLabel: string;
    stageProgressLabel: string;
    passedCountLabel: string;
    completedDaysLabel: string;
    passRuleBanner: string;
    lockedLabel: string;
    passedLabel: string;
    activeLabel: string;
    retryNeededLabel: string;
    stagePrefix: string;
    startTaskTest: string;
    retakeTaskTest: string;
    bestScoreLabel: string;
    attemptsLabel: string;
    vocabTag: string;
    grammarTag: string;
    dictationTag: string;
    weakTopicsTitle: string;
    weakTopicsSub: string;
    noWeakTopics: string;
    accuracyLabel: string;
    drillTopicBtn: string;
    needsAttentionBadge: string;
    strongBadge: string;
    testHeaderBack: string;
    submitTaskTest: string;
    testResultPassedTitle: string;
    testResultFailedTitle: string;
    testResultPassedDesc: string;
    testResultFailedDesc: string;
    nextUnlockedBtn: string;
    retakeNowBtn: string;
    backToPlanBtn: string;
    questionPrefix: string;
    placeholderAnswer: string;
    generateDailyBtn: string;
    generatingDaily: string;
  };
  stats: {
    title: string;
    subtitle: string;
    testKnowledgeBtn: string;
    knownKpi: string;
    knownSubPrefix: string;
    knownSubSuffix: string;
    unknownKpi: string;
    unknownSub: string;
    addedTodayKpi: string;
    totalWordsSub: string;
    studyTimeKpi: string;
    totalStudySub: string;
    accuracyKpi: string;
    cefrBreakdownTitle: string;
    knownOverTotal: string;
    grammarToeflTitle: string;
    grammarToeflSub: string;
    highestToefl: string;
    goToExamsBtn: string;
    weakTopicsTitle: string;
    weakTopicsSub: string;
    weakTopicsEmpty: string;
    practiceWeakBtn: string;
    heatmapTitle: string;
    heatmapSub: string;
    streakLabel: string;
    daysUnit: string;
    lessLabel: string;
    moreLabel: string;
    hoverPrompt: string;
    activeDaysLabel: string;
    todayLabel: string;
    addedTodayHeader: string;
    addedOnDateSuffix: string;
    copyDayJson: string;
    copiedDayJson: string;
    downloadJson: string;
    noWordsDay: string;
    masteryProgressTitle: string;
    knownWordLabel: string;
    unknownWordLabel: string;
    unknownTableTitle: string;
    knownTableTitle: string;
    searchWordsPlaceholder: string;
    noMatchingWords: string;
    colEnglishWord: string;
    colLevel: string;
    colMeaning: string;
    colCorrectWrong: string;
    colAudio: string;
    recentTestsTitle: string;
    noTestsYet: string;
    demotedPrefix: string;
    daySearchPlaceholder: string;
    passedLabel: string;
    retakeLabel: string;
    notTakenLabel: string;
    skillsOverviewTitle: string;
    skillsOverviewSub: string;
    mistakeJournalTitle: string;
    mistakeJournalSub: string;
    mistakeFilterAll: string;
    mistakeEmpty: string;
    clearAllMistakesBtn: string;
    yourAnswerLabel: string;
    expectedAnswerLabel: string;
    coachTitle: string;
    coachSub: string;
    askAiCoachBtn: string;
    askingAiCoach: string;
    coachAiBadge: string;
    coachOfflineBadge: string;
    coachRecsTitle: string;
    coachPatternsTitle: string;
    skillVocab: string;
    skillGrammar: string;
    skillListening: string;
    skillSpeaking: string;
    skillReading: string;
    skillWriting: string;
    skillGames: string;
    skillExams: string;
    skillTasks: string;
  };
  sync: {
    title: string;
    subtitle: string;
    importTitle: string;
    pasteOrJson: string;
    dropTitle: string;
    dropSub: string;
    pasteLabel: string;
    pasteFromClipboard: string;
    pastePlaceholder: string;
    autoClearHint: string;
    acceptBtn: string;
    exportTitle: string;
    exportSub: string;
    unknownBoxTitle: string;
    unknownBoxSub: string;
    latestTextPrefix: string;
    latestTextSub: string;
    grammarBoxTitle: string;
    grammarBoxSub: string;
    fullBundleTitle: string;
    fullBundleSub: string;
    copyJson: string;
    copied: string;
    copyTextJson: string;
    copyGrammarJson: string;
    copyAllJson: string;
    downloadJson: string;
    prepareAllBtn: string;
    preparingAll: string;
    multilangReadyBadge: string;
    multilangMissingHint: string;
    allWordsBoxTitle: string;
    allWordsBoxSub: string;
    readerBoxTitle: string;
    readerBoxSub: string;
    downloadAllTexts: string;
    downloadLatestText: string;
    copyAllTexts: string;
    guideTitle: string;
    method1Title: string;
    method1Intro: string;
    method1Step1: string;
    method1Step2: string;
    method1Step3: string;
    method2Title: string;
    method2Step1: string;
    method2Step2: string;
    method2Step3: string;
    oneClickHeroTitle: string;
    oneClickHeroSub: string;
    oneClickDownloadBtn: string;
    oneClickPreparing: string;
    oneClickImagesProgress: string;
    includeImagesToggle: string;
    importModeLabel: string;
    importModeMerge: string;
    importModeMirror: string;
    importModeMergeHint: string;
    importModeMirrorHint: string;
    ollamaCardTitle: string;
    ollamaCardSub: string;
    ollamaEnableLabel: string;
    ollamaUrlLabel: string;
    ollamaModelLabel: string;
    ollamaTestBtn: string;
    ollamaTesting: string;
    ollamaProviderLabel: string;
    ollamaModeAuto: string;
    ollamaModeOllama: string;
    ollamaModeGemini: string;
    ollamaCorsNote: string;
    missingImagesCountLabel: string;
  };
  grammar: {
    title: string;
    subtitle: string;
    unitsTab: string;
    challengesTab: string;
    examsTab: string;
    verifiedLevelPrefix: string;
    toeflGoalSuffix: string;
    highestToeflPrefix: string;
    retakeWarningTitle: string;
    retakeBtn: string;
    passedNoticeTitle: string;
    allLevels: string;
    markLearned: string;
    learnedBadge: string;
    formulaLabel: string;
    rulesLabel: string;
    examplesLabel: string;
    exercisesHeading: string;
    checkBtn: string;
    answerPlaceholder: string;
    correctLabel: string;
    wrongLabel: string;
    goToChallengesBtn: string;
    generateExtraBtn: string;
  };
}

const TK: TranslationsShape = {
  nav: {
    home: 'Baş sahypa',
    vocabulary: 'Sözlerim',
    grammar: 'Grammatika',
    listening: 'Diňlemek',
    speaking: 'Geplemek',
    reader: 'Okamak',
    writing: 'Ýazmak',
    games: 'Oýunlar',
    exams: 'Synaglar',
    tasks: 'Ýumuşlar',
    stats: 'Statistika',
    lightTheme: 'Ak tema',
    darkTheme: 'Gara tema',
    toLightAria: 'Ak tema geç',
    toDarkAria: 'Gara tema geç',
    mainNavAria: 'Esasy bölümler',
    mobileNavAria: 'Mobil bölümler',
  },
  topbar: {
    onlineMode: 'Online rejim',
    offlineMode: 'Offline rejim',
    today: 'Şu gün',
    total: 'Jemi',
    jsonSync: 'JSON Sinhron',
    langLabel: 'Dil',
    meaningLangLabel: 'Many dili:',
    meaningOptTk: 'Türkmençe',
    meaningOptRu: 'Rusça',
    meaningOptEn: 'Iňlisçe',
    installApp: 'Offline gurna (App)',
    installIOS: 'Offline gurna (iOS)',
    installModalTitle: 'Telefona we Kompýutere Offline Gurnamak',
    installModalSub: 'Programmany öý ekranyna goşuň — internetsiz hem doly işlär.',
    installNowBtn: 'Indi Offline App hökmünde Gurna',
    installReadyHint: 'Brauzeriňiz göni PWA gurnamagy goldaýar. Aşakdaky düwmä basyň!',
    installOfflineCacheLabel: 'Offline üçin ýatda saklanan:',
    installAndroidTab: 'Android (Telefon)',
    installIOSTab: 'iPhone / iPad',
    installDesktopTab: 'Kompýuter',
    androidStep1: '1. Bu sahypany telefonda Chrome ýa-da Samsung Internet brauzerinde açyň.',
    androidStep2: '2. Ýokarky sag burçdaky üç nokat (⋮) menýusyna basyň.',
    androidStep3: '3. «Add to Home screen» ýa-da «Install app» saýlaň — telefon programmasy ýaly açylar.',
    desktopStep1: '1. Sahypany Chrome ýa-da Edge brauzerinde açyň.',
    desktopStep2: '2. Salgy setiriniň sag tarapyndaky Gurna (Install ⊕) nyşanyna basyň.',
    desktopStep3: '3. USB arkaly geçirmek üçin JSON Sinhron sahypasyndaky görkezmäni ulanyň.',
    iosGuideTitle: 'iPhone / iPad-da gurnamak (Safari)',
    iosStep1: '1. Sahypany Safari brauzerinde açyň we aşakdaky Paýlaş (Share ⬆) düwmesine basyň.',
    iosStep2: '2. Aşak süýşürip «Add to Home Screen» («Öý ekranyna goş») saýlaň.',
    iosStep3: '3. Sag ýokardan «Add» basyň — öý ekranyňyzda offline programma taýýar bolar.',
    close: 'Ýap',
    ollamaReady: 'Offline AI',
    ollamaSetup: 'Gemma (Offline AI)',
    oneClickOfflineBtn: '1-Basma Offline (.json)',
  },
  vocab: {
    title: 'Bilmeýän sözlerim we Sözlük',
    subtitle:
      'Düşünmeýän iňlis sözüňizi ýazyň: takyk terjimesi, A1–C2 derejesi, transkripsiýasy, aýdylyşy we mysal sözlemleri taýýar bolar.',
    switchOnline: 'Online awtomatik derňewe geç',
    switchManual: 'El bilen goş (Offline)',
    openSync: 'JSON kabul et / geçir',
    wordPlaceholder: 'Mysal: resilient, ubiquitous, breakthrough...',
    contextPlaceholder: 'Kontekst sözlemi (hökmany däl, has takyk terjime üçin)',
    saveWord: 'Ýatda sakla',
    addAndTranslate: 'Goş we Terjime Et',
    analyzing: 'Derňelýär...',
    manualTranslationPlaceholder: 'Türkmençe terjimesi (hökmany)',
    manualRuPlaceholder: 'Rusça terjimesi (hökmany däl)',
    manualEnPlaceholder: 'Iňlisçe düşündirişi (hökmany däl)',
    manualTranscriptionPlaceholder: 'Transkripsiýasy, mysal: /rɪˈzɪliənt/',
    levelPrefix: 'Dereje',
    manualExampleEnPlaceholder: 'Mysal sözlem (Iňlisçe)',
    manualExampleTkPlaceholder: 'Mysal sözlem terjimesi',
    searchPlaceholder: 'Söz ýa-da many gözle...',
    unknownTab: 'Bilmeýän',
    knownTab: 'Bilýän',
    allTab: 'Hemmesi',
    allLevels: 'Ählisi',
    emptyListTitle: 'Bu sanawda heniz söz ýok.',
    emptyListSub: 'Ýokardan täze iňlis sözüni goşuň ýa-da JSON arkaly geçiriň.',
    knownBadge: 'Bilýän',
    unknownBadge: 'Bilmeýän',
    knownWordLabel: 'Bilýän sözüm',
    unknownWordLabel: 'Bilmeýän sözüm',
    correctWrongLabel: 'Dogry / Ýalňyş',
    pronunciationLabel: 'Okalyşy',
    listen: 'Diňle',
    slowListen: '0.65× Haýal',
    translationHeading: 'Esasy terjimesi',
    otherMeaningsLabel: 'Goşmaça manylary',
    pronunciationNoteLabel: 'Aýdylyş belligi',
    examplesHeading: 'Sözlemlerde ulanylyşy',
    noExamples: 'Mysal sözlemler goşulmadyk.',
    markKnown: 'Öwrendim (Bilýänlere geçir)',
    markUnknown: 'Bilmeýänlere gaýtar',
    edit: 'Üýtget',
    jsonCopy: 'JSON göçür',
    jsonCopied: 'JSON göçürildi',
    jsonDownload: '.json ýükle',
    delete: 'Öçür',
    selectPrompt: 'Jikme-jik görmek üçin çep tarapdan bir söz saýlaň ýa-da ýokardan täze söz goşuň.',
    editHeading: 'Sözi üýtgetmek',
    cancel: 'Ýatyr',
    englishWordLabel: 'Iňlis sözi',
    partOfSpeechLabel: 'Söz topary',
    cefrLevelLabel: 'CEFR Derejesi',
    primaryTranslationLabel: 'Türkmençe esasy terjimesi',
    russianTranslationLabel: 'Rusça terjimesi (hökmany däl)',
    englishDefinitionLabel: 'Iňlisçe düşündirişi (hökmany däl)',
    otherMeaningsInputLabel: 'Goşmaça manylary (otur bilen bölüň)',
    ipaLabel: 'IPA transkripsiýasy',
    phoneticLabel: 'Okalyş görkezijisi',
    noteLabel: 'Aýdylyş belligi (hökmany däl)',
    examplesSectionLabel: 'Mysal sözlemler',
    addExampleBtn: 'Mysal sözlem goş',
    examplePrefix: 'Mysal',
    remove: 'Aýyr',
    saveChanges: 'Üýtgeşmeleri ýatda sakla',
    errEmptyManual: 'Terjimesini giriziň.',
    errEmptyEdit: 'Iňlis sözi we terjimesi boş bolmaly däl.',
    errOfflineAdd:
      'Offline rejimdesiz. Online kompýuterden JSON göçürip "JSON Sinhron" bölümine goýuň ýa-da aşakda el bilen goşuň.',
    syncingTranslations: 'Rusça/Iňlisçe terjimeler ýüklenýär...',
    translateMissingBtn: 'Ýetmeýän terjimeleri doldur (RU/EN)',
    visualHeading: 'Sözüň suraty / Wizual görkeziji',
    visualHint: 'Offline wektor surat ýa-da öz suratyňyzy ýükläň',
    uploadImageBtn: 'Surat ýükle',
    generateImageBtn: 'AI Surat döret',
    resetImageBtn: 'Başlangyç surat',
    fetchMissingImagesBtn: 'Suratsyz sözlere surat tap',
    fetchingImagesBtn: 'Suratlar ýüklenýär...',
    imageFallbackOfflineNote: 'Real surat üçin internet ýa-da Ollama gerek; ýerli kart döredildi.',
  },
  reader: {
    title: 'PDF Kitap / Tekst Okadyjy we Terjimeçi',
    subtitle:
      'PDF kitaby ýükläň ýa-da tekst goýuň: sözlem-sözlem okadýar, ähli sözleriň terjimesini we aýdylyşyny görkezýär, täze sözleri sözlüge goşýar.',
    backToReader: 'Okadyja gaýt',
    addNewBtn: 'Täze PDF / Tekst goş',
    composerTitle: 'PDF kitaby saýlaň ýa-da tekst goýuň',
    onlineBadge: 'Online: 100% söz terjimesi, aýdylyşy we CEFR derejesi taýýarlanar',
    offlineBadge: 'Offline: Sözlemlere bölüp okadar we ýerli sözlükden tapar',
    pdfUploadLabel: 'PDF kitap ýa-da faýl ýükle (.pdf)',
    pdfPagesInfo: 'sahypa · Saýlanan sahypalaryň teksti çykarylar',
    pdfDefaultInfo: 'Islendik sahypa aralygyny saýlap teksti awtomat çykaryp bilersiňiz',
    pdfReading: 'Okalýar...',
    pdfChooseOther: 'Başga PDF saýla',
    pdfChoose: '.pdf saýla',
    pageFrom: 'Sahypadan:',
    pageTo: 'Sahypa çenli (iň köp 4 sahypa):',
    extractPages: 'Saýlanan sahypalary al',
    extracting: 'Çykarylýar...',
    titlePlaceholder: 'Tekst ady ýa-da bölümi (hökmany däl)',
    textPlaceholder: 'PDF-den göçüren iňlisçe tekstiňizi şu ýere goýuň ýa-da ýokardan .pdf faýl saýlaň...',
    autoAddLabel:
      'Tekstdäki ähli täze sözleri «Bilmeýän sözlerim» sanawyna awtomatik goş (öň bar bolsa gaýtalamaz)',
    cancel: 'Ýatyr',
    analyzeSubmit: 'Derňe we Terjime Et',
    offlineSubmit: 'Offline Okat',
    analyzingText: 'Derňelýär we terjime edilýär...',
    sentencesCount: 'sözlem · Islendik sözüň üstüne eltiň (terjime + aýdylyş) ýa-da basyň',
    hoverHint: 'Kursory sözüň üstüne elteniňizde terjimesi çykar',
    stopAll: 'Duruz',
    readAll: 'Ählisini okat',
    speedNormal: '1.0× Tizlik',
    speedSlow: '0.72× Haýal',
    sentenceTranslationToggle: 'Sözlem terjimesi',
    fillMissing: 'Terjimesiz sözleri doldur',
    fillingMissing: 'Sözler terjime edilýär...',
    addAllNewWords: 'Ähli täze sözleri goş',
    addingBatch: 'Goşulýar...',
    searchPlaceholder: 'Tekst içinde söz ýa-da sözlem gözle...',
    searchNoResults: 'Gözlegiňize laýyk sözlem tapylmady.',
    clearSearch: 'Arassala',
    fullTranslationHeading: 'Doly terjimesi',
    copyTextJson: 'Teksti JSON göçür (Offline üçin)',
    copiedTextJson: 'Tekst JSON göçürildi',
    downloadJson: '.json ýükle',
    deleteText: 'Teksti öçür',
    inspectorTitle: 'Saýlanan söz barada',
    surfaceForm: 'Tekstdäki görnüşi',
    translationLabel: 'Terjimesi',
    readingGuideLabel: 'Okalyşy',
    notFoundOnline: 'Bu söz tekst sözlügünde tapylmady — aşakdaky düwme bilen online derňäp bilersiňiz.',
    notFoundOffline: 'Bu söz offline sözlükde ýok. Online kompýuterde teksti derňäp JSON geçiriň.',
    contextSentenceLabel: 'Kontekst sözlemi:',
    alreadyPrefix: 'Bu söz eýýäm',
    alreadyInKnown: 'Bilýän sözleriňiziň',
    alreadyInUnknown: 'Bilmeýän sözleriňiziň',
    alreadySuffix: 'sanawynda bar.',
    addToUnknownBtn: 'Bilmeýän sözlerime goş',
    enriching: 'Derňelýär...',
    emptyInspector1: 'Çepdäki tekstden düşünmeýän sözüňize basyň.',
    emptyInspector2:
      'Kursory sözüň üstüne elteniňizde terjimesi we aýdylyşy peýda bolar, basanyňyzda bolsa şu ýerden bilmeýän sözleriňize goşup bilersiňiz.',
    hoverNoTranslation: 'Terjimesi tapylmady — basyp goşuň',
    sentencesShowing: 'görkezilýär',
    autoLevelLabel: 'Dereje: Awtomat (AI)',
    noTextsForLevel: 'Bu CEFR derejesinde heniz tekst ýok — täzesini goşuň.',
    comprehensionHeading: 'Tekst boýunça düşünmek soraglary',
    checkQuizBtn: 'Jogaplary barla',
    resetQuizBtn: 'Täzeden çöz',
  },
  listening: {
    title: 'Diňlemek we Düşünmek (Listening)',
    subtitle: 'A1–C2 derejeleri boýunça audio dialoglar we tekstler: tizligi sazlap diňläň we soraglara jogap beriň.',
    playBtn: 'Diňle',
    stopBtn: 'Duruz',
    prevBtn: 'Öňki',
    nextBtn: 'Indiki',
    speedLabel: 'Tizlik',
    showTranscript: 'Teksti görkez',
    hideTranscript: 'Teksti gizle',
    showTranslation: 'Terjimäni görkez',
    hideTranslation: 'Terjimäni gizle',
    questionsHeading: 'Diňläp düşünmek soraglary',
    checkAnswersBtn: 'Barla',
    retryBtn: 'Täzeden çöz',
    generateTitle: 'Online Täze Audio Tekst Döret',
    topicPlaceholder: 'Tema ýazyň (mysal: At the airport, Climate change)...',
    generateBtn: 'Audio tekst döret',
    generating: 'Taýýarlanýar...',
    offlineGenHint: 'Offline rejimde öňki audio tekstler doly işleýär; täze döretmek üçin internet gerek.',
    scoreLabel: 'Netije',
    monologue: 'Monolog',
    dialogue: 'Dialog',
    emptyTracks: 'Bu derejede audio tekst tapylmady.',
  },
  speaking: {
    title: 'Geplemek we Aýdylyş (Speaking)',
    subtitle: 'Öz sesiňizi ýazgy ediň, gaýtadan diňläň we sözleriň dogry aýdylyşyny deňeşdiriň.',
    modePrompts: 'Taýýar sözlemler (A1–C2)',
    modeVocab: 'Öz sözlerimden',
    listenRefBtn: 'Nusgany diňle',
    slowRefBtn: '0.7× Haýal',
    startRecBtn: 'Ses ýazyp başla',
    stopRecBtn: 'Ýazgyny duruz',
    playMyVoiceBtn: 'Öz sesimi diňle',
    stopMyVoiceBtn: 'Sesi duruz',
    recognizedLabel: 'Tananylan sözler (Speech-to-Text)',
    accuracyLabel: 'Aýdylyş takyklygy',
    pronunciationTipLabel: 'Aýdylyş maslahaty',
    getAiFeedbackBtn: 'AI Aýdylyş Bahasy Al',
    analyzingFeedback: 'Barlanýar...',
    noMicWarning: 'Mikrofona rugsat berilmedi ýa-da brauzer goldamaýar.',
    noSttNote: 'Brauzeriňiz awtomat söz tanamagy goldamasa, ses ýazgyny diňläp ýa-da aşakda aýdan sözüňizi ýazyp barlap bilersiňiz.',
    recordingActive: 'Ses ýazylýar... Mikrofona aýdyň',
    clearRecordingBtn: 'Arassala',
    wordMatchHeading: 'Sözme-söz gabat geliş',
    manualSpokenPlaceholder: 'Aýdan sözlemiňizi şu ýere ýazyp hem barlap bilersiňiz...',
  },
  writing: {
    title: 'Sözlem we Tekst Ýazmak (Writing)',
    subtitle: 'A1–C2 derejeleri boýunça sözlemler we akademiki esseler ýazyň, grammatika hem baha alyň.',
    modeSentence: 'Sözlem düzmek',
    modeEssay: 'Tekst / Esse ýazmak',
    targetWordsLabel: 'Ulanmaly sözler',
    wordCountLabel: 'Söz sany',
    minWordsLabel: 'Iň az',
    draftPlaceholder: 'Iňlis dilinde ýazgyňyzy şu ýere ýazyň...',
    checkWritingBtn: 'Barla we Baha ber',
    checking: 'Barlanýar...',
    sampleToggle: 'Nusga jogaby görkez / gizle',
    correctedHeading: 'Düzedilen görnüş',
    feedbackHeading: 'Grammatika we Stil maslahaty',
    scoreLabel: 'Ýazuw bahasy',
    historyHeading: 'Öňki ýazan işlerim',
    emptyHistory: 'Heniz ýazuw işi tabşyrylmady.',
    clearBtn: 'Arassala',
  },
  exams: {
    title: 'CEFR Dereje Synaglary (A1–C2)',
    subtitle: 'Söz baýlygy, Grammatika, Okamak we Diňlemek başarnyklaryny öz içine alýan resmi CEFR synaglary.',
    placementBadge: 'Dereje Anyklaýjy',
    passRuleLabel: 'Geçiş çägi',
    generateExamBtn: 'Online Täze CEFR Synag Döret',
    generatingExam: 'Synag döredilýär...',
    submitExamBtn: 'Synagy tamamla we Netijäni gör',
    retakeExamBtn: 'Synagy täzeden tabşyr',
    listenAudioBtn: 'Audio soragy diňle',
    skillLabels: {
      vocab: 'Söz baýlygy',
      grammar: 'Grammatika',
      reading: 'Okamak',
      listening: 'Diňlemek',
    },
    passedBadge: 'Geçdi',
    retryNeededBadge: 'Täzeden geçmeli',
    recommendedLevelLabel: 'Kesgitlenen CEFR derejäňiz',
    historyHeading: 'Tabşyrylan CEFR synag netijeleri',
    emptyHistory: 'Heniz CEFR dereje synagy tabşyrylmady.',
    offlineGenHint: 'Offline rejimde taýýar CEFR synaglaryny tabşyryp bilersiňiz; täzesini döretmek üçin internet gerek.',
  },
  games: {
    title: 'Öwreniş Oýunlary we Diktant',
    subtitle:
      'Ýat tutan sözleriňizi harply kömeksiz barlaň, sesli diktant ýazyň we grammatikany berkidiň. Ýalňyşylan sözler «Bilmeýän sözlere» gaýdyp goşulýar.',
    generateOnlineBtn: 'Sözlerimden täze grammatika soraglary döret',
    scopePrompt: 'Haýsy sözlerden test etmeli?',
    unknownWords: 'Bilmeýän sözler',
    knownWords: 'Bilýän sözler',
    allWords: 'Ähli sözler',
    levelLabel: 'Dereje:',
    allLabel: 'Ählisi',
    questionLimitLabel: 'Sorag sany:',
    customLimitPlaceholder: 'Özüň',
    startBtn: 'Başla →',
    backToGames: 'Oýunlara gaýt',
    questionCounter: 'Sorag',
    resultLabel: 'Netije',
    playAgain: 'Täzeden oýna',
    promotedTitle: 'Bilýän sözlere geçdi',
    demotedTitle: 'Ýalňyşyldy — Bilmeýänlere gaýtaryldy',
    detailedResultsTitle: 'Soraglar boýunça jikme-jik netije we düşündirişler',
    questionPrefix: 'Sorag',
    correct: 'Dogry!',
    wrong: 'Ýalňyş',
    yourAnswer: 'Siziň jogabyňyz',
    correctAnswer: 'Dogry jogap',
    explanationLabel: 'Düşündiriş',
    checkBtn: 'Barla',
    checkingBtn: 'Barlanýar...',
    nextQuestionEnter: 'Indiki sorag → (Enter)',
    seeResultsEnter: 'Netijeleri gör (Enter)',
    listenBtn: 'Diňle',
    wordBuilderTitle: 'Sözlemden Söz Tapmak',
    wordBuilderSub: 'Sözlem içindäki boşluk we terjime',
    wordBuilderDesc:
      'Iňlis sözlemindäki boş ýere aşakda berlen sözlem terjimesine görä dogry gelmeli sözi ýatdan ýazyň.',
    wordBuilderPlaceholder: 'Sözlemiň boşlugyna gelmeli sözi ýazyň (Enter = Barla)...',
    wordBuilderNoHintNote: 'Aşakdaky sözlem terjimesine seredip, boşlukdaky iňlis sözüni ýazyň',
    recallSentenceLabel: 'Sözlemiň terjimesi:',
    sentenceTranslateTitle: 'Sözlem Terjimesi',
    sentenceTranslateSub: 'Iňlisçä doly terjime',
    sentenceTranslateDesc:
      'Berlen sözlemi iňlisçä terjime ediň we grammatika düşündirişini alyň.',
    sentenceTranslatePlaceholder: 'Iňlis dilindäki terjimesini ýazyň (Enter = Barla)...',
    grammarBlankTitle: 'Grammatika Boşluk',
    grammarBlankSub: 'Sözlem içinde dogry görnüşi ýazmak',
    grammarBlankDesc:
      'Sözlemde haýsy wagt ýa-da sözüň ulanylmalydygyny tapyp boşluga ýazyň, netijäni görüň.',
    grammarBlankPlaceholder: 'Boşluga gelmeli sözi ýazyň (Enter = Barla)...',
    multipleChoiceTitle: 'Tiz Saýlama Testi',
    multipleChoiceSub: '4 wariantdan dogry manyny saýlamak',
    multipleChoiceDesc:
      'Tötänleýin çykýan sözleriň takyk terjimesini tiz tapyp özüňizi barlaň.',
    dictationTitle: 'Sesli Diktant (Eşit we Ýaz)',
    dictationSub: 'Tizlik, yza/öňe saryma we ýalňyş barlagy',
    dictationDesc:
      'Söz ýa-da sözlemleri haýal/çalt diňläp yza-öňe saryp ýazyň, soňunda baha we ýalňyşan sözleriňizi alyň.',
    matchingPairsTitle: 'Jübüt Tapmak',
    matchingPairsSub: 'Iňlisçe–Terjime jübütlemek',
    matchingPairsDesc:
      'Tötänleýin saýlanan sözleri we terjimeleri çalt jübütläp ýatkeşligiňizi berkidiň.',
    matchingInstruction: 'Çepden iňlis sözüni saýlaň, soňra sagdan onuň dogry terjimesine basyň.',
    repeatUntilMasteredLabel: '100% bilýänçäm ýalňyşlary gaýtala',
    repeatUntilMasteredHint:
      'Saýlanan sözleriň hemmesini 100% dogry bilýänçäňiz, ýalňyşanlaryňyz täzeden soralýar',
    retryPassBadge: 'Gaýtalama tapgyr',
    repeatMissedEnter: 'Ýalňyşlary gaýtala → (Enter)',
    mastered100Badge: '100% özleşdirildi',
    firstTryScoreLabel: 'Ilkinji synag netijesi',
    passLabel: 'Tapgyr',
    dictationModeWords: 'Söz diktanty',
    dictationModePassages: 'Sözlem / Tekst diktanty',
    dictationSpeedLabel: 'Ses tizligi:',
    dictationRewind: 'Yza (Öňki)',
    dictationRepeat: 'Gaýtala',
    dictationForward: 'Öňe (Indiki)',
    dictationPlayAll: 'Yzygider okat',
    dictationPause: 'Duruz',
    dictationAutoNext: 'Awtomat indiki bölege geç',
    dictationChunkLabel: 'Bölek',
    dictationInputPlaceholder:
      'Sesli okalýarka eşiden ähli sözleriňizi we sözlemleriňizi şu ýere ýazyň...',
    dictationGradeBtn: 'Diktanty barla we Baha çykar',
    dictationGradeTitle: 'Diktant Bahasy we Ýalňyşlar Barlagy',
    dictationExactWords: 'Dogry sözler',
    dictationWrongWords: 'Ýalňyş ýazylan',
    dictationMissingWords: 'Galdyrylan',
    dictationExtraWords: 'Artykmaç',
    dictationNextPassage: 'Indiki diktant →',
    dictationDiffLegend: 'Ýaşyl = dogry · Gyzyl = ýalňyş (dogrusy ýanynda) · Sary = ýetmeýän söz',
    dictationHintMeaning: 'Many kömegi:',
    dictationEmptyWarn: 'Barlamazdan öň eşidenleriňizi ýazyp beriň.',
    hintPrefix: 'Kömek:',
    writeMissingPrompt: 'Boşluga dogry sözi ýazyň',
    translatePrompt: 'Iňlisçä terjime ediň',
    gamePromptLangLabel: 'Oýun soraglarynyň dili:',
  },
  tasks: {
    title: 'Gündelik Ýumuşlar we Ösüş Meýilnamasy',
    subtitle:
      'Her gün sözler we grammatika boýunça tapgyrlaýyn ýumuşlar beriň. Häzirki ýumşuň testinden geçseňiz (≥80%), indiki tapgyr açylar.',
    todayLabel: 'Şu günüň senesi',
    stageProgressLabel: 'Açylan tapgyr',
    passedCountLabel: 'Geçilen ýumuşlar',
    completedDaysLabel: 'Tamamlanan günler',
    passRuleBanner:
      'Düzgün: Her tapgyryň testinde iň az 80% dogry jogap bereniňizde indiki ýumuş awtomat açylýar. Pes netijeli temalar aşakda we Statistikada görkezilýär.',
    lockedLabel: 'Ýapyk (Öňki ýumuşdan geçiň)',
    passedLabel: 'Geçdi',
    activeLabel: 'Häzirki ýumuş',
    retryNeededLabel: 'Täzeden geçmeli',
    stagePrefix: 'Tapgyr',
    startTaskTest: 'Ýumuş testini tabşyr',
    retakeTaskTest: 'Täzeden tabşyr',
    bestScoreLabel: 'Iň gowy',
    attemptsLabel: 'Synanyşyk',
    vocabTag: 'Söz baýlygy',
    grammarTag: 'Grammatika',
    dictationTag: 'Diktant',
    weakTopicsTitle: 'Pes Netijeli Temalar (Gaýtalamaly)',
    weakTopicsSub: '80%-den pes netije görkezen temalaryňyz şu ýerde toplanýar',
    noWeakTopics: 'Heniz pes netijeli tema ýok ýa-da ähli synanan temalaryňyz ≥80%!',
    accuracyLabel: 'Takyklyk',
    drillTopicBtn: 'Şu temadan test et',
    needsAttentionBadge: 'Gaýtalamaly (<80%)',
    strongBadge: 'Gowy (≥80%)',
    testHeaderBack: 'Ýumuşlara gaýt',
    submitTaskTest: 'Testi tamamla we barla',
    testResultPassedTitle: 'Üstünlik! Bu ýumuş geçdi we indiki tapgyr açyldy!',
    testResultFailedTitle: 'Indiki tapgyra geçmek üçin ≥80% gerek',
    testResultPassedDesc: 'Ähli temalar boýunça netijäňiz hasaba alyndy.',
    testResultFailedDesc: 'Ýalňyşlaryňyzy gözden geçirip şu ýumuşy täzeden tabşyryň.',
    nextUnlockedBtn: 'Indiki tapgyra geç →',
    retakeNowBtn: 'Şu ýumuşy täzeden tabşyr',
    backToPlanBtn: 'Ýumuşlar meýilnamasyna gaýt',
    questionPrefix: 'Sorag',
    placeholderAnswer: 'Jogabyňyzy ýazyň...',
    generateDailyBtn: 'Sözlerime görä täze ýumuş döret (Online)',
    generatingDaily: 'Taýýarlanýar...',
  },
  stats: {
    title: 'Statistika we Ösüş',
    subtitle:
      'Näçe sözi bilýändigiňizi, gündelik okuw wagtyňyzy, pes netijeli temalaryňyzy, CEFR derejelerini we goşulan sözleriňizi yzarlaň.',
    testKnowledgeBtn: 'Bilimiňi test et',
    knownKpi: 'Bilýän sözlerim',
    knownSubPrefix: 'Jemi sözleriň ',
    knownSubSuffix: '%-i',
    unknownKpi: 'Bilmeýän sözlerim',
    unknownSub: 'Gaýtalamaly we öwrenmeli',
    addedTodayKpi: 'Şu gün goşulan',
    totalWordsSub: 'Jemi',
    studyTimeKpi: 'Okuw wagty',
    totalStudySub: 'Jemi',
    accuracyKpi: 'Test takyklygy · Dereje',
    cefrBreakdownTitle: 'CEFR derejeleri boýunça söz baýlygy (A1–C2)',
    knownOverTotal: 'Bilýän / Jemi',
    grammarToeflTitle: 'Grammatika Derejeleri we TOEFL 5.0+ Statistikasy',
    grammarToeflSub:
      'Beginner → Advanced dereje synaglary boýunça ballar, TOEFL baha (1.0–6.0) we täzeden geçmek bildirişleri',
    highestToefl: 'Iň ýokary TOEFL:',
    goToExamsBtn: 'Dereje synaglaryna geç',
    weakTopicsTitle: 'Temalar boýunça Statistika we Pes Netijeli Temalar',
    weakTopicsSub: 'Oýunlardan, Gündelik Ýumuşlardan we Grammatikadan iň köp ýalňyşylan temalar',
    weakTopicsEmpty: 'Heniz tema boýunça test tabşyrylmady. Ýumuşlar ýa-da Oýunlar bölüminden synap görüň.',
    practiceWeakBtn: 'Türgenleş',
    heatmapTitle: 'Günlük işjeňlik kalendary (Soňky 6 aý)',
    heatmapSub: 'Islendik güne basyp şol gün goşulan sözleri, okuw wagtyny görüň we JSON-yny alyň',
    streakLabel: 'Yzygiderlilik:',
    daysUnit: 'gün',
    lessLabel: 'Az',
    moreLabel: 'Köp',
    hoverPrompt: 'Öýjükleriň üstüne eltiň ýa-da saýlamak üçin basyň.',
    activeDaysLabel: 'Işjeň günler:',
    todayLabel: 'Şu gün',
    addedTodayHeader: 'Şu gün goşulan sözler',
    addedOnDateSuffix: 'güni goşulan sözler',
    copyDayJson: 'Şu günüň JSON-yny göçür',
    copiedDayJson: 'Şu günüň JSON-y göçürildi',
    downloadJson: '.json ýükle',
    noWordsDay:
      'Bu günde söz goşulmadyk. Sözlük bölüminden täze söz goşsaňyz ýa-da kalendardan işjeň güni saýlasaňyz, şol günüň sözleri we JSON-y şu ýerde çykar.',
    masteryProgressTitle: 'Özleşdirme derejesi',
    knownWordLabel: 'bilýän',
    unknownWordLabel: 'bilmeýän',
    unknownTableTitle: 'Bilmeýän sözlerimiň sanawy',
    knownTableTitle: 'Bilýän sözlerimiň sanawy',
    searchWordsPlaceholder: 'Söz ýa-da terjime gözle...',
    noMatchingWords: 'Gözlegiňize laýyk söz tapylmady.',
    colEnglishWord: 'Iňlis sözi',
    colLevel: 'Dereje',
    colMeaning: 'Manysy',
    colCorrectWrong: 'Dogry / Ýalňyş',
    colAudio: 'Ses',
    recentTestsTitle: 'Soňky test netijeleri',
    noTestsYet: 'Heniz hiç hili oýun ýa-da test tabşyrylmady.',
    demotedPrefix: 'Bilmeýänlere gaýdyp goşulan:',
    daySearchPlaceholder: 'Şu günüň sözlerinden gözle...',
    passedLabel: 'Geçdi',
    retakeLabel: 'Täzeden geçmeli',
    notTakenLabel: 'Tabşyrylmady',
    skillsOverviewTitle: 'Ähli 8 başarnyk we Gündelik Ýumuşlar statistikasy',
    skillsOverviewSub: 'Sözler, Grammatika, Diňlemek, Geplemek, Okamak, Ýazmak, Oýunlar, Synaglar we Ýumuşlar boýunça umumy ýagdaý',
    mistakeJournalTitle: 'Ýalňyşlyklar Žurnaly we Derňewi',
    mistakeJournalSub: 'Ähli bölümlerde goýberen anyk ýalňyşlyklaryňyz şu ýerde toplanýar',
    mistakeFilterAll: 'Ähli bölümler',
    mistakeEmpty: 'Häzirlikçe ýalňyşlyk ýazgysy ýok — täze maşk ýa-da synag tabşyryň.',
    clearAllMistakesBtn: 'Žurnaly arassala',
    yourAnswerLabel: 'Siziň jogabyňyz',
    expectedAnswerLabel: 'Dogry jogap',
    coachTitle: 'Şahsy Okuw Maslahatçysy (Ýalňyşlar esasynda)',
    coachSub: 'Offline derňew ýa-da Gemini / Ollama Gemma bilen şahsy ösüş meýilnamasy',
    askAiCoachBtn: 'AI Maslahat Al (Gemini / Gemma)',
    askingAiCoach: 'Maslahat taýýarlanýar...',
    coachAiBadge: 'AI Maslahaty',
    coachOfflineBadge: 'Offline Derňew',
    coachRecsTitle: 'Indiki ädimler we maslahatlar',
    coachPatternsTitle: 'Iň köp gaýtalanýan ýalňyşlyklar',
    skillVocab: 'Sözlük',
    skillGrammar: 'Grammatika',
    skillListening: 'Diňlemek',
    skillSpeaking: 'Geplemek',
    skillReading: 'Okamak',
    skillWriting: 'Ýazmak',
    skillGames: 'Oýunlar we Diktant',
    skillExams: 'CEFR Synaglar',
    skillTasks: 'Gündelik Ýumuşlar',
  },
  sync: {
    title: 'Online ↔ Offline JSON Sinhronizasiýa',
    subtitle:
      'Online kompýuterde tapan täze sözleriňizi ýa-da PDF tekstleriňizi JSON görnüşinde göçürip alyň, offline kompýuteriňizde bolsa faýly taşlaň ýa-da göni tekstuň özüni şu ýere goýuň.',
    importTitle: '1. JSON Kabul Et (Offline kompýutere goşmak)',
    pasteOrJson: 'Paste ýa-da .json',
    dropTitle: '.json faýly şu ýere süýräp taşlaň ýa-da saýlamak üçin basyň',
    dropSub: 'Tek söz, sözler sanawy, tekst derňewi ýa-da doly arhiw awtomatik tanalýar',
    pasteLabel: 'Ýa-da JSON tekstini göni şu ýere goýuň (faýl saklamagyň geregi ýok):',
    pasteFromClipboard: 'Buferden goý',
    pastePlaceholder: '{"dilciSync": 1, "words": [ ... ]} — Ctrl+V bilen goýanyňyzda awtomatik goşular!',
    autoClearHint: 'Goşulandan soň meýdança awtomat arassalanýar.',
    acceptBtn: 'JSON-y kabul et we goş',
    exportTitle: '2. JSON Döret we Göçür (Online kompýuterden)',
    exportSub: 'Online kompýuterde tapan sözleriňizi ýa-da analiz edilen tekstleriňizi offline kompýutere geçirmek üçin göçüriň ýa-da ýükläň.',
    unknownBoxTitle: 'Bilmeýän sözlerim',
    unknownBoxSub: 'Diňe öwrenmeli sözleriňizi terjimeleri, transkripsiýalary we mysallary bilen geçirýär.',
    latestTextPrefix: 'Soňky tekst:',
    latestTextSub: 'Sözlem terjimeleri we söz başyna sözlük bilen bilelikde göçürýär.',
    grammarBoxTitle: 'Grammatika (Testler + Netijeler)',
    grammarBoxSub: 'Beginner → Advanced synaglary, TOEFL bal netijeleri we tema statistikasy.',
    fullBundleTitle: 'Doly ätiýaçlyk nusga (Hemmesi)',
    fullBundleSub: 'Ähli sözler, tekstler, grammatika synaglary, ýumuşlar we okuw wagty bir toplumda.',
    copyJson: 'JSON göçür',
    copied: 'Göçürildi',
    copyTextJson: 'Teksti JSON göçür',
    copyGrammarJson: 'Grammatikany göçür',
    copyAllJson: 'Hemmesini göçür',
    downloadJson: '.json ýükle',
    prepareAllBtn: 'Ähli terjimeleri (TK/RU/EN) doldur',
    preparingAll: 'Ähli maglumatlar 3 dilde taýýarlanýar (TK/RU/EN)...',
    multilangReadyBadge: 'Ähli sözler we tekstler 3 dilde (TK / RU / EN) taýýar!',
    multilangMissingHint: 'Offline JSON üçin TK/RU/EN terjimesi doly däl:',
    allWordsBoxTitle: 'Ähli sözler (Bilýän + Bilmeýän)',
    allWordsBoxSub: 'Sözlügiňizdäki ähli sözleri TK, RU we EN terjimeleri hem mysallary bilen geçirýär.',
    readerBoxTitle: 'Okadyjydaky ähli tekstler (PDF / Tekstler)',
    readerBoxSub: 'Okadyjydaky ähli kitaplary, sözlemleri (TK/RU) we söz başyna sözlükleri (TK/RU/EN) geçirýär.',
    downloadAllTexts: 'Okadyjynyň ählisini .json ýükle',
    downloadLatestText: 'Diňe soňky tekst .json',
    copyAllTexts: 'Ähli teksti JSON göçür',
    guideTitle: 'Offline kompýutere nähili gurnamaly?',
    method1Title: '1-nji usul: Brauzerden PWA hökmünde (iň aňsat)',
    method1Intro: 'Eger offline kompýuteriňiz diňe bir gezeklik internede birigip bilýän bolsa:',
    method1Step1: 'Google Chrome ýa-da Microsoft Edge brauzerinde şu saýty açyň.',
    method1Step2: 'Ýokarky sag tarapdaky «Offline gurna (App)» düwmesine ýa-da salgylar setirindäki gurnama nyşanyna basyň.',
    method1Step3: 'Gurnalansoň internetsiz hem iş stolundan göni açylyp, ähli bölümler doly işleýär.',
    method2Title: '2-nji usul: Hiç haçan internet bolmaýan kompýutere (USB arkaly)',
    method2Step1: 'Online kompýuterde taslamany ýükläp alyň we terminalda npm install hem-de npm run build ediň.',
    method2Step2: 'Taýýar bolan taslama bukjasyny (dist/ + node_modules/) USB fleşka bilen offline kompýutere geçiriň (Node.js gurnalan bolmaly).',
    method2Step3: 'Offline kompýuterde npm start işledip, brauzerde http://localhost:3000 açyň we gurnaň.',
    oneClickHeroTitle: '1-Düwmede Doly Offline Toplamy Ýükle (.json)',
    oneClickHeroSub: 'Online kompýuterde ýetmeýän 3 dilli terjimeleri (TK/RU/EN), söz suratlaryny, ähli sözleri, tekstleri, synaglary, statistikany we ýalňyşlyklary bir faýlda taýýarlaýar.',
    oneClickDownloadBtn: 'Ählisini Offline üçin Ýükle (.json)',
    oneClickPreparing: 'Terjimeler we suratlar taýýarlanýar...',
    oneClickImagesProgress: 'Suratlar ýüklenýär...',
    includeImagesToggle: 'Suratsyz sözlere awtomat surat tapyp goş',
    importModeLabel: 'Import tertibi:',
    importModeMerge: 'Üstüne goş (Birleşdir)',
    importModeMirror: 'Doly deňleşdir (Online ýaly 1:1)',
    importModeMergeHint: 'Öňki maglumatlary saklap, täzelerini üstüne goşýar.',
    importModeMirrorHint: 'Offline kompýuterdäki maglumatlary online faýl bilen 100% meňzeş (dil, surat, status, statistika) edýär.',
    ollamaCardTitle: 'Offline AI Modeli (Ollama / Gemma)',
    ollamaCardSub: 'Kompýuteriňizdäki Ollama (mysal: gemma3:4b) bilen internetsiz hem ähli AI aýratynlyklaryny işlediň.',
    ollamaEnableLabel: 'Ollama Offline AI-ny aç',
    ollamaUrlLabel: 'Ollama Salgysy (URL)',
    ollamaModelLabel: 'Model ady (mysal: gemma3:4b, gemma2:9b)',
    ollamaTestBtn: 'Barla we Modelleri Al',
    ollamaTesting: 'Barlanýar...',
    ollamaProviderLabel: 'AI Saýlawy:',
    ollamaModeAuto: 'Awtomat (Online: Gemini · Offline: Ollama)',
    ollamaModeOllama: 'Diňe Ollama (Gemma)',
    ollamaModeGemini: 'Diňe Gemini (Online)',
    ollamaCorsNote: 'Bellik: Brauzerden göni Ollama baglanmak üçin OLLAMA_ORIGINS=* goýup Ollama işledip bilersiňiz.',
    missingImagesCountLabel: 'Suratsyz söz sany:',
  },
  grammar: {
    title: 'Grammatika we Dereje Anyklaýjy',
    subtitle: 'Raymond Murphy «Essential Grammar in Use (4th Ed.)» kitaby esasynda bölümler we A1 → A2 → B1 → B2 geçiş synaglary.',
    unitsTab: 'Kitap Bölümleri (Units 1–115)',
    challengesTab: 'Dereje Testleri (Beginner → Advanced)',
    examsTab: 'Dereje Synaglary (A1 → A2 → B2)',
    verifiedLevelPrefix: 'Tassyklanan derejäňiz · TOEFL maksat: 5.0+ / 6.0',
    toeflGoalSuffix: 'TOEFL 5.0+ taýýarlyk',
    highestToeflPrefix: 'Iň ýokary TOEFL:',
    retakeWarningTitle: 'Bildiriş (Täzeden geçmeli): TOEFL 5.0+ maksadyňyz üçin täzeden tabşyrmaly synaglar bar:',
    retakeBtn: 'Täzeden tabşyr →',
    passedNoticeTitle: 'TOEFL 5.0+ bildiriş: Tabşyran synaglaryňyzdan geçdiňiz!',
    allLevels: 'Ählisi',
    markLearned: 'Öwrendim diýip belle',
    learnedBadge: 'Öwrenildi (Bellenen)',
    formulaLabel: 'Esasy gurluş (Formula)',
    rulesLabel: 'Esasy kadalar',
    examplesLabel: 'Mysal sözlemler',
    exercisesHeading: 'Bölüm boýunça gönükmeler',
    checkBtn: 'Barla',
    answerPlaceholder: 'Jogaby ýazyň...',
    correctLabel: 'Dogry!',
    wrongLabel: 'Ýalňyş — Dogry jogap:',
    goToChallengesBtn: 'Beginner → Advanced synaglar',
    generateExtraBtn: 'Goşmaça sorag döret',
  },
};

const RU: TranslationsShape = {
  nav: {
    home: 'Главная',
    vocabulary: 'Словарь',
    grammar: 'Грамматика',
    listening: 'Аудирование',
    speaking: 'Говорение',
    reader: 'Чтение',
    writing: 'Письмо',
    games: 'Игры',
    exams: 'Экзамены',
    tasks: 'Задания',
    stats: 'Статистика',
    lightTheme: 'Светлая тема',
    darkTheme: 'Тёмная тема',
    toLightAria: 'Переключить на светлую тему',
    toDarkAria: 'Переключить на тёмную тему',
    mainNavAria: 'Основные разделы',
    mobileNavAria: 'Мобильные разделы',
  },
  topbar: {
    onlineMode: 'Онлайн режим',
    offlineMode: 'Офлайн режим',
    today: 'Сегодня',
    total: 'Всего',
    jsonSync: 'JSON Синхрон',
    langLabel: 'Язык',
    meaningLangLabel: 'Язык значений:',
    meaningOptTk: 'Туркменский',
    meaningOptRu: 'Русский',
    meaningOptEn: 'Английский',
    installApp: 'Установить офлайн',
    installIOS: 'Установить (iOS)',
    installModalTitle: 'Установка на телефон и ПК (Офлайн)',
    installModalSub: 'Добавьте на главный экран телефона — всё будет работать даже без интернета.',
    installNowBtn: 'Установить как приложение',
    installReadyHint: 'Ваш браузер поддерживает мгновенную установку. Нажмите кнопку ниже!',
    installOfflineCacheLabel: 'Сохранено для офлайн-работы:',
    installAndroidTab: 'Android (Телефон)',
    installIOSTab: 'iPhone / iPad',
    installDesktopTab: 'Компьютер',
    androidStep1: '1. Откройте сайт на телефоне в браузере Chrome или Samsung Internet.',
    androidStep2: '2. Нажмите меню три точки (⋮) в правом верхнем углу.',
    androidStep3: '3. Выберите «Добавить на гл. экран» или «Установить приложение».',
    desktopStep1: '1. Откройте сайт в браузере Chrome или Microsoft Edge.',
    desktopStep2: '2. Нажмите на значок установки (⊕) в адресной строке браузера.',
    desktopStep3: '3. Для ПК без интернета используйте инструкцию в разделе JSON Синхрон.',
    iosGuideTitle: 'Установка на iPhone / iPad (Safari)',
    iosStep1: '1. Откройте сайт в Safari и нажмите кнопку «Поделиться» (Share ⬆) внизу.',
    iosStep2: '2. Прокрутите вниз и выберите «На экран Домой» (Add to Home Screen).',
    iosStep3: '3. Нажмите «Добавить» — приложение появится на главном экране.',
    close: 'Закрыть',
    ollamaReady: 'Офлайн ИИ',
    ollamaSetup: 'Gemma (Офлайн ИИ)',
    oneClickOfflineBtn: 'Офлайн-пакет (.json)',
  },
  vocab: {
    title: 'Незнакомые слова и Словарь',
    subtitle:
      'Введите незнакомое английское слово: получите точный перевод, уровень A1–C2, транскрипцию, произношение и примеры в предложениях.',
    switchOnline: 'Перейти к онлайн-анализу',
    switchManual: 'Добавить вручную (Офлайн)',
    openSync: 'Импорт / Экспорт JSON',
    wordPlaceholder: 'Пример: resilient, ubiquitous, breakthrough...',
    contextPlaceholder: 'Контекстное предложение (необязательно, для точности)',
    saveWord: 'Сохранить',
    addAndTranslate: 'Добавить и Перевести',
    analyzing: 'Анализируется...',
    manualTranslationPlaceholder: 'Основной перевод (обязательно)',
    manualRuPlaceholder: 'Русский перевод (необязательно)',
    manualEnPlaceholder: 'Английское определение (необязательно)',
    manualTranscriptionPlaceholder: 'Транскрипция, напр.: /rɪˈzɪliənt/',
    levelPrefix: 'Уровень',
    manualExampleEnPlaceholder: 'Пример предложения (Англ.)',
    manualExampleTkPlaceholder: 'Перевод примера',
    searchPlaceholder: 'Поиск слова или значения...',
    unknownTab: 'Не знаю',
    knownTab: 'Знаю',
    allTab: 'Все',
    allLevels: 'Все',
    emptyListTitle: 'В этом списке пока нет слов.',
    emptyListSub: 'Добавьте новое английское слово выше или перенесите через JSON.',
    knownBadge: 'Знаю',
    unknownBadge: 'Учу',
    knownWordLabel: 'Знакомое слово',
    unknownWordLabel: 'Изучаемое слово',
    correctWrongLabel: 'Верно / Ошибок',
    pronunciationLabel: 'Чтение',
    listen: 'Слушать',
    slowListen: '0.65× Медленно',
    translationHeading: 'Основной перевод',
    otherMeaningsLabel: 'Дополнительные значения',
    pronunciationNoteLabel: 'Заметка по произношению',
    examplesHeading: 'Примеры в предложениях',
    noExamples: 'Примеры предложений не добавлены.',
    markKnown: 'Выучил (в «Знаю»)',
    markUnknown: 'Вернуть в «Не знаю»',
    edit: 'Изменить',
    jsonCopy: 'Копировать JSON',
    jsonCopied: 'JSON скопирован',
    jsonDownload: 'Скачать .json',
    delete: 'Удалить',
    selectPrompt: 'Выберите слово слева для просмотра деталей или добавьте новое слово сверху.',
    editHeading: 'Редактирование слова',
    cancel: 'Отмена',
    englishWordLabel: 'Английское слово',
    partOfSpeechLabel: 'Часть речи',
    cefrLevelLabel: 'Уровень CEFR',
    primaryTranslationLabel: 'Туркменский перевод',
    russianTranslationLabel: 'Русский перевод (необязательно)',
    englishDefinitionLabel: 'Английское определение (необязательно)',
    otherMeaningsInputLabel: 'Другие значения (через запятую)',
    ipaLabel: 'IPA транскрипция',
    phoneticLabel: 'Фонетическая подсказка',
    noteLabel: 'Заметка о произношении (необязательно)',
    examplesSectionLabel: 'Примеры предложений',
    addExampleBtn: 'Добавить пример',
    examplePrefix: 'Пример',
    remove: 'Убрать',
    saveChanges: 'Сохранить изменения',
    errEmptyManual: 'Укажите перевод слова.',
    errEmptyEdit: 'Английское слово и перевод не могут быть пустыми.',
    errOfflineAdd:
      'Вы в офлайн-режиме. Вставьте JSON с онлайн-компьютера в разделе «JSON Синхрон» или добавьте вручную ниже.',
    syncingTranslations: 'Загрузка русских/английских переводов...',
    translateMissingBtn: 'Доперевести недостающие слова (RU/EN)',
    visualHeading: 'Иллюстрация слова / Картинка',
    visualHint: 'Офлайн-иллюстрация или загрузка своего фото',
    uploadImageBtn: 'Загрузить фото',
    generateImageBtn: 'Создать AI-картинку',
    resetImageBtn: 'Сбросить',
    fetchMissingImagesBtn: 'Найти фото для слов без картинок',
    fetchingImagesBtn: 'Загрузка картинок...',
    imageFallbackOfflineNote: 'Для реального фото нужен интернет или Ollama; создана локальная карточка.',
  },
  reader: {
    title: 'PDF Книга / Читалка Текстов и Переводчик',
    subtitle:
      'Загрузите PDF-книгу или вставьте текст: чтение по предложениям, перевод каждого слова при наведении и массовое добавление в словарь.',
    backToReader: 'К читалке',
    addNewBtn: 'Добавить PDF / Текст',
    composerTitle: 'Выберите PDF-книгу или вставьте текст',
    onlineBadge: 'Онлайн: 100% перевод всех слов, произношение и уровень CEFR',
    offlineBadge: 'Офлайн: разобьёт на предложения и найдёт слова в локальном словаре',
    pdfUploadLabel: 'Загрузить PDF книгу или файл (.pdf)',
    pdfPagesInfo: 'стр. · Текст выбранных страниц будет извлечён',
    pdfDefaultInfo: 'Выберите нужный диапазон страниц для автоматического извлечения',
    pdfReading: 'Чтение...',
    pdfChooseOther: 'Другой PDF',
    pdfChoose: 'Выбрать .pdf',
    pageFrom: 'Со страницы:',
    pageTo: 'До страницы (макс. 4 стр.):',
    extractPages: 'Извлечь страницы',
    extracting: 'Извлечение...',
    titlePlaceholder: 'Название текста или главы (необязательно)',
    textPlaceholder: 'Вставьте английский текст из PDF сюда или выберите .pdf файл выше...',
    autoAddLabel:
      'Автоматически добавить все новые слова в список «Не знаю» (без повторов)',
    cancel: 'Отмена',
    analyzeSubmit: 'Разобрать и Перевести',
    offlineSubmit: 'Читать офлайн',
    analyzingText: 'Разбор и перевод...',
    sentencesCount: 'предложений · Наведите на любое слово (перевод + чтение) или нажмите',
    hoverHint: 'Наведите курсор на слово для перевода',
    stopAll: 'Стоп',
    readAll: 'Озвучить всё',
    speedNormal: '1.0× Скорость',
    speedSlow: '0.72× Медленно',
    sentenceTranslationToggle: 'Перевод предложений',
    fillMissing: 'Перевести пропуски',
    fillingMissing: 'Переводим слова...',
    addAllNewWords: 'Добавить все новые слова',
    addingBatch: 'Добавление...',
    searchPlaceholder: 'Поиск слова или фразы в тексте...',
    searchNoResults: 'Предложения по вашему запросу не найдены.',
    clearSearch: 'Сбросить',
    fullTranslationHeading: 'Полный перевод',
    copyTextJson: 'Копировать JSON текста (для Офлайна)',
    copiedTextJson: 'JSON текста скопирован',
    downloadJson: 'Скачать .json',
    deleteText: 'Удалить текст',
    inspectorTitle: 'О выбранном слове',
    surfaceForm: 'Форма в тексте',
    translationLabel: 'Перевод',
    readingGuideLabel: 'Произношение',
    notFoundOnline: 'Слово не найдено в глоссарии текста — нажмите ниже для онлайн-анализа.',
    notFoundOffline: 'Слова нет в офлайн-словаре. Проанализируйте текст онлайн и перенесите JSON.',
    contextSentenceLabel: 'Предложение в контексте:',
    alreadyPrefix: 'Это слово уже есть в списке',
    alreadyInKnown: '«Знакомые слова»',
    alreadyInUnknown: '«Незнакомые слова»',
    alreadySuffix: '.',
    addToUnknownBtn: 'Добавить в «Не знаю»',
    enriching: 'Анализ...',
    emptyInspector1: 'Нажмите на любое незнакомое слово в тексте слева.',
    emptyInspector2:
      'При наведении появится перевод и произношение, а при клике вы сможете добавить слово в свой список изучения.',
    hoverNoTranslation: 'Перевод не найден — нажмите чтобы добавить',
    sentencesShowing: 'показано',
    autoLevelLabel: 'Уровень: Авто (AI)',
    noTextsForLevel: 'Для этого уровня CEFR пока нет текстов — добавьте новый.',
    comprehensionHeading: 'Вопросы на понимание текста',
    checkQuizBtn: 'Проверить ответы',
    resetQuizBtn: 'Пройти снова',
  },
  listening: {
    title: 'Аудирование (Listening)',
    subtitle: 'Аудиодиалоги и монологи по уровням A1–C2: регулируйте скорость речи и отвечайте на вопросы.',
    playBtn: 'Слушать',
    stopBtn: 'Стоп',
    prevBtn: 'Назад',
    nextBtn: 'Вперёд',
    speedLabel: 'Скорость',
    showTranscript: 'Показать текст',
    hideTranscript: 'Скрыть текст',
    showTranslation: 'Показать перевод',
    hideTranslation: 'Скрыть перевод',
    questionsHeading: 'Вопросы на понимание на слух',
    checkAnswersBtn: 'Проверить',
    retryBtn: 'Пройти снова',
    generateTitle: 'Создать новый аудиотекст (Онлайн)',
    topicPlaceholder: 'Введите тему (напр.: At the airport, Climate change)...',
    generateBtn: 'Создать аудиотекст',
    generating: 'Генерация...',
    offlineGenHint: 'Готовые треки доступны офлайн; для генерации новых нужен интернет.',
    scoreLabel: 'Результат',
    monologue: 'Монолог',
    dialogue: 'Диалог',
    emptyTracks: 'Аудиотексты для этого уровня не найдены.',
  },
  speaking: {
    title: 'Говорение и Произношение (Speaking)',
    subtitle: 'Записывайте свой голос, прослушивайте запись и сравнивайте произношение слово за словом.',
    modePrompts: 'Фразы по уровням (A1–C2)',
    modeVocab: 'Из моего словаря',
    listenRefBtn: 'Слушать образец',
    slowRefBtn: '0.7× Медленно',
    startRecBtn: 'Начать запись',
    stopRecBtn: 'Остановить',
    playMyVoiceBtn: 'Слушать мою запись',
    stopMyVoiceBtn: 'Стоп запись',
    recognizedLabel: 'Распознанная речь (Speech-to-Text)',
    accuracyLabel: 'Точность произношения',
    pronunciationTipLabel: 'Совет по произношению',
    getAiFeedbackBtn: 'AI Оценка произношения',
    analyzingFeedback: 'Анализ...',
    noMicWarning: 'Нет доступа к микрофону или браузер не поддерживает запись.',
    noSttNote: 'Если браузер не поддерживает авто-распознавание речи, прослушайте запись или введите сказанное ниже.',
    recordingActive: 'Идёт запись... Говорите в микрофон',
    clearRecordingBtn: 'Очистить',
    wordMatchHeading: 'Совпадение по словам',
    manualSpokenPlaceholder: 'Также можете ввести произнесённую фразу вручную для проверки...',
  },
  writing: {
    title: 'Письмо: Предложения и Эссе (Writing)',
    subtitle: 'Практикуйте составление предложений и эссе (A1–C2) с проверкой грамматики и оценкой.',
    modeSentence: 'Составление предложений',
    modeEssay: 'Написание текста / Эссе',
    targetWordsLabel: 'Ключевые слова',
    wordCountLabel: 'Слов',
    minWordsLabel: 'Минимум',
    draftPlaceholder: 'Напишите ваш текст на английском здесь...',
    checkWritingBtn: 'Проверить и Оценить',
    checking: 'Проверка...',
    sampleToggle: 'Показать / скрыть пример ответа',
    correctedHeading: 'Исправленный вариант',
    feedbackHeading: 'Комментарий по грамматике и стилю',
    scoreLabel: 'Оценка письма',
    historyHeading: 'История письменных работ',
    emptyHistory: 'Вы пока не отправляли письменные работы.',
    clearBtn: 'Очистить',
  },
  exams: {
    title: 'Экзамены уровня CEFR (A1–C2)',
    subtitle: 'Комплексные экзамены по лексике, грамматике, чтению и аудированию для подтверждения уровня.',
    placementBadge: 'Определение уровня',
    passRuleLabel: 'Порог сдачи',
    generateExamBtn: 'Создать новый CEFR экзамен (Онлайн)',
    generatingExam: 'Создание экзамена...',
    submitExamBtn: 'Завершить экзамен и Узнать результат',
    retakeExamBtn: 'Пересдать экзамен',
    listenAudioBtn: 'Слушать аудиовопрос',
    skillLabels: {
      vocab: 'Лексика',
      grammar: 'Грамматика',
      reading: 'Чтение',
      listening: 'Аудирование',
    },
    passedBadge: 'Сдан',
    retryNeededBadge: 'Нужна пересдача',
    recommendedLevelLabel: 'Рекомендуемый уровень CEFR',
    historyHeading: 'Результаты экзаменов CEFR',
    emptyHistory: 'Экзамены CEFR ещё не сдавались.',
    offlineGenHint: 'Офлайн доступны все базовые экзамены; для генерации нового нужен интернет.',
  },
  games: {
    title: 'Обучающие Игры и Диктант',
    subtitle:
      'Проверяйте выученные слова без подсказок, пишите аудиодиктанты и тренируйте грамматику. Ошибки автоматически возвращают слово в «Не знаю».',
    generateOnlineBtn: 'Создать вопросы по моим словам (Онлайн)',
    scopePrompt: 'Из каких слов составить тест?',
    unknownWords: 'Незнакомые слова',
    knownWords: 'Знакомые слова',
    allWords: 'Все слова',
    levelLabel: 'Уровень:',
    allLabel: 'Все',
    questionLimitLabel: 'Вопросов:',
    customLimitPlaceholder: 'Своё',
    startBtn: 'Начать →',
    backToGames: 'К играм',
    questionCounter: 'Вопрос',
    resultLabel: 'Результат',
    playAgain: 'Сыграть снова',
    promotedTitle: 'Перешли в «Знаю»',
    demotedTitle: 'Ошибки — возвращены в «Не знаю»',
    detailedResultsTitle: 'Подробные результаты и объяснения по вопросам',
    questionPrefix: 'Вопрос',
    correct: 'Верно!',
    wrong: 'Ошибка',
    yourAnswer: 'Ваш ответ',
    correctAnswer: 'Правильный ответ',
    explanationLabel: 'Объяснение',
    checkBtn: 'Проверить',
    checkingBtn: 'Проверка...',
    nextQuestionEnter: 'Следующий вопрос → (Enter)',
    seeResultsEnter: 'Посмотреть результаты (Enter)',
    listenBtn: 'Слушать',
    wordBuilderTitle: 'Слово в Предложении',
    wordBuilderSub: 'Пропуск в контексте и перевод',
    wordBuilderDesc:
      'Посмотрите на перевод предложения ниже и впишите по памяти пропущенное английское слово в предложение.',
    wordBuilderPlaceholder: 'Впишите пропущенное английское слово (Enter = Проверить)...',
    wordBuilderNoHintNote: 'Без подсказок букв — подберите пропущенное слово по переводу предложения',
    recallSentenceLabel: 'Перевод предложения:',
    sentenceTranslateTitle: 'Перевод Предложений',
    sentenceTranslateSub: 'Перевод на английский',
    sentenceTranslateDesc:
      'Переведите предложение на английский язык и получите грамматическое объяснение.',
    sentenceTranslatePlaceholder: 'Введите перевод на английском (Enter = Проверить)...',
    grammarBlankTitle: 'Грамматика: Пропуски',
    grammarBlankSub: 'Вставка правильной формы в контекст',
    grammarBlankDesc:
      'Определите нужное время или слово в предложении, впишите в пропуск и проверьте результат.',
    grammarBlankPlaceholder: 'Впишите пропущенное слово (Enter = Проверить)...',
    multipleChoiceTitle: 'Быстрый Выбор',
    multipleChoiceSub: 'Выбор правильного значения из 4 вариантов',
    multipleChoiceDesc:
      'Быстро выбирайте точный перевод случайных английских слов для закрепления памяти.',
    dictationTitle: 'Аудиодиктант (Слушай и Пиши)',
    dictationSub: 'Скорость речи, перемотка и проверка ошибок',
    dictationDesc:
      'Слушайте слова или связные тексты с регулировкой скорости и перемоткой вперёд/назад, затем получите оценку и разбор ошибок.',
    matchingPairsTitle: 'Найти Пару',
    matchingPairsSub: 'Сопоставление слова и перевода',
    matchingPairsDesc:
      'Быстро соедините английские слова с их правильными переводами для тренировки внимания.',
    matchingInstruction: 'Выберите английское слово слева, затем нажмите его правильный перевод справа.',
    repeatUntilMasteredLabel: 'Повторять ошибки до 100%',
    repeatUntilMasteredHint:
      'Ошибочные слова будут повторяться по кругу, пока вы не ответите правильно на 100%',
    retryPassBadge: 'Повторный раунд',
    repeatMissedEnter: 'Повторить ошибки → (Enter)',
    mastered100Badge: '100% освоено',
    firstTryScoreLabel: 'С первой попытки',
    passLabel: 'Раунд',
    dictationModeWords: 'Диктант по словам',
    dictationModePassages: 'Диктант по предложениям / текстам',
    dictationSpeedLabel: 'Скорость речи:',
    dictationRewind: 'Назад',
    dictationRepeat: 'Повтор',
    dictationForward: 'Вперёд',
    dictationPlayAll: 'Читать подряд',
    dictationPause: 'Пауза',
    dictationAutoNext: 'Автопереход к следующей части',
    dictationChunkLabel: 'Часть',
    dictationInputPlaceholder:
      'Пока диктор читает текст, записывайте сюда всё, что слышите...',
    dictationGradeBtn: 'Проверить диктант и Выставить оценку',
    dictationGradeTitle: 'Оценка диктанта и разбор ошибок',
    dictationExactWords: 'Точных слов',
    dictationWrongWords: 'Ошибки написания',
    dictationMissingWords: 'Пропущено',
    dictationExtraWords: 'Лишних',
    dictationNextPassage: 'Следующий диктант →',
    dictationDiffLegend: 'Зелёный = верно · Красный = ошибка (рядом верное) · Жёлтый = пропущено',
    dictationHintMeaning: 'Подсказка смысла:',
    dictationEmptyWarn: 'Пожалуйста, введите текст диктанта перед проверкой.',
    hintPrefix: 'Подсказка:',
    writeMissingPrompt: 'Впишите правильное слово в пропуск',
    translatePrompt: 'Переведите на английский',
    gamePromptLangLabel: 'Язык подсказок в играх:',
  },
  tasks: {
    title: 'Ежедневные Задания и Прогресс',
    subtitle:
      'Каждый день проходите пошаговые задания по словам и грамматике. Сдав тест текущего этапа (≥80%), вы открываете следующий этап.',
    todayLabel: 'Сегодняшняя дата',
    stageProgressLabel: 'Открытый этап',
    passedCountLabel: 'Пройдено этапов',
    completedDaysLabel: 'Завершённых дней',
    passRuleBanner:
      'Правило: Наберите не менее 80% в тесте текущего задания, чтобы открыть следующее. Темы с низким баллом сохраняются в списке слабых тем.',
    lockedLabel: 'Закрыто (сдайте предыдущий этап)',
    passedLabel: 'Сдано',
    activeLabel: 'Текущее задание',
    retryNeededLabel: 'Нужно пересдать',
    stagePrefix: 'Этап',
    startTaskTest: 'Пройти тест задания',
    retakeTaskTest: 'Пересдать тест',
    bestScoreLabel: 'Лучший',
    attemptsLabel: 'Попыток',
    vocabTag: 'Словарный запас',
    grammarTag: 'Грамматика',
    dictationTag: 'Диктант',
    weakTopicsTitle: 'Слабые темы (Низкий результат)',
    weakTopicsSub: 'Темы, по которым ваш средний или последний результат ниже 80%',
    noWeakTopics: 'Пока нет слабых тем — по всем проверенным темам у вас ≥80%!',
    accuracyLabel: 'Точность',
    drillTopicBtn: 'Тренировать тему',
    needsAttentionBadge: 'Повторить (<80%)',
    strongBadge: 'Отлично (≥80%)',
    testHeaderBack: 'Назад к заданиям',
    submitTaskTest: 'Завершить и проверить тест',
    testResultPassedTitle: 'Отлично! Задание выполнено и следующий этап открыт!',
    testResultFailedTitle: 'Для перехода на следующий этап нужно ≥80%',
    testResultPassedDesc: 'Статистика по теме обновлена.',
    testResultFailedDesc: 'Изучите разбор ошибок и пересдайте это задание.',
    nextUnlockedBtn: 'Перейти к следующему этапу →',
    retakeNowBtn: 'Пересдать сейчас',
    backToPlanBtn: 'К плану дня',
    questionPrefix: 'Вопрос',
    placeholderAnswer: 'Введите ваш ответ...',
    generateDailyBtn: 'Создать дополнительное задание (Онлайн)',
    generatingDaily: 'Генерация...',
  },
  stats: {
    title: 'Статистика и Прогресс',
    subtitle:
      'Отслеживайте количество выученных слов, время учёбы, слабые темы, уровни CEFR и ежедневную активность.',
    testKnowledgeBtn: 'Проверить знания',
    knownKpi: 'Знакомые слова',
    knownSubPrefix: '',
    knownSubSuffix: '% от всех слов',
    unknownKpi: 'Незнакомые слова',
    unknownSub: 'Нужно учить и повторять',
    addedTodayKpi: 'Добавлено сегодня',
    totalWordsSub: 'Всего',
    studyTimeKpi: 'Время учёбы',
    totalStudySub: 'Всего',
    accuracyKpi: 'Точность тестов · Уровень',
    cefrBreakdownTitle: 'Словарный запас по уровням CEFR (A1–C2)',
    knownOverTotal: 'Знаю / Всего',
    grammarToeflTitle: 'Уровни грамматики и статистика TOEFL 5.0+',
    grammarToeflSub:
      'Баллы по тестам Beginner → Advanced, оценка TOEFL (1.0–6.0) и уведомления о пересдаче',
    highestToefl: 'Макс. TOEFL:',
    goToExamsBtn: 'К экзаменам уровня',
    weakTopicsTitle: 'Статистика по темам и Слабые темы',
    weakTopicsSub: 'Темы из заданий, игр и грамматики с наибольшим числом ошибок',
    weakTopicsEmpty: 'Тесты по темам ещё не пройдены. Начните с «Заданий» или «Игр».',
    practiceWeakBtn: 'Тренировать',
    heatmapTitle: 'Календарь ежедневной активности (6 месяцев)',
    heatmapSub: 'Нажмите на любой день, чтобы увидеть добавленные слова, время учёбы и скачать JSON',
    streakLabel: 'Серия:',
    daysUnit: 'дн.',
    lessLabel: 'Меньше',
    moreLabel: 'Больше',
    hoverPrompt: 'Наведите на ячейку или нажмите для выбора дня.',
    activeDaysLabel: 'Активные дни:',
    todayLabel: 'Сегодня',
    addedTodayHeader: 'Добавлено сегодня',
    addedOnDateSuffix: '— добавленные слова',
    copyDayJson: 'Копировать JSON дня',
    copiedDayJson: 'JSON дня скопирован',
    downloadJson: 'Скачать .json',
    noWordsDay:
      'В этот день слова не добавлялись. Добавьте новые слова в словаре или выберите активный день в календаре.',
    masteryProgressTitle: 'Прогресс освоения',
    knownWordLabel: 'знаю',
    unknownWordLabel: 'не знаю',
    unknownTableTitle: 'Список незнакомых слов',
    knownTableTitle: 'Список знакомых слов',
    searchWordsPlaceholder: 'Поиск слова или перевода...',
    noMatchingWords: 'Слова по запросу не найдены.',
    colEnglishWord: 'Английское слово',
    colLevel: 'Уровень',
    colMeaning: 'Значение',
    colCorrectWrong: 'Верно / Ошибок',
    colAudio: 'Звук',
    recentTestsTitle: 'Недавние результаты тестов',
    noTestsYet: 'Пока нет завершённых игр или тестов.',
    demotedPrefix: 'Возвращены в незнакомые:',
    daySearchPlaceholder: 'Поиск среди слов дня...',
    passedLabel: 'Сдан',
    retakeLabel: 'Пересдать',
    notTakenLabel: 'Не сдан',
    skillsOverviewTitle: 'Статистика по всем 8 навыкам и Заданиям',
    skillsOverviewSub: 'Общий прогресс по Словарю, Грамматике, Аудированию, Говорению, Чтению, Письму, Играм и Экзаменам',
    mistakeJournalTitle: 'Журнал ошибок и Разбор',
    mistakeJournalSub: 'Все допущенные ошибки по каждому разделу автоматически собираются здесь',
    mistakeFilterAll: 'Все разделы',
    mistakeEmpty: 'Ошибок пока не зафиксировано — пройдите практику или тест.',
    clearAllMistakesBtn: 'Очистить журнал',
    yourAnswerLabel: 'Ваш ответ',
    expectedAnswerLabel: 'Правильно',
    coachTitle: 'Персональный учебный советник (по ошибкам)',
    coachSub: 'Мгновенный офлайн-анализ или глубокий совет от Gemini / Ollama Gemma',
    askAiCoachBtn: 'Совет от ИИ (Gemini / Gemma)',
    askingAiCoach: 'Анализ ошибок...',
    coachAiBadge: 'Совет ИИ',
    coachOfflineBadge: 'Офлайн-анализ',
    coachRecsTitle: 'Персональные рекомендации',
    coachPatternsTitle: 'Повторяющиеся ошибки',
    skillVocab: 'Словарь',
    skillGrammar: 'Грамматика',
    skillListening: 'Аудирование',
    skillSpeaking: 'Говорение',
    skillReading: 'Чтение',
    skillWriting: 'Письмо',
    skillGames: 'Игры и Диктант',
    skillExams: 'CEFR Экзамены',
    skillTasks: 'Задания дня',
  },
  sync: {
    title: 'Онлайн ↔ Офлайн JSON Синхронизация',
    subtitle:
      'Копируйте новые слова и тексты в JSON на онлайн-компьютере, а на офлайн-компьютере просто перетащите файл или вставьте текст JSON.',
    importTitle: '1. Принять JSON (добавить на офлайн-компьютер)',
    pasteOrJson: 'Вставка или .json',
    dropTitle: 'Перетащите .json файл сюда или нажмите для выбора',
    dropSub: 'Одно слово, список слов, текст с глоссарием или полный архив распознаются автоматически',
    pasteLabel: 'Или вставьте текст JSON напрямую (без сохранения файла):',
    pasteFromClipboard: 'Вставить из буфера',
    pastePlaceholder: '{"dilciSync": 1, "words": [ ... ]} — Вставьте через Ctrl+V для автоимпорта!',
    autoClearHint: 'После импорта поле автоматически очищается.',
    acceptBtn: 'Принять и добавить JSON',
    exportTitle: '2. Создать и скопировать JSON (с онлайн-компьютера)',
    exportSub: 'Скопируйте или скачайте новые слова, тексты или результаты грамматики для переноса в офлайн.',
    unknownBoxTitle: 'Незнакомые слова',
    unknownBoxSub: 'Переносит изучаемые слова с переводами, транскрипцией и примерами.',
    latestTextPrefix: 'Последний текст:',
    latestTextSub: 'Переносит переводы предложений и пословный глоссарий.',
    grammarBoxTitle: 'Грамматика (Тесты + Результаты)',
    grammarBoxSub: 'Тесты Beginner → Advanced, баллы TOEFL и статистика тем.',
    fullBundleTitle: 'Полная резервная копия (Всё)',
    fullBundleSub: 'Все слова, тексты, тесты, ежедневные задания и время учёбы.',
    copyJson: 'Копировать JSON',
    copied: 'Скопировано',
    copyTextJson: 'Копировать JSON текста',
    copyGrammarJson: 'Копировать грамматику',
    copyAllJson: 'Копировать всё',
    downloadJson: 'Скачать .json',
    prepareAllBtn: 'Заполнить все переводы (TK/RU/EN)',
    preparingAll: 'Готовим все переводы на 3 языках (TK/RU/EN)...',
    multilangReadyBadge: 'Все слова и тексты готовы на 3 языках (TK / RU / EN)!',
    multilangMissingHint: 'Не хватает переводов TK/RU/EN для офлайна:',
    allWordsBoxTitle: 'Все слова (Знаю + Не знаю)',
    allWordsBoxSub: 'Экспортирует весь словарь с переводами на TK, RU и EN и примерами.',
    readerBoxTitle: 'Все данные читалки (PDF / Тексты)',
    readerBoxSub: 'Все тексты из читалки, переводы предложений (TK/RU) и пословные глоссарии (TK/RU/EN).',
    downloadAllTexts: 'Скачать всё из читалки .json',
    downloadLatestText: 'Только последний .json',
    copyAllTexts: 'Копировать все тексты',
    guideTitle: 'Как установить на офлайн-компьютер?',
    method1Title: 'Способ 1: Через браузер как PWA (проще всего)',
    method1Intro: 'Если офлайн-компьютер может подключиться к интернету один раз:',
    method1Step1: 'Откройте сайт в Google Chrome или Microsoft Edge.',
    method1Step2: 'Нажмите «Установить офлайн» вверху или значок установки в адресной строке.',
    method1Step3: 'После установки приложение запускается с рабочего стола полностью без интернета.',
    method2Title: 'Способ 2: На компьютер без интернета (через USB)',
    method2Step1: 'На онлайн-компьютере выполните npm install и npm run build.',
    method2Step2: 'Перенесите папку проекта (dist/ + node_modules/) на офлайн-компьютер через флешку (нужен Node.js).',
    method2Step3: 'Запустите npm start, откройте http://localhost:3000 и установите как приложение.',
    oneClickHeroTitle: 'Скачать весь Офлайн-пакет в 1 клик (.json)',
    oneClickHeroSub: 'Автоматически допереведёт (TK/RU/EN), загрузит недостающие картинки слов и соберёт весь прогресс, тесты и ошибки в один файл.',
    oneClickDownloadBtn: 'Скачать всё для Офлайна (.json)',
    oneClickPreparing: 'Подготовка переводов и картинок...',
    oneClickImagesProgress: 'Загрузка картинок...',
    includeImagesToggle: 'Автоматически загрузить картинки для слов',
    importModeLabel: 'Режим импорта:',
    importModeMerge: 'Объединить (Добавить)',
    importModeMirror: 'Точная копия (1:1 как на онлайн-ПК)',
    importModeMergeHint: 'Сохраняет текущие данные и добавляет новые без дубликатов.',
    importModeMirrorHint: 'Полностью синхронизирует офлайн-ПК с файлом (язык, картинки, статусы слов, вся статистика).',
    ollamaCardTitle: 'Офлайн ИИ-модель (Ollama / Gemma)',
    ollamaCardSub: 'Подключите локальную модель Ollama (напр. gemma3:4b), чтобы все функции ИИ работали без интернета.',
    ollamaEnableLabel: 'Включить Ollama Офлайн ИИ',
    ollamaUrlLabel: 'Адрес Ollama (URL)',
    ollamaModelLabel: 'Модель (напр. gemma3:4b, gemma2:9b)',
    ollamaTestBtn: 'Проверить и загрузить модели',
    ollamaTesting: 'Проверка...',
    ollamaProviderLabel: 'Выбор ИИ:',
    ollamaModeAuto: 'Авто (Онлайн: Gemini · Офлайн: Ollama)',
    ollamaModeOllama: 'Только Ollama (Gemma)',
    ollamaModeGemini: 'Только Gemini (Онлайн)',
    ollamaCorsNote: 'Совет: для прямого подключения из браузера запускайте Ollama с OLLAMA_ORIGINS=*.',
    missingImagesCountLabel: 'Слов без картинок:',
  },
  grammar: {
    title: 'Грамматика и Определение Уровня',
    subtitle: 'Разделы по книге Р. Мёрфи «Essential Grammar in Use (4th Ed.)» и экзамены перехода A1 → A2 → B1 → B2.',
    unitsTab: 'Юниты книги (Units 1–115)',
    challengesTab: 'Тесты сложности (Beginner → Advanced)',
    examsTab: 'Экзамены уровня (A1 → A2 → B2)',
    verifiedLevelPrefix: 'Подтверждённый уровень · Цель TOEFL: 5.0+ / 6.0',
    toeflGoalSuffix: 'Подготовка к TOEFL 5.0+',
    highestToeflPrefix: 'Макс. TOEFL:',
    retakeWarningTitle: 'Уведомление (нужна пересдача): для цели TOEFL 5.0+ пересдайте следующие тесты:',
    retakeBtn: 'Пересдать →',
    passedNoticeTitle: 'Уведомление TOEFL 5.0+: все текущие тесты пройдены успешно!',
    allLevels: 'Все',
    markLearned: 'Отметить как изученный',
    learnedBadge: 'Изучен',
    formulaLabel: 'Основная формула',
    rulesLabel: 'Основные правила',
    examplesLabel: 'Примеры предложений',
    exercisesHeading: 'Упражнения по разделу',
    checkBtn: 'Проверить',
    answerPlaceholder: 'Введите ответ...',
    correctLabel: 'Верно!',
    wrongLabel: 'Ошибка — Правильный ответ:',
    goToChallengesBtn: 'Тесты Beginner → Advanced',
    generateExtraBtn: 'Создать доп. вопросы',
  },
};

const EN: TranslationsShape = {
  nav: {
    home: 'Home',
    vocabulary: 'Vocabulary',
    grammar: 'Grammar',
    listening: 'Listening',
    speaking: 'Speaking',
    reader: 'Reading',
    writing: 'Writing',
    games: 'Games',
    exams: 'Exams',
    tasks: 'Daily Tasks',
    stats: 'Statistics',
    lightTheme: 'Light',
    darkTheme: 'Dark',
    toLightAria: 'Switch to light theme',
    toDarkAria: 'Switch to dark theme',
    mainNavAria: 'Main sections',
    mobileNavAria: 'Mobile sections',
  },
  topbar: {
    onlineMode: 'Online mode',
    offlineMode: 'Offline mode',
    today: 'Today',
    total: 'Total',
    jsonSync: 'JSON Sync',
    langLabel: 'Lang',
    meaningLangLabel: 'Word meanings:',
    meaningOptTk: 'Turkmen',
    meaningOptRu: 'Russian',
    meaningOptEn: 'English def.',
    installApp: 'Install Offline (App)',
    installIOS: 'Install Offline (iOS)',
    installModalTitle: 'Install Offline App (Mobile & Desktop)',
    installModalSub: 'Add Dilçi to your phone home screen for instant 100% offline study anywhere.',
    installNowBtn: 'Install App Now',
    installReadyHint: 'Your browser supports one-tap installation. Tap below!',
    installOfflineCacheLabel: 'Cached locally for offline:',
    installAndroidTab: 'Android Phone',
    installIOSTab: 'iPhone / iPad',
    installDesktopTab: 'Desktop PC',
    androidStep1: '1. Open this site on your phone in Google Chrome or Samsung Internet.',
    androidStep2: '2. Tap the 3-dot menu (⋮) in the top-right corner.',
    androidStep3: '3. Choose "Install app" or "Add to Home screen" to run like a native app.',
    desktopStep1: '1. Open this site in Google Chrome or Microsoft Edge.',
    desktopStep2: '2. Click the Install icon (⊕) inside the browser address bar.',
    desktopStep3: '3. For air-gapped PCs, follow the USB / JSON guide inside JSON Sync.',
    iosGuideTitle: 'Install on iPhone / iPad (Safari)',
    iosStep1: '1. Open in Safari and tap the Share (⬆) button on the toolbar.',
    iosStep2: '2. Scroll down and tap "Add to Home Screen".',
    iosStep3: '3. Tap "Add" — Dilçi will open full-screen offline anytime.',
    close: 'Close',
    ollamaReady: 'Offline AI',
    ollamaSetup: 'Gemma (Offline AI)',
    oneClickOfflineBtn: '1-Click Offline (.json)',
  },
  vocab: {
    title: 'My Unknown Words & Dictionary',
    subtitle:
      'Enter any unfamiliar English word to get accurate translations, CEFR level (A1–C2), IPA transcription, pronunciation, and real context sentences.',
    switchOnline: 'Switch to online analysis',
    switchManual: 'Add manually (Offline)',
    openSync: 'Import / Export JSON',
    wordPlaceholder: 'Example: resilient, ubiquitous, breakthrough...',
    contextPlaceholder: 'Context sentence (optional, for higher accuracy)',
    saveWord: 'Save Word',
    addAndTranslate: 'Add & Analyze',
    analyzing: 'Analyzing...',
    manualTranslationPlaceholder: 'Primary translation (required)',
    manualRuPlaceholder: 'Russian translation (optional)',
    manualEnPlaceholder: 'English definition (optional)',
    manualTranscriptionPlaceholder: 'IPA transcription, e.g. /rɪˈzɪliənt/',
    levelPrefix: 'Level',
    manualExampleEnPlaceholder: 'Example sentence (English)',
    manualExampleTkPlaceholder: 'Example sentence translation',
    searchPlaceholder: 'Search word or meaning...',
    unknownTab: 'Unknown',
    knownTab: 'Known',
    allTab: 'All',
    allLevels: 'All',
    emptyListTitle: 'No words in this list yet.',
    emptyListSub: 'Add a new English word above or import via JSON Sync.',
    knownBadge: 'Known',
    unknownBadge: 'Unknown',
    knownWordLabel: 'Known word',
    unknownWordLabel: 'Unknown word',
    correctWrongLabel: 'Correct / Wrong',
    pronunciationLabel: 'Pronunciation',
    listen: 'Listen',
    slowListen: '0.65× Slow',
    translationHeading: 'Primary Meaning',
    otherMeaningsLabel: 'Additional meanings',
    pronunciationNoteLabel: 'Pronunciation note',
    examplesHeading: 'Usage in Sentences',
    noExamples: 'No example sentences added yet.',
    markKnown: 'Mastered (Move to Known)',
    markUnknown: 'Move back to Unknown',
    edit: 'Edit',
    jsonCopy: 'Copy JSON',
    jsonCopied: 'JSON copied',
    jsonDownload: 'Download .json',
    delete: 'Delete',
    selectPrompt: 'Select a word on the left to inspect details, or add a new word above.',
    editHeading: 'Edit Word',
    cancel: 'Cancel',
    englishWordLabel: 'English word',
    partOfSpeechLabel: 'Part of speech',
    cefrLevelLabel: 'CEFR Level',
    primaryTranslationLabel: 'Turkmen translation',
    russianTranslationLabel: 'Russian translation (optional)',
    englishDefinitionLabel: 'English definition (optional)',
    otherMeaningsInputLabel: 'Other meanings (comma separated)',
    ipaLabel: 'IPA transcription',
    phoneticLabel: 'Phonetic guide',
    noteLabel: 'Pronunciation note (optional)',
    examplesSectionLabel: 'Example sentences',
    addExampleBtn: 'Add example',
    examplePrefix: 'Example',
    remove: 'Remove',
    saveChanges: 'Save changes',
    errEmptyManual: 'Please enter a translation.',
    errEmptyEdit: 'English word and translation cannot be empty.',
    errOfflineAdd:
      'You are offline. Paste JSON from an online device in JSON Sync, or add manually below.',
    syncingTranslations: 'Translating words to Russian/English...',
    translateMissingBtn: 'Auto-translate missing RU/EN meanings',
    visualHeading: 'Word Visual & Illustration',
    visualHint: 'Offline vector card or upload your own photo',
    uploadImageBtn: 'Upload photo',
    generateImageBtn: 'Generate AI visual',
    resetImageBtn: 'Reset',
    fetchMissingImagesBtn: 'Fetch photos for missing words',
    fetchingImagesBtn: 'Fetching photos...',
    imageFallbackOfflineNote: 'Real photos need internet or Ollama; created local visual card.',
  },
  reader: {
    title: 'PDF Book / Text Reader & Translator',
    subtitle:
      'Upload a PDF book or paste text: reads sentence by sentence, shows word meanings & pronunciation on hover, and adds new words without duplicates.',
    backToReader: 'Back to reader',
    addNewBtn: 'Add PDF / Text',
    composerTitle: 'Upload a PDF book or paste English text',
    onlineBadge: 'Online: 100% word glossary, pronunciation & CEFR levels generated',
    offlineBadge: 'Offline: Splits into sentences & looks up local vocabulary',
    pdfUploadLabel: 'Upload PDF book or document (.pdf)',
    pdfPagesInfo: 'pages · Selected page range will be extracted',
    pdfDefaultInfo: 'Select any page range to extract text automatically',
    pdfReading: 'Reading...',
    pdfChooseOther: 'Change PDF',
    pdfChoose: 'Choose .pdf',
    pageFrom: 'From page:',
    pageTo: 'To page (max 4 pages):',
    extractPages: 'Extract pages',
    extracting: 'Extracting...',
    titlePlaceholder: 'Title or chapter name (optional)',
    textPlaceholder: 'Paste English text from a PDF here or select a .pdf file above...',
    autoAddLabel:
      'Automatically add all new words to Unknown list (skips words already saved)',
    cancel: 'Cancel',
    analyzeSubmit: 'Analyze & Translate',
    offlineSubmit: 'Open Offline',
    analyzingText: 'Analyzing & translating...',
    sentencesCount: 'sentences · Hover any word for meaning + pronunciation, or click to save',
    hoverHint: 'Hover over any word for instant meaning',
    stopAll: 'Stop',
    readAll: 'Read All',
    speedNormal: '1.0× Speed',
    speedSlow: '0.72× Slow',
    sentenceTranslationToggle: 'Sentence translation',
    fillMissing: 'Translate missing words',
    fillingMissing: 'Translating words...',
    addAllNewWords: 'Add all new words',
    addingBatch: 'Adding...',
    searchPlaceholder: 'Search word or sentence in text...',
    searchNoResults: 'No sentences matched your search.',
    clearSearch: 'Clear',
    fullTranslationHeading: 'Full Passage Overview / Translation',
    copyTextJson: 'Copy Text JSON (for Offline)',
    copiedTextJson: 'Text JSON copied',
    downloadJson: 'Download .json',
    deleteText: 'Delete text',
    inspectorTitle: 'Selected Word Inspector',
    surfaceForm: 'Form in text',
    translationLabel: 'Meaning / Translation',
    readingGuideLabel: 'Reading guide',
    notFoundOnline: 'Not in local glossary yet — click below to analyze online.',
    notFoundOffline: 'Not in offline glossary. Analyze this text online and transfer via JSON.',
    contextSentenceLabel: 'Context sentence:',
    alreadyPrefix: 'This word is already in your',
    alreadyInKnown: 'Known Words',
    alreadyInUnknown: 'Unknown Words',
    alreadySuffix: 'list.',
    addToUnknownBtn: 'Add to Unknown Words',
    enriching: 'Analyzing...',
    emptyInspector1: 'Click any unfamiliar word in the text on the left.',
    emptyInspector2:
      'Hovering shows its translation and pronunciation; clicking lets you add it directly to your study list.',
    hoverNoTranslation: 'No translation cached — click to add',
    sentencesShowing: 'showing',
    autoLevelLabel: 'Level: Auto (AI)',
    noTextsForLevel: 'No passages at this CEFR level yet — add one above.',
    comprehensionHeading: 'Reading Comprehension Check',
    checkQuizBtn: 'Check Answers',
    resetQuizBtn: 'Try Again',
  },
  listening: {
    title: 'Listening Comprehension',
    subtitle: 'Graded A1–C2 monologues & dialogues with speed controls, transcripts, and comprehension checks.',
    playBtn: 'Play',
    stopBtn: 'Stop',
    prevBtn: 'Previous',
    nextBtn: 'Next',
    speedLabel: 'Speed',
    showTranscript: 'Show transcript',
    hideTranscript: 'Hide transcript',
    showTranslation: 'Show translation',
    hideTranslation: 'Hide translation',
    questionsHeading: 'Listening Comprehension Questions',
    checkAnswersBtn: 'Check Answers',
    retryBtn: 'Retry',
    generateTitle: 'Generate New Audio Passage (Online)',
    topicPlaceholder: 'Enter a topic (e.g. At the airport, Climate change)...',
    generateBtn: 'Generate Track',
    generating: 'Generating...',
    offlineGenHint: 'Built-in tracks work 100% offline; connect online to generate custom tracks.',
    scoreLabel: 'Score',
    monologue: 'Monologue',
    dialogue: 'Dialogue',
    emptyTracks: 'No listening tracks found for this level.',
  },
  speaking: {
    title: 'Speaking & Pronunciation Lab',
    subtitle: 'Record your voice, play it back, and compare your pronunciation word by word.',
    modePrompts: 'Graded Phrases (A1–C2)',
    modeVocab: 'My Vocabulary Words',
    listenRefBtn: 'Listen Model',
    slowRefBtn: '0.7× Slow',
    startRecBtn: 'Start Recording',
    stopRecBtn: 'Stop Recording',
    playMyVoiceBtn: 'Play My Voice',
    stopMyVoiceBtn: 'Stop Playback',
    recognizedLabel: 'Recognized Speech (Speech-to-Text)',
    accuracyLabel: 'Pronunciation Accuracy',
    pronunciationTipLabel: 'Pronunciation tip',
    getAiFeedbackBtn: 'Get AI Coaching',
    analyzingFeedback: 'Analyzing...',
    noMicWarning: 'Microphone access was denied or is unsupported in this browser.',
    noSttNote: 'If speech recognition is unavailable offline, listen to your recording or type what you said below.',
    recordingActive: 'Recording... Speak clearly into your microphone',
    clearRecordingBtn: 'Clear',
    wordMatchHeading: 'Word-by-Word Match',
    manualSpokenPlaceholder: 'Optionally type what you spoke to check word accuracy...',
  },
  writing: {
    title: 'Writing Studio: Sentences & Essays',
    subtitle: 'Practice building sentences and essays across A1–C2 with grammar correction and scoring.',
    modeSentence: 'Sentence Writing',
    modeEssay: 'Essay / Paragraph',
    targetWordsLabel: 'Target words',
    wordCountLabel: 'Word count',
    minWordsLabel: 'Min',
    draftPlaceholder: 'Write your English response here...',
    checkWritingBtn: 'Check & Grade Writing',
    checking: 'Checking...',
    sampleToggle: 'Show / hide sample answer',
    correctedHeading: 'Corrected Version',
    feedbackHeading: 'Grammar & Style Feedback',
    scoreLabel: 'Writing Score',
    historyHeading: 'Recent Writing Submissions',
    emptyHistory: 'No writing submissions graded yet.',
    clearBtn: 'Clear',
  },
  exams: {
    title: 'CEFR Level Exams (A1–C2)',
    subtitle: 'Comprehensive multi-skill assessments covering Vocabulary, Grammar, Reading, and Listening.',
    placementBadge: 'Placement Test',
    passRuleLabel: 'Pass mark',
    generateExamBtn: 'Generate New CEFR Exam (Online)',
    generatingExam: 'Generating exam...',
    submitExamBtn: 'Submit Exam & Get Level',
    retakeExamBtn: 'Retake Exam',
    listenAudioBtn: 'Play Listening Audio',
    skillLabels: {
      vocab: 'Vocabulary',
      grammar: 'Grammar',
      reading: 'Reading',
      listening: 'Listening',
    },
    passedBadge: 'Passed',
    retryNeededBadge: 'Retake needed',
    recommendedLevelLabel: 'Recommended CEFR Level',
    historyHeading: 'CEFR Exam History',
    emptyHistory: 'No CEFR exams completed yet.',
    offlineGenHint: 'Built-in CEFR exams work 100% offline; connect online to generate new papers.',
  },
  games: {
    title: 'Practice Games & Audio Dictation',
    subtitle:
      'Test your memory without letter hints, practice audio dictation with speed & rewind controls, and drill grammar. Missed words return to Unknown.',
    generateOnlineBtn: 'Generate grammar questions from my words',
    scopePrompt: 'Which vocabulary pool to test?',
    unknownWords: 'Unknown words',
    knownWords: 'Known words',
    allWords: 'All words',
    levelLabel: 'Level:',
    allLabel: 'All',
    questionLimitLabel: 'Questions:',
    customLimitPlaceholder: 'Custom',
    startBtn: 'Start →',
    backToGames: 'Back to Games',
    questionCounter: 'Question',
    resultLabel: 'Result',
    playAgain: 'Play Again',
    promotedTitle: 'Promoted to Known',
    demotedTitle: 'Missed — Returned to Unknown',
    detailedResultsTitle: 'Detailed Answers & Explanations',
    questionPrefix: 'Question',
    correct: 'Correct!',
    wrong: 'Incorrect',
    yourAnswer: 'Your answer',
    correctAnswer: 'Correct answer',
    explanationLabel: 'Explanation',
    checkBtn: 'Check',
    checkingBtn: 'Checking...',
    nextQuestionEnter: 'Next question → (Enter)',
    seeResultsEnter: 'View results (Enter)',
    listenBtn: 'Listen',
    wordBuilderTitle: 'Word Recall in Context',
    wordBuilderSub: 'Sentence gap & translation clue',
    wordBuilderDesc:
      'Read the English sentence with a blank and its translation below, then type the missing word from memory.',
    wordBuilderPlaceholder: 'Type the missing English word (Enter = Check)...',
    wordBuilderNoHintNote: 'Use the sentence translation below to recall the missing English word',
    recallSentenceLabel: 'Sentence translation:',
    sentenceTranslateTitle: 'Sentence Translation',
    sentenceTranslateSub: 'Translate into English',
    sentenceTranslateDesc:
      'Translate the sentence into natural English and receive detailed grammar feedback.',
    sentenceTranslatePlaceholder: 'Write your English translation (Enter = Check)...',
    grammarBlankTitle: 'Grammar Fill-in-Blank',
    grammarBlankSub: 'Choose & type the right form',
    grammarBlankDesc:
      'Identify the correct tense or word for the gap in context and review explanations.',
    grammarBlankPlaceholder: 'Type the missing word (Enter = Check)...',
    multipleChoiceTitle: 'Quick Multiple Choice',
    multipleChoiceSub: 'Pick the right meaning from 4 options',
    multipleChoiceDesc:
      'Test fast recognition of randomized words from your study list.',
    dictationTitle: 'Audio Dictation Studio',
    dictationSub: 'Speed, rewind/forward & mistake diff',
    dictationDesc:
      'Listen to words or full passages with slow/fast speed and rewind/forward controls, then grade your spelling word-by-word.',
    matchingPairsTitle: 'Matching Pairs',
    matchingPairsSub: 'Match words & meanings',
    matchingPairsDesc:
      'Pair English words with their meanings quickly to reinforce recall.',
    matchingInstruction: 'Select an English word on the left, then click its matching meaning on the right.',
    repeatUntilMasteredLabel: 'Repeat missed until 100%',
    repeatUntilMasteredHint:
      'Missed items keep repeating in new rounds until you get 100% of your selected words right',
    retryPassBadge: 'Retry round',
    repeatMissedEnter: 'Repeat missed → (Enter)',
    mastered100Badge: '100% mastered',
    firstTryScoreLabel: 'First-try accuracy',
    passLabel: 'Round',
    dictationModeWords: 'Word Dictation',
    dictationModePassages: 'Sentence / Passage Dictation',
    dictationSpeedLabel: 'Playback speed:',
    dictationRewind: 'Rewind',
    dictationRepeat: 'Repeat',
    dictationForward: 'Forward',
    dictationPlayAll: 'Play Continuous',
    dictationPause: 'Stop',
    dictationAutoNext: 'Auto-advance chunks',
    dictationChunkLabel: 'Chunk',
    dictationInputPlaceholder:
      'Type everything you hear while the audio plays...',
    dictationGradeBtn: 'Grade Dictation & Show Mistakes',
    dictationGradeTitle: 'Dictation Grade & Word-by-Word Check',
    dictationExactWords: 'Exact words',
    dictationWrongWords: 'Misspelled',
    dictationMissingWords: 'Missing',
    dictationExtraWords: 'Extra',
    dictationNextPassage: 'Next Dictation →',
    dictationDiffLegend: 'Green = exact · Red = typo (expected shown) · Amber = missed word',
    dictationHintMeaning: 'Meaning cue:',
    dictationEmptyWarn: 'Please type what you heard before grading.',
    hintPrefix: 'Hint:',
    writeMissingPrompt: 'Fill in the blank with the correct word',
    translatePrompt: 'Translate into English',
    gamePromptLangLabel: 'Quiz words in:',
  },
  tasks: {
    title: 'Daily Tasks & Sequential Progression',
    subtitle:
      'Complete structured daily tasks across vocabulary and grammar. Scoring ≥80% on the current task unlocks the next stage.',
    todayLabel: "Today's date",
    stageProgressLabel: 'Unlocked stage',
    passedCountLabel: 'Passed tasks',
    completedDaysLabel: 'Completed days',
    passRuleBanner:
      'Rule: Score at least 80% on each task test to unlock the next stage. Any topic below 80% is tracked under Weak Topics for focused review.',
    lockedLabel: 'Locked (pass previous stage)',
    passedLabel: 'Passed',
    activeLabel: 'Current Task',
    retryNeededLabel: 'Retry needed',
    stagePrefix: 'Stage',
    startTaskTest: 'Take Task Test',
    retakeTaskTest: 'Retake Task Test',
    bestScoreLabel: 'Best',
    attemptsLabel: 'Attempts',
    vocabTag: 'Vocabulary',
    grammarTag: 'Grammar',
    dictationTag: 'Dictation',
    weakTopicsTitle: 'Weak Topics (Needs Practice)',
    weakTopicsSub: 'Topics where your latest or average score is below 80%',
    noWeakTopics: 'No weak topics yet — all tested topics are at or above 80%!',
    accuracyLabel: 'Accuracy',
    drillTopicBtn: 'Drill topic',
    needsAttentionBadge: 'Needs Review (<80%)',
    strongBadge: 'Strong (≥80%)',
    testHeaderBack: 'Back to Daily Tasks',
    submitTaskTest: 'Submit & Grade Task Test',
    testResultPassedTitle: 'Great job! Stage passed and next stage unlocked!',
    testResultFailedTitle: 'Score ≥80% required to unlock the next stage',
    testResultPassedDesc: 'Your topic mastery stats have been updated.',
    testResultFailedDesc: 'Review the explanations below and retake this stage.',
    nextUnlockedBtn: 'Continue to Next Stage →',
    retakeNowBtn: 'Retake This Stage',
    backToPlanBtn: 'Back to Daily Plan',
    questionPrefix: 'Question',
    placeholderAnswer: 'Type your answer...',
    generateDailyBtn: 'Generate personalized task (Online)',
    generatingDaily: 'Generating...',
  },
  stats: {
    title: 'Statistics & Progress',
    subtitle:
      'Track your known words, daily study timer, weak topics, CEFR vocabulary breakdown, and daily activity.',
    testKnowledgeBtn: 'Test Your Knowledge',
    knownKpi: 'Known Words',
    knownSubPrefix: '',
    knownSubSuffix: '% of total vocabulary',
    unknownKpi: 'Unknown Words',
    unknownSub: 'To study & review',
    addedTodayKpi: 'Added Today',
    totalWordsSub: 'Total',
    studyTimeKpi: 'Study Time',
    totalStudySub: 'Total',
    accuracyKpi: 'Test Accuracy · Level',
    cefrBreakdownTitle: 'Vocabulary by CEFR Level (A1–C2)',
    knownOverTotal: 'Known / Total',
    grammarToeflTitle: 'Grammar Difficulty Tiers & TOEFL 5.0+ Stats',
    grammarToeflSub:
      'Beginner → Advanced challenge test scores, TOEFL band (1.0–6.0), and retake notifications',
    highestToefl: 'Highest TOEFL:',
    goToExamsBtn: 'Go to Level Exams',
    weakTopicsTitle: 'Topic Performance & Weak Topics',
    weakTopicsSub: 'Topics from Daily Tasks, Games & Grammar sorted by accuracy',
    weakTopicsEmpty: 'No topic tests recorded yet. Start with Daily Tasks or Games.',
    practiceWeakBtn: 'Practice',
    heatmapTitle: 'Daily Activity Calendar (Last 6 Months)',
    heatmapSub: 'Click any day to inspect added words, study time, and export its JSON',
    streakLabel: 'Streak:',
    daysUnit: 'days',
    lessLabel: 'Less',
    moreLabel: 'More',
    hoverPrompt: 'Hover over cells or click to select a day.',
    activeDaysLabel: 'Active days:',
    todayLabel: 'Today',
    addedTodayHeader: 'Words added today',
    addedOnDateSuffix: '— words added',
    copyDayJson: "Copy Day's JSON",
    copiedDayJson: "Day's JSON copied",
    downloadJson: 'Download .json',
    noWordsDay:
      'No words added on this date. Add words in Vocabulary or select an active date on the calendar.',
    masteryProgressTitle: 'Mastery Progress',
    knownWordLabel: 'known',
    unknownWordLabel: 'unknown',
    unknownTableTitle: 'Unknown Words List',
    knownTableTitle: 'Known Words List',
    searchWordsPlaceholder: 'Search word or meaning...',
    noMatchingWords: 'No words match your search.',
    colEnglishWord: 'English Word',
    colLevel: 'Level',
    colMeaning: 'Meaning',
    colCorrectWrong: 'Right / Wrong',
    colAudio: 'Audio',
    recentTestsTitle: 'Recent Test History',
    noTestsYet: 'No games or tests completed yet.',
    demotedPrefix: 'Moved back to unknown:',
    daySearchPlaceholder: 'Search words from this day...',
    passedLabel: 'Passed',
    retakeLabel: 'Retake',
    notTakenLabel: 'Not taken',
    skillsOverviewTitle: 'All 8 Skills & Daily Tasks Overview',
    skillsOverviewSub: 'Unified performance breakdown across Vocabulary, Grammar, Listening, Speaking, Reading, Writing, Games, Exams & Tasks',
    mistakeJournalTitle: 'Mistake Journal & Error Log',
    mistakeJournalSub: 'Every incorrect answer across all sections is logged here for targeted review',
    mistakeFilterAll: 'All sections',
    mistakeEmpty: 'No mistakes logged yet — complete exercises or tests to track patterns.',
    clearAllMistakesBtn: 'Clear journal',
    yourAnswerLabel: 'Your answer',
    expectedAnswerLabel: 'Expected',
    coachTitle: 'Personalized Study Coach (Based on Mistakes)',
    coachSub: 'Instant offline diagnosis plus Gemini / Ollama Gemma tailored recommendations',
    askAiCoachBtn: 'Get AI Advice (Gemini / Gemma)',
    askingAiCoach: 'Analyzing mistakes...',
    coachAiBadge: 'AI Coach',
    coachOfflineBadge: 'Offline Diagnosis',
    coachRecsTitle: 'Recommended next steps',
    coachPatternsTitle: 'Top recurring error patterns',
    skillVocab: 'Vocabulary',
    skillGrammar: 'Grammar',
    skillListening: 'Listening',
    skillSpeaking: 'Speaking',
    skillReading: 'Reading',
    skillWriting: 'Writing',
    skillGames: 'Games & Dictation',
    skillExams: 'CEFR Exams',
    skillTasks: 'Daily Tasks',
  },
  sync: {
    title: 'Online ↔ Offline JSON Sync',
    subtitle:
      'Export new words, texts, or grammar tests as JSON on an online device, then drop the file or paste the JSON text directly on your offline computer.',
    importTitle: '1. Import JSON (Add to offline computer)',
    pasteOrJson: 'Paste or .json',
    dropTitle: 'Drag & drop a .json file here or click to browse',
    dropSub: 'Single word, word list, analyzed text, or full archive is detected automatically',
    pasteLabel: 'Or paste JSON text directly (no file saved):',
    pasteFromClipboard: 'Paste from clipboard',
    pastePlaceholder: '{"dilciSync": 1, "words": [ ... ]} — Auto-imports on valid Ctrl+V paste!',
    autoClearHint: 'Input clears automatically after import.',
    acceptBtn: 'Import & Merge JSON',
    exportTitle: '2. Export & Copy JSON (From online computer)',
    exportSub: 'Copy or download your vocabulary, texts, or grammar data to transfer offline.',
    unknownBoxTitle: 'Unknown Words',
    unknownBoxSub: 'Exports words to learn with translations, IPA, and example sentences.',
    latestTextPrefix: 'Latest text:',
    latestTextSub: 'Includes sentence translations and full word-by-word glossary.',
    grammarBoxTitle: 'Grammar (Tests + Results)',
    grammarBoxSub: 'Beginner → Advanced challenge tests, TOEFL scores, and topic stats.',
    fullBundleTitle: 'Full Backup (Everything)',
    fullBundleSub: 'All words, texts, grammar tests, daily tasks, and study timer.',
    copyJson: 'Copy JSON',
    copied: 'Copied',
    copyTextJson: 'Copy Text JSON',
    copyGrammarJson: 'Copy Grammar',
    copyAllJson: 'Copy Everything',
    downloadJson: 'Download .json',
    prepareAllBtn: 'Fill all translations (TK/RU/EN)',
    preparingAll: 'Preparing all TK / RU / EN translations...',
    multilangReadyBadge: 'All words & reader texts are ready in 3 languages (TK / RU / EN)!',
    multilangMissingHint: 'Items missing full TK/RU/EN offline data:',
    allWordsBoxTitle: 'All Words (Known + Unknown)',
    allWordsBoxSub: 'Exports your entire vocabulary with TK, RU, and EN translations and examples.',
    readerBoxTitle: 'All Reader Data (PDFs & Texts)',
    readerBoxSub: 'All reader passages, sentence translations (TK/RU), and full word glossaries (TK/RU/EN).',
    downloadAllTexts: 'Download all reader data .json',
    downloadLatestText: 'Latest text only .json',
    copyAllTexts: 'Copy all texts JSON',
    guideTitle: 'How to install on an offline computer?',
    method1Title: 'Method 1: Browser PWA install (easiest)',
    method1Intro: 'If your offline computer can connect to the internet once:',
    method1Step1: 'Open this site in Google Chrome or Microsoft Edge.',
    method1Step2: 'Click "Install Offline (App)" in the top bar or the install icon in the address bar.',
    method1Step3: 'Once installed, it launches from your desktop and works completely offline.',
    method2Title: 'Method 2: Air-gapped computer (via USB drive)',
    method2Step1: 'On an online computer, run npm install and npm run build.',
    method2Step2: 'Copy the project folder (dist/ + node_modules/) via USB to the offline computer (Node.js required).',
    method2Step3: 'Run npm start, open http://localhost:3000 in your browser, and install as an app.',
    oneClickHeroTitle: '1-Click Full Offline Bundle (.json)',
    oneClickHeroSub: 'Prepares missing TK/RU/EN translations, fetches missing word photos, and bundles all words, texts, exams, stats & mistakes into one file.',
    oneClickDownloadBtn: 'Download Everything for Offline (.json)',
    oneClickPreparing: 'Preparing translations & images...',
    oneClickImagesProgress: 'Fetching word photos...',
    includeImagesToggle: 'Auto-fetch missing word photos before export',
    importModeLabel: 'Import mode:',
    importModeMerge: 'Smart Merge (Add)',
    importModeMirror: 'Exact Mirror (1:1 clone online PC)',
    importModeMergeHint: 'Keeps existing local data and merges new items without duplicates.',
    importModeMirrorHint: 'Replaces offline data to match the imported bundle 1:1 (language, images, word statuses, stats).',
    ollamaCardTitle: 'Offline AI Model (Ollama / Gemma)',
    ollamaCardSub: 'Connect your local Ollama server (e.g. gemma3:4b) so AI generation & grading work completely offline.',
    ollamaEnableLabel: 'Enable Ollama Offline AI',
    ollamaUrlLabel: 'Ollama Base URL',
    ollamaModelLabel: 'Model name (e.g. gemma3:4b, gemma2:9b)',
    ollamaTestBtn: 'Test & Load Models',
    ollamaTesting: 'Checking...',
    ollamaProviderLabel: 'AI Provider Mode:',
    ollamaModeAuto: 'Auto (Online: Gemini · Offline: Ollama)',
    ollamaModeOllama: 'Always Ollama (Gemma)',
    ollamaModeGemini: 'Always Gemini (Online)',
    ollamaCorsNote: 'Tip: set OLLAMA_ORIGINS=* when starting Ollama if connecting directly from an offline browser.',
    missingImagesCountLabel: 'Words missing photos:',
  },
  grammar: {
    title: 'Grammar & Level Assessment',
    subtitle: 'Units based on Raymond Murphy "Essential Grammar in Use (4th Ed.)" and A1 → A2 → B1 → B2 level exams.',
    unitsTab: 'Book Units (Units 1–115)',
    challengesTab: 'Challenge Tests (Beginner → Advanced)',
    examsTab: 'Level Exams (A1 → A2 → B2)',
    verifiedLevelPrefix: 'Verified level · TOEFL goal: 5.0+ / 6.0',
    toeflGoalSuffix: 'TOEFL 5.0+ Preparation',
    highestToeflPrefix: 'Best TOEFL:',
    retakeWarningTitle: 'Notice (Retake required): Retake these tests to reach TOEFL 5.0+:',
    retakeBtn: 'Retake →',
    passedNoticeTitle: 'TOEFL 5.0+ Notice: All completed tests passed!',
    allLevels: 'All',
    markLearned: 'Mark as completed',
    learnedBadge: 'Completed',
    formulaLabel: 'Key Structure (Formula)',
    rulesLabel: 'Key Rules',
    examplesLabel: 'Example Sentences',
    exercisesHeading: 'Unit Exercises',
    checkBtn: 'Check',
    answerPlaceholder: 'Type your answer...',
    correctLabel: 'Correct!',
    wrongLabel: 'Incorrect — Expected:',
    goToChallengesBtn: 'Beginner → Advanced tests',
    generateExtraBtn: 'Generate extra exercises',
  },
};

const DICTIONARIES: Record<AppLanguage, TranslationsShape> = {
  tk: TK,
  ru: RU,
  en: EN,
};

export function getT(lang: AppLanguage): TranslationsShape {
  return DICTIONARIES[lang] || TK;
}

const MONTHS_BY_LANG: Record<AppLanguage, string[]> = {
  tk: ['Ýan', 'Few', 'Mar', 'Apr', 'Maý', 'Iýu', 'Iýl', 'Awg', 'Sen', 'Okt', 'Noý', 'Dek'],
  ru: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const WEEKDAYS_BY_LANG: Record<AppLanguage, string[]> = {
  tk: ['Du', '', 'Ça', '', 'An', '', 'Ýe'],
  ru: ['Пн', '', 'Ср', '', 'Пт', '', 'Вс'],
  en: ['Mo', '', 'We', '', 'Fr', '', 'Su'],
};

export function getMonthNames(lang: AppLanguage): string[] {
  return MONTHS_BY_LANG[lang] || MONTHS_BY_LANG.tk;
}

export function getWeekdayLabels(lang: AppLanguage): string[] {
  return WEEKDAYS_BY_LANG[lang] || WEEKDAYS_BY_LANG.tk;
}

export function formatReadableDate(dateKey: string, lang: AppLanguage): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const months = getMonthNames(lang);
  return `${d} ${months[m - 1] ?? ''} ${y}`;
}

export function formatDuration(totalSeconds: number, lang: AppLanguage): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const unitH = lang === 'ru' ? 'ч' : lang === 'en' ? 'h' : 'sag';
  const unitM = lang === 'ru' ? 'мин' : lang === 'en' ? 'min' : 'min';
  if (hours > 0) {
    return `${hours} ${unitH} ${mins} ${unitM}`;
  }
  return `${mins} ${unitM}`;
}
