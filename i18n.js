// English and Malay text. Every key must exist in both languages.
(() => {
  'use strict';

  const places = (count) => (count === 1 ? 'place' : 'places');

  const en = {
    pageTitle: 'Where to eat?',
    startTitle1: 'Hungry?',
    startTitle2: 'Shake for it.',
    startText: 'Fill the ball with places and let it pick where you eat.',
    startReady: ({ count }) => `Your ${count} places are in the ball, ready to shake.`,
    start: 'Start',
    language: 'Language',

    title: 'Where to eat?',
    sound: 'Sound',
    soundOn: 'Sound on',
    soundOff: 'Sound off',
    shareList: 'Share list',
    copied: 'Copied',

    shake: 'Shake for me',
    shaking: 'Shaking…',
    shakeAgain: 'Shake again',
    hintHold: 'Hold still when you want your answer.',
    hintShakePhone: 'Shake your phone, or tap the ball.',
    hintTapOnce: 'Tap the ball once to turn on shaking.',
    hintTapDrag: 'Tap the ball, or drag it side to side.',
    hintSwitchOn: 'Switch on at least two places to shake.',
    hintOneMore: 'Add one more place to shake.',
    hintAddTwo: 'Add at least two places to shake.',

    goingTo: "You're going to",
    lastOne: 'Last one standing',
    notThat: 'Not that one',
    directions: 'Directions',
    findOnMap: 'Find on map',

    yourPlaces: 'Your places',
    countOn: ({ on, total }) => `${on} of ${total} on`,
    reset: 'Reset',
    resetList: 'Reset list',
    addThem: 'Add them',
    noThanks: 'No thanks',
    addPlace: 'Add a place',
    add: 'Add',
    findNear: 'Find food near me',
    examples: 'Fill with examples',
    allOn: 'Put all back on',
    removePlace: ({ name }) => `Remove ${name}`,
    sharedList: ({ names, more }) => `Someone shared a list with you: ${names}${more ? ` and ${more} more` : ''}.`,

    storageBlocked: 'This browser is blocking storage, so your list will be lost if you refresh.',
    back: ({ name }) => `${name} is back in the ball.`,
    skipping: ({ name }) => `Skipping ${name} for now.`,
    removed: ({ name }) => `Removed ${name}.`,
    removedAll: ({ count }) => `Removed all ${count} places.`,
    listBack: 'Your list is back.',
    putBack: ({ name }) => `Put ${name} back.`,
    addedExamples: "Added some examples. Remove any you don't want.",
    everythingBack: 'Everything is back in the ball.',
    addedCount: ({ count }) => `Added ${count} ${places(count)}.`,
    addedNear: ({ count }) => `Added ${count} ${places(count)} near you.`,
    typeName: 'Type a name first.',
    alreadyOn: ({ name }) => `${name} is already on your list.`,
    added: ({ name }) => `Added ${name}.`,
    linkCopied: 'Link copied. Anyone who opens it can add these places.',
    copyPrompt: 'Copy this link:',
    nothingNew: 'Nothing new in that shared list.',
    undo: 'Undo',

    foodNear: 'Food near you',
    close: 'Close',
    howFar: 'How far will you go?',
    useLocation: 'Use my location',
    tryAgain: 'Try again',
    filterFood: 'Filter by food',
    all: 'All',
    allAdded: 'All added',
    addAll: ({ count }) => `Add all ${count}`,
    addOthers: ({ count }) => `Add the other ${count}`,
    finePrint: "Your location, rounded to about 100 m, goes to up to three public OpenStreetMap search servers. This app doesn't save it.",
    finePrintData: 'Place data ©',

    noGeolocation: "This browser can't share your location.",
    blocked: 'Location is blocked. Allow it for this site in your browser settings, then try again.',
    noFix: "Couldn't find where you are. Check that location is turned on, then try again.",
    findingYou: 'Finding where you are…',
    backToStart: 'Back to start',
    looking: ({ near }) => `Looking for food within ${near}…`,
    found: ({ count, closest, near }) => `${count}${closest ? ' closest' : ''} ${places(count)} within ${near}. Tap to add.`,
    noneFound: ({ near }) => `No food on the map within ${near}. Try going further.`,
    openToday: ({ hours }) => `Open today ${hours}`,
    noHours: 'Opening hours not listed',
    noneOpen: ({ near }) => `Everything within ${near} looks closed now. Try going further.`,
    mapDown: ({ reasons }) => `The map search isn't answering. Wait a minute, then try again. (${reasons})`,
    resting: 'resting',
    noConnection: 'no connection',
    tooSlow: 'too slow',
    overloaded: 'overloaded',
    unreadable: 'unreadable',
    httpError: ({ status }) => `error ${status}`,
  };

  const ms = {
    pageTitle: 'Nak makan mana?',
    startTitle1: 'Lapar?',
    startTitle2: 'Goncang je.',
    startText: 'Isi bola dengan tempat makan, biar dia pilih untuk anda.',
    startReady: ({ count }) => `${count} tempat dah ada dalam bola, sedia untuk digoncang.`,
    start: 'Mula',
    language: 'Bahasa',

    title: 'Nak makan mana?',
    sound: 'Bunyi',
    soundOn: 'Bunyi hidup',
    soundOff: 'Bunyi mati',
    shareList: 'Kongsi senarai',
    copied: 'Disalin',

    shake: 'Tolong goncangkan',
    shaking: 'Menggoncang…',
    shakeAgain: 'Goncang lagi',
    hintHold: 'Berhenti goncang bila nak jawapan.',
    hintShakePhone: 'Goncang telefon, atau ketik bola.',
    hintTapOnce: 'Ketik bola sekali, lepas tu boleh goncang telefon.',
    hintTapDrag: 'Ketik bola, atau seret ke kiri kanan.',
    hintSwitchOn: 'Pilih sekurang-kurangnya dua tempat untuk goncang.',
    hintOneMore: 'Tambah satu lagi tempat untuk goncang.',
    hintAddTwo: 'Tambah sekurang-kurangnya dua tempat untuk goncang.',

    goingTo: 'Jom pergi',
    lastOne: 'Tinggal satu je',
    notThat: 'Tak nak yang tu',
    directions: 'Arah jalan',
    findOnMap: 'Cari di peta',

    yourPlaces: 'Tempat anda',
    countOn: ({ on, total }) => `${on}/${total} dipilih`,
    reset: 'Padam',
    resetList: 'Padam senarai',
    addThem: 'Tambah',
    noThanks: 'Tak apa',
    addPlace: 'Tambah tempat',
    add: 'Tambah',
    findNear: 'Cari makanan berdekatan',
    examples: 'Isi dengan contoh',
    allOn: 'Masukkan semua semula',
    removePlace: ({ name }) => `Buang ${name}`,
    sharedList: ({ names, more }) => `Ada orang kongsi senarai dengan anda: ${names}${more ? ` dan ${more} lagi` : ''}.`,

    storageBlocked: 'Pelayar ini sekat storan, jadi senarai anda akan hilang kalau muat semula.',
    back: ({ name }) => `${name} dah masuk bola semula.`,
    skipping: ({ name }) => `${name} diketepikan dulu.`,
    removed: ({ name }) => `${name} dibuang.`,
    removedAll: ({ count }) => `Kesemua ${count} tempat dibuang.`,
    listBack: 'Senarai anda dah kembali.',
    putBack: ({ name }) => `${name} dikembalikan.`,
    addedExamples: 'Contoh dah ditambah. Buang mana yang tak nak.',
    everythingBack: 'Semua dah masuk bola semula.',
    addedCount: ({ count }) => `${count} tempat ditambah.`,
    addedNear: ({ count }) => `${count} tempat berdekatan ditambah.`,
    typeName: 'Taip nama dulu.',
    alreadyOn: ({ name }) => `${name} dah ada dalam senarai.`,
    added: ({ name }) => `${name} ditambah.`,
    linkCopied: 'Pautan disalin. Sesiapa yang membukanya boleh tambah tempat ini.',
    copyPrompt: 'Salin pautan ini:',
    nothingNew: 'Tiada yang baru dalam senarai itu.',
    undo: 'Buat asal',

    foodNear: 'Makanan berdekatan',
    close: 'Tutup',
    howFar: 'Sejauh mana nak pergi?',
    useLocation: 'Guna lokasi saya',
    tryAgain: 'Cuba lagi',
    filterFood: 'Tapis ikut makanan',
    all: 'Semua',
    allAdded: 'Semua ditambah',
    addAll: ({ count }) => `Tambah semua ${count}`,
    addOthers: ({ count }) => `Tambah ${count} yang lain`,
    finePrint: 'Lokasi anda, dibundarkan kepada lebih kurang 100 m, dihantar kepada sehingga tiga pelayan carian awam OpenStreetMap. Aplikasi ini tidak menyimpannya.',
    finePrintData: 'Data tempat ©',

    noGeolocation: 'Pelayar ini tak boleh kongsi lokasi anda.',
    blocked: 'Lokasi disekat. Benarkan untuk laman ini dalam tetapan pelayar, kemudian cuba lagi.',
    noFix: 'Tak dapat cari lokasi anda. Pastikan lokasi dihidupkan, kemudian cuba lagi.',
    findingYou: 'Mencari lokasi anda…',
    backToStart: 'Kembali ke permulaan',
    looking: ({ near }) => `Mencari makanan dalam ${near}…`,
    found: ({ count, closest, near }) => `${count} tempat${closest ? ' terdekat' : ''} dalam ${near}. Ketik untuk tambah.`,
    noneFound: ({ near }) => `Tiada tempat makan di peta dalam ${near}. Cuba jarak lebih jauh.`,
    openToday: ({ hours }) => `Buka hari ini ${hours}`,
    noHours: 'Waktu buka tidak disenaraikan',
    noneOpen: ({ near }) => `Semua tempat dalam ${near} nampaknya sudah tutup. Cuba jarak lebih jauh.`,
    mapDown: ({ reasons }) => `Carian peta tak menjawab. Tunggu seminit, kemudian cuba lagi. (${reasons})`,
    resting: 'berehat',
    noConnection: 'tiada sambungan',
    tooSlow: 'terlalu lambat',
    overloaded: 'terlalu sibuk',
    unreadable: 'tak boleh dibaca',
    httpError: ({ status }) => `ralat ${status}`,
  };

  const STRINGS = { en, ms };

  const EXAMPLES = {
    en: ['Pizza', 'Sushi', 'Tacos', 'Noodles', 'Burgers', 'Curry'],
    ms: ['Nasi lemak', 'Mee goreng', 'Roti canai', 'Nasi ayam', 'Char kuey teow', 'Satay'],
  };

  // Map data is in English. Food types not listed here are shown as they come.
  const FOODS = {
    restaurant: 'Restoran',
    café: 'Kafe',
    'fast food': 'Makanan segera',
    'food court': 'Medan selera',
    'ice cream': 'Aiskrim',
    food: 'Makanan',
    chinese: 'Cina',
    malaysian: 'Masakan Malaysia',
    malay: 'Melayu',
    indian: 'India',
    japanese: 'Jepun',
    korean: 'Korea',
    thai: 'Thai',
    western: 'Barat',
    indonesian: 'Indonesia',
    arab: 'Arab',
    seafood: 'Makanan laut',
    chicken: 'Ayam',
    noodle: 'Mee',
    'coffee shop': 'Kedai kopi',
    asian: 'Asia',
    breakfast: 'Sarapan',
    dessert: 'Pencuci mulut',
    vegetarian: 'Vegetarian',
  };

  function pickLang(saved, languages) {
    if (Object.hasOwn(STRINGS, saved)) return saved;
    return /^ms\b/i.test((languages && languages[0]) || '') ? 'ms' : 'en';
  }

  // English keeps the browser's own English format, such as en-GB.
  function dateLocale(lang, languages) {
    if (lang === 'ms') return 'ms-MY';
    return (languages || []).find((code) => /^en\b/i.test(code)) || 'en';
  }

  function translate(lang, key, params = {}) {
    const value = STRINGS[lang][key];
    if (key === 'mapDown') {
      const reasons = params.reasons.map((reason) => {
        const text = translate(lang, reason.key, reason);
        return reason.server ? `${reason.server}: ${text}` : text;
      }).join(', ');
      return value({ reasons });
    }
    return typeof value === 'function' ? value(params) : value;
  }

  function foodLabel(lang, food) {
    const key = food.toLowerCase();
    return lang === 'ms' && Object.hasOwn(FOODS, key) ? FOODS[key] : food;
  }

  const api = { STRINGS, EXAMPLES, pickLang, translate, foodLabel, dateLocale };
  if (typeof module === 'object') module.exports = api;
  else window.I18n = api;
})();
