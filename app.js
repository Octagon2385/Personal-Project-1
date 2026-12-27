(() => {
  'use strict';

  // github.io shares browser storage between all of a user's project sites,
  // so the keys need to be specific to this app. They keep the app's first name,
  // from when it had a wheel, so that saved settings carry on working.
  const STORAGE_KEY = 'where-to-eat-spinner:places';
  const SOUND_KEY = 'where-to-eat-spinner:sound';
  const LEFT_KEY = 'where-to-eat-spinner:left';
  const MOTION_KEY = 'where-to-eat-spinner:motion';
  const LANG_KEY = 'where-to-eat-spinner:lang';
  const MAX_LENGTH = 60;
  const MAX_SHARED = 100;
  const COLORS = [
    { fill: '#e5383f', text: '#ffffff' },
    { fill: '#ffab2e', text: '#0c1b2e' },
    { fill: '#0b8587', text: '#ffffff' },
    { fill: '#ffd84a', text: '#0c1b2e' },
    { fill: '#1f6fe5', text: '#ffffff' },
    { fill: '#8be0ae', text: '#0c1b2e' },
  ];

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const ball = $('ball');
  const plate = $('plate');
  const shakeButton = $('shake');
  const hint = $('hint');
  const ticket = $('ticket');
  const nameInput = $('name');
  const message = $('message');
  const undoButton = $('undo');
  const list = $('list');

  let canSave = true;
  let places = load(); // [{ name, on, food?, lat?, lon? }]
  let active = []; // names currently in the ball
  let picking = false;
  let removed = null;
  let sharedNames = [];
  let soundOn = readSound();
  let lang = readLang();
  // Kept as keys and values, so that they can be redrawn in the other language.
  let note = { key: '', params: {} }; // the message at the bottom
  let shownResult = null; // { name, leadKey, when }
  let status = null; // the nearby search: { key, params } or { raw }

  const t = (key, params) => I18n.translate(lang, key, params);
  const fail = (key, params) => Object.assign(new Error(key), { key, params });

  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const SPRING = 'cubic-bezier(0.3, 1.5, 0.6, 1)';
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Data ---------- */

  function clean(value) {
    return Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, MAX_LENGTH).join('');
  }

  function find(name) {
    const key = name.toLowerCase();
    return places.find((place) => place.name.toLowerCase() === key);
  }

  // Closing the site and opening it again starts empty; only a refresh keeps the
  // list. Phones can bring a closed tab back with its storage intact, so also
  // check that the page was left just a moment ago.
  function isRefresh() {
    const [visit] = performance.getEntriesByType('navigation');
    const away = Date.now() - Number(sessionStorage.getItem(LEFT_KEY));
    return Boolean(visit) && visit.type === 'reload' && away < 10000;
  }

  function noteLeaving() {
    try {
      sessionStorage.setItem(LEFT_KEY, Date.now());
    } catch { /* The list isn't being kept either. */ }
  }

  function load() {
    try {
      localStorage.removeItem(STORAGE_KEY); // older versions kept the list for good
    } catch { /* Nothing to clear. */ }
    let saved;
    try {
      if (!isRefresh()) sessionStorage.removeItem(STORAGE_KEY);
      saved = sessionStorage.getItem(STORAGE_KEY);
    } catch {
      canSave = false;
      return [];
    }
    try {
      return JSON.parse(saved)
        .filter((place) => place && typeof place.name === 'string' && clean(place.name))
        .map((place) => {
          const kept = { name: clean(place.name), on: place.on !== false };
          if (typeof place.food === 'string') kept.food = clean(place.food);
          if (typeof place.hours === 'string') kept.hours = place.hours;
          if (Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
            kept.lat = place.lat;
            kept.lon = place.lon;
          }
          return kept;
        });
    } catch {
      return [];
    }
  }

  function save() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(places));
      canSave = true;
    } catch {
      canSave = false;
    }
  }

  function readSound() {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  }

  function readLang() {
    let saved = null;
    try {
      saved = localStorage.getItem(LANG_KEY);
    } catch { /* Go by the browser's language. */ }
    return I18n.pickLang(saved, navigator.languages);
  }

  /* ---------- Drawing ---------- */

  let toastTimer = 0;

  function hideToast() {
    // Someone on a keyboard may still be deciding whether to undo.
    if (undoButton.matches(':focus-visible')) {
      toastTimer = setTimeout(hideToast, 2000);
      return;
    }
    if (document.activeElement === undoButton) $('places-title').focus({ preventScroll: true });
    $('toast').classList.remove('shown');
  }

  function drawMessage() {
    const text = note.key ? t(note.key, note.params) : '';
    message.textContent = canSave ? text : `${text} ${t('storageBlocked')}`.trim();
  }

  function say(key, params = {}, undoable = false) {
    note = { key, params };
    drawMessage();
    if (!undoable) removed = null;
    undoButton.hidden = !undoable;
    $('toast').classList.toggle('shown', Boolean(message.textContent));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoable ? 7000 : 4000);
  }

  function colorFor(index) {
    return COLORS[index % COLORS.length];
  }

  /* ---------- The ball ---------- */

  // Each colour in the ball is a soft blob on a spring. `home` is where it rests.
  function makeBlobs(box) {
    return COLORS.map(({ fill }, i) => {
      const node = document.createElement('i');
      node.style.setProperty('--fill', fill);
      box.append(node);
      const angle = (i / COLORS.length) * Math.PI * 2 - 1.2;
      const home = { x: Math.cos(angle) * 27, y: Math.sin(angle) * 27 };
      const blob = { node, home, x: home.x, y: home.y, vx: 0, vy: 0 };
      placeBlob(blob);
      return blob;
    });
  }

  function placeBlob({ node, x, y }) {
    // Blobs are 80% of the ball, so 1% of the ball is 1.25% of a blob.
    node.style.transform = `translate(${(x * 1.25).toFixed(2)}%, ${(y * 1.25).toFixed(2)}%)`;
  }

  const blobs = makeBlobs($('blobs'));
  const body = { x: 0, y: 0, vx: 0, vy: 0 }; // the ball itself, in pixels
  let energy = 0; // 0 is still, 1 is a full shake
  let grab = null; // where a finger is holding the ball
  let frameId = 0;
  let lastFrame = 0;

  function wakeBall() {
    if (frameId || reducedMotion()) return;
    lastFrame = performance.now();
    frameId = requestAnimationFrame(moveBall);
  }

  function moveBall(now) {
    const step = Math.min(0.033, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;

    const target = grab ? { x: grab.x, y: grab.y } : {
      x: Math.sin(now / 27) * 20 * energy,
      y: Math.sin(now / 19) * 11 * energy,
    };
    const ax = (target.x - body.x) * 420 - body.vx * 22;
    const ay = (target.y - body.y) * 420 - body.vy * 22;
    body.vx += ax * step;
    body.vy += ay * step;
    body.x += body.vx * step;
    body.y += body.vy * step;
    ball.style.transform = `translate(${body.x.toFixed(2)}px, ${body.y.toFixed(2)}px) rotate(${(body.x * 0.22).toFixed(2)}deg)`;

    let stirred = Math.abs(body.vx) + Math.abs(body.vy) + Math.abs(body.x) + Math.abs(body.y);
    blobs.forEach((blob, i) => {
      // The liquid lags behind the glass, and a shake stirs it round.
      const loose = 0.012 + i * 0.003;
      const stir = energy * 1500;
      blob.vx += ((blob.home.x - blob.x) * 38 - blob.vx * 3.2 - ax * loose - blob.y * stir * 0.02) * step;
      blob.vy += ((blob.home.y - blob.y) * 38 - blob.vy * 3.2 - ay * loose + blob.x * stir * 0.02) * step;
      blob.x += blob.vx * step;
      blob.y += blob.vy * step;
      const far = Math.hypot(blob.x, blob.y);
      if (far > 44) { // bounce off the inside of the glass
        blob.x *= 44 / far;
        blob.y *= 44 / far;
        blob.vx *= -0.5;
        blob.vy *= -0.5;
      }
      placeBlob(blob);
      stirred += Math.abs(blob.vx) + Math.abs(blob.vy);
    });

    if (stirred < 0.6 && !energy && !grab) {
      ball.style.transform = '';
      frameId = 0;
      return;
    }
    frameId = requestAnimationFrame(moveBall);
  }

  // The more places, up to six, the more colours in the ball.
  function drawBall() {
    blobs.forEach(({ node }, i) => {
      node.classList.toggle('on', i < active.length);
      node.classList.remove('winning');
    });
    stage.classList.toggle('empty', active.length === 0);
    showOnPlate('');
  }

  const TREATS = [
    [/pizza|italian|trattoria/, '🍕'], [/sushi|japan/, '🍣'], [/taco|mexic|burrito/, '🌮'],
    [/noodle|ramen|pho\b|mee\b|kuey ?teow|laksa/, '🍜'], [/burger/, '🍔'], [/curry|indian|kari\b/, '🍛'],
    [/caf[eé]|coffee|kopi|espresso/, '☕'], [/chicken|ayam|wings/, '🍗'], [/bak(ery|ed)|bread|roti/, '🥐'],
    [/ice.?cream|gelato/, '🍦'], [/chinese|dim.?sum|dumpling/, '🥟'], [/steak|grill|bbq|barbecue|korean/, '🥩'],
    [/seafood|fish|ikan/, '🐟'], [/salad|vegan|vegetarian/, '🥗'], [/rice|nasi|thai|asian/, '🍚'],
    [/satay|\bsate\b/, '🍢'], [/sandwich|\bdeli/, '🥪'], [/kebab|doner|shawarma/, '🥙'], [/cake|dessert/, '🍰'],
  ];

  function treatFor(name) {
    const place = find(name);
    const words = `${name} ${(place && place.food) || ''}`.toLowerCase();
    const match = TREATS.find(([pattern]) => pattern.test(words));
    return match ? match[1] : '🍽️';
  }

  function showOnPlate(name) {
    const { length } = name;
    $('plate-treat').textContent = name ? treatFor(name) : '';
    $('plate-name').textContent = name || '?';
    plate.classList.toggle('waiting', !name);
    plate.style.setProperty('--size', `${length < 12 ? 1.75 : length < 20 ? 1.4 : length < 32 ? 1.15 : 0.98}rem`);
  }

  // Rows are kept between redraws too, so switches slide and rows glide.
  const rows = new Map();

  function makeRow(place) {
    const item = document.createElement('li');
    const label = document.createElement('label');
    const box = document.createElement('input');
    const name = document.createElement('span');
    const button = document.createElement('button');
    box.type = 'checkbox';
    box.addEventListener('change', () => toggle(place.name));
    name.className = 'name';
    name.textContent = place.name;
    button.type = 'button';
    button.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';
    button.setAttribute('aria-label', t('removePlace', { name: place.name }));
    button.addEventListener('click', () => remove(place.name));
    label.append(box, name);
    item.append(label, button);
    return { item, box, button };
  }

  function drawList() {
    const before = new Map();
    rows.forEach(({ item }, name) => before.set(name, item.offsetTop));

    let onIndex = 0;
    const items = places.map((place) => {
      if (!rows.has(place.name)) rows.set(place.name, makeRow(place));
      const { item, box } = rows.get(place.name);
      box.checked = place.on;
      item.classList.toggle('off', !place.on);
      if (place.on) {
        item.style.setProperty('--swatch', colorFor(onIndex).fill);
        onIndex += 1;
      }
      return item;
    });
    for (const name of [...rows.keys()]) {
      if (!places.some((place) => place.name === name)) rows.delete(name);
    }
    // Only touch the page if the rows changed, so focus isn't lost.
    if (items.length === list.children.length && items.every((item, i) => item === list.children[i])) return;
    list.replaceChildren(...items);
    if (reducedMotion()) return;

    let entering = 0;
    rows.forEach(({ item }, name) => {
      if (!before.has(name)) {
        item.animate(
          [{ opacity: 0, transform: 'translateY(-14px) scale(0.96)' }, {}],
          { duration: 380, delay: Math.min(entering, 8) * 45, easing: SPRING, fill: 'backwards' },
        );
        entering += 1;
      } else {
        const shift = before.get(name) - item.offsetTop;
        if (shift) {
          item.animate(
            [{ transform: `translateY(${shift}px)` }, {}],
            { duration: 320, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
          );
        }
      }
    });
  }

  function animate(node, frames, options) {
    if (!reducedMotion()) node.animate(frames, options);
  }

  const wobble = (node) => animate(node, [
    { transform: 'none' },
    { transform: 'translateX(-7px)' },
    { transform: 'translateX(6px)' },
    { transform: 'translateX(-4px)' },
    { transform: 'none' },
  ], { duration: 320 });

  // The board moves when the result opens or closes above it. Glide it there.
  function glideBoard(change) {
    const board = document.querySelector('.board');
    const before = board.offsetTop;
    change();
    const shift = before - board.offsetTop;
    if (shift) {
      animate(board, [{ transform: `translateY(${shift}px)` }, {}], {
        duration: 480, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      });
    }
  }

  // Fill the page with the winner's colour, spreading out from the ball.
  function wash(color) {
    const layer = $('wash');
    document.body.classList.toggle('washed', Boolean(color));
    if (!color) return;
    layer.style.setProperty('--fill', color.fill);
    const box = stage.getBoundingClientRect();
    const at = `${box.left + box.width / 2}px ${box.top + box.height / 2}px`;
    animate(layer, [
      { clipPath: `circle(${box.width * 0.4}px at ${at})` },
      { clipPath: `circle(${Math.hypot(innerWidth, innerHeight) * 1.1}px at ${at})` },
    ], { duration: 800, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' });
  }

  function closeResult() {
    if (!ticket.hidden) glideBoard(() => { ticket.hidden = true; hint.hidden = false; });
    stage.classList.remove('won');
    shownResult = null;
    drawShakeLabel();
    wash(null);
  }

  function updateControls() {
    stage.classList.toggle('picking', picking);
    document.querySelectorAll('.board button, .board li input').forEach((control) => {
      control.disabled = picking;
    });
    $('sound').disabled = false;
    shakeButton.disabled = picking || active.length < 2;
    drawShakeLabel();
  }

  function drawShakeLabel() {
    let key = 'shake';
    if (picking) key = 'shaking';
    else if (stage.classList.contains('won')) key = 'shakeAgain';
    shakeButton.textContent = t(key);
  }

  function hintText() {
    if (active.length >= 2) {
      if (motion === 'on') return t('hintShakePhone');
      if (motion === 'ask') return t('hintTapOnce');
      return t('hintTapDrag');
    }
    if (places.length >= 2) return t('hintSwitchOn');
    return places.length ? t('hintOneMore') : t('hintAddTwo');
  }

  function drawHint() {
    if (!picking) hint.textContent = hintText();
    else hint.textContent = motion === 'on' ? t('hintHold') : '';
  }

  function countText() {
    return places.length ? t('countOn', { on: active.length, total: places.length }) : '';
  }

  function render() {
    active = places.filter((place) => place.on).map((place) => place.name);
    drawBall();
    drawList();
    closeResult();
    drawHint();
    const count = countText();
    if ($('count').textContent !== count) {
      $('count').textContent = count;
      animate($('count'), [{ transform: 'translateY(-5px)', opacity: 0.3 }, {}], {
        duration: 260, easing: SPRING,
      });
    }
    $('examples').hidden = places.length > 0;
    $('all-on').hidden = places.length === active.length;
    $('share').hidden = places.length === 0;
    $('reset').hidden = places.length === 0;
    updateControls();
  }

  /* ---------- Editing ---------- */

  function toggle(name) {
    const place = find(name);
    place.on = !place.on;
    save();
    render();
    say(place.on ? 'back' : 'skipping', { name: place.name });
  }

  function remove(name) {
    const index = places.indexOf(find(name));
    const [place] = places.splice(index, 1);
    save();
    render();
    removed = { place, index };
    say('removed', { name: place.name }, true);
    undoButton.focus({ preventScroll: true });
  }

  function addNames(names) {
    const fresh = [];
    for (const raw of names) {
      const name = clean(raw);
      if (name && !find(name)) {
        places.push({ name, on: true });
        fresh.push(name);
      }
    }
    save();
    render();
    return fresh;
  }

  /* ---------- Sound ---------- */

  let audio = null;

  function wakeAudio() {
    if (!soundOn) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!audio && Context) audio = new Context();
    if (audio && audio.state !== 'running') audio.resume().catch(() => {});
  }

  function beep(frequency, length, volume, delay = 0, type = 'triangle') {
    if (!soundOn || !audio || audio.state !== 'running') return;
    const start = audio.currentTime + delay;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.type = type;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + length);
  }

  /* ---------- Shaking ---------- */

  const JOLT = 12; // metres per second squared, well above walking
  let jolts = [];
  let lastJolt = 0;
  let lastPick = 0;

  // Three jolts close together make a shake. More of them keep it going.
  function jolt() {
    const now = performance.now();
    if (now - lastJolt < 70) return;
    lastJolt = now;
    jolts = jolts.filter((time) => now - time < 1000).concat(now);
    if (jolts.length >= 3 && !picking && now - lastPick > 1200) {
      jolts = [];
      pick();
    }
  }

  // 'none' means no shaking here, 'ask' means a tap may turn it on, and 'on'
  // means it works. Some browsers offer to ask but send movement anyway, so
  // real movement always counts as 'on'.
  let motion = 'none';

  function setMotion(state) {
    motion = state;
    if (!picking) drawHint();
  }

  function onMotion(event) {
    const { acceleration } = event;
    if (!acceleration || acceleration.x === null) return;
    if (motion !== 'on') setMotion('on');
    if (document.hidden || $('main').hidden || !start.hidden || sheet.open) return;
    const { x, y, z } = acceleration;
    const force = Math.hypot(x, y, z);
    if (force > 1.5) {
      // Slosh the liquid with the phone's own movement.
      blobs.forEach((blob, i) => {
        blob.vx -= x * (0.9 + i * 0.15);
        blob.vy += y * (0.9 + i * 0.15);
      });
      wakeBall();
    }
    if (force > JOLT) jolt();
  }

  function setUpMotion() {
    if (!window.DeviceMotionEvent || !window.isSecureContext || !matchMedia('(pointer: coarse)').matches) return;
    motion = typeof DeviceMotionEvent.requestPermission === 'function' ? 'ask' : 'on';
    window.addEventListener('devicemotion', onMotion);
  }

  // iPhones only allow this question straight after a tap.
  async function askForMotion() {
    if (motion !== 'ask') return;
    motion = 'none';
    try {
      if (await DeviceMotionEvent.requestPermission() === 'granted') motion = 'on';
    } catch { /* Tapping and dragging still work. */ }
    try {
      localStorage.setItem(MOTION_KEY, motion);
    } catch { /* It will just ask again next time. */ }
    setMotion(motion);
  }

  function saidYesToMotion() {
    try {
      return localStorage.getItem(MOTION_KEY) === 'on';
    } catch {
      return false;
    }
  }

  function flashName(last) {
    const others = active.filter((name) => name !== last);
    const name = others[Math.floor(Math.random() * others.length)];
    showOnPlate(name);
    animate(plate, [{ transform: 'scale(0.94)' }, {}], { duration: 120 });
    beep(260 + Math.random() * 240, 0.05, 0.09);
    if (navigator.vibrate) navigator.vibrate(12);
    return name;
  }

  async function pick() {
    if (picking || active.length < 2) return;
    wakeAudio();
    picking = true;
    say('');
    closeResult();
    drawBall();
    drawHint();
    updateControls();
    stage.scrollIntoView({ block: 'nearest' });

    // The winner is picked first, with equal odds. The names that flash by are for show.
    const index = Math.floor(Math.random() * active.length);
    const winner = active[index];

    if (!reducedMotion()) {
      const began = performance.now();
      let shown = '';
      energy = 1;
      wakeBall();
      // Carry on for as long as someone keeps shaking, within reason.
      for (let past = 0; past < 1300 || (performance.now() - lastJolt < 450 && past < 6000); past = performance.now() - began) {
        shown = flashName(shown);
        await wait(95);
      }
      for (const pause of [130, 180, 250, 340]) {
        energy *= 0.45;
        shown = flashName(shown);
        await wait(pause);
      }
      energy = 0;
    }

    picking = false;
    lastPick = performance.now();
    jolts = [];
    updateControls();
    reveal(index, winner, 'goingTo');
    [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.35, 0.1, i * 0.09));
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    throwConfetti();
  }

  // The winner's colour fills the ball, then the page.
  function reveal(index, name, leadKey) {
    showOnPlate(name);
    animate(plate, [{ transform: 'scale(0.6)', opacity: 0.2 }, {}], { duration: 520, easing: SPRING });
    blobs.forEach(({ node }, i) => node.classList.toggle('winning', i === index % COLORS.length));
    wash(colorFor(index));
    showTicket(name, leadKey);
  }

  // The words around the winner, redrawn when the language changes.
  function drawTicket() {
    if (!shownResult) return;
    const { name, leadKey, when } = shownResult;
    $('ticket-lead').textContent = t(leadKey);
    const place = find(name);
    const open = Hours.today(place.hours, when);
    let opening = '';
    if (open) opening = t('openToday', { hours: open });
    else if (place.lat !== undefined) opening = t('noHours');
    const about = place.food && I18n.foodLabel(lang, place.food);
    $('ticket-time').textContent = [about, opening].filter(Boolean).join(' · ');
    const located = place.lat !== undefined;
    $('map-label').textContent = t(located ? 'directions' : 'findOnMap');
    $('map').href = located
      ? `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
  }

  function showTicket(name, leadKey) {
    stage.classList.add('won');
    drawShakeLabel();
    shownResult = { name, leadKey, when: new Date() };
    drawTicket();
    $('winner').replaceChildren(...name.split(' ').flatMap((word, i) => {
      const span = document.createElement('span');
      span.textContent = word;
      span.style.setProperty('--i', Math.min(i, 8));
      return i ? [' ', span] : [span];
    }));
    $('winner').classList.toggle('long', name.length > 24);
    $('veto').hidden = active.length < 2;
    glideBoard(() => { ticket.hidden = false; hint.hidden = true; });
    ticket.parentElement.scrollIntoView({
      block: 'nearest',
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }

  function veto() {
    const place = find($('winner').textContent);
    if (picking || !place) return;
    place.on = false;
    save();
    render();
    shakeButton.focus({ preventScroll: true });
    if (active.length === 1) {
      reveal(0, active[0], 'lastOne');
      $('map').focus({ preventScroll: true });
    } else {
      pick();
    }
  }

  function throwConfetti() {
    if (reducedMotion()) return;
    const box = stage.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = 'confetti';
    document.body.append(layer);
    setTimeout(() => layer.remove(), 2600);
    for (let i = 0; i < 36; i += 1) {
      const piece = document.createElement('i');
      piece.style.left = `${box.left + box.width / 2}px`;
      piece.style.top = `${box.top + box.height * 0.1}px`;
      piece.style.background = COLORS[i % COLORS.length].fill;
      layer.append(piece);
      const x = (Math.random() - 0.5) * Math.min(innerWidth * 0.9, 640);
      const up = -30 - Math.random() * 90;
      const turn = Math.random() * 900 - 450;
      piece.animate([
        { transform: 'translate(0, 0)', easing: 'cubic-bezier(0, 0.6, 0.5, 1)' },
        {
          transform: `translate(${x * 0.7}px, ${up}px) rotate(${turn / 2}deg)`,
          offset: 0.3,
          easing: 'cubic-bezier(0.5, 0, 1, 0.7)',
        },
        { transform: `translate(${x}px, ${box.height}px) rotate(${turn}deg)`, opacity: 0 },
      ], { duration: 1500 + Math.random() * 900, fill: 'forwards' });
    }
  }

  /* ---------- Holding the ball ---------- */

  let hold = null;
  let dragged = false;

  stage.addEventListener('pointerdown', (event) => {
    if (hold || event.button !== 0) return;
    dragged = false;
    hold = { id: event.pointerId, x: event.clientX, y: event.clientY, turn: event.clientX, way: 0 };
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('dragging');
  });

  stage.addEventListener('pointermove', (event) => {
    if (!hold || event.pointerId !== hold.id) return;
    const x = event.clientX - hold.x;
    const y = event.clientY - hold.y;
    if (Math.hypot(x, y) > 8) dragged = true;
    if (!dragged) return;
    // The further it's pulled, the harder it resists.
    const give = 90 / (90 + Math.hypot(x, y));
    grab = { x: x * give, y: y * give };
    wakeBall();

    // Each change of direction counts as a jolt.
    const moved = event.clientX - hold.turn;
    const way = Math.sign(moved);
    if (way === hold.way || !hold.way) {
      if (Math.abs(moved) > 24 || way === hold.way) {
        hold.way = way;
        hold.turn = event.clientX;
      }
    } else if (Math.abs(moved) > 24) {
      hold.way = way;
      hold.turn = event.clientX;
      jolt();
    }
  });

  function letGo(event) {
    if (!hold || event.pointerId !== hold.id) return;
    hold = null;
    grab = null;
    stage.classList.remove('dragging');
    wakeBall();
  }

  stage.addEventListener('pointerup', letGo);
  stage.addEventListener('pointercancel', letGo);

  async function tapToShake() {
    wakeAudio();
    await askForMotion();
    pick();
  }

  stage.addEventListener('click', () => {
    if (!dragged) tapToShake();
  });

  /* ---------- Sharing ---------- */

  // Shared places travel after the # in the link, which is never sent to a server.
  function readSharedLink() {
    const packed = new URLSearchParams(location.hash.slice(1)).get('places');
    if (!packed) return;
    try {
      const names = JSON.parse(packed).filter((name) => typeof name === 'string').map(clean);
      sharedNames = [...new Set(names)].filter((name) => name && !find(name)).slice(0, MAX_SHARED);
    } catch {
      sharedNames = [];
    }
    if (!sharedNames.length) {
      clearSharedLink();
      say('nothingNew');
      return;
    }
    drawShared();
    $('shared').hidden = false;
  }

  function drawShared() {
    if (!sharedNames.length) return;
    $('shared-text').textContent = t('sharedList', {
      names: sharedNames.slice(0, 4).join(', '),
      more: Math.max(0, sharedNames.length - 4),
    });
  }

  function drawShareLabel() {
    $('share-label').textContent = t($('share').classList.contains('done') ? 'copied' : 'shareList');
  }

  function clearSharedLink() {
    sharedNames = [];
    $('shared').hidden = true;
    history.replaceState(null, '', location.pathname + location.search);
  }

  let shareTimer = 0;

  async function share() {
    const url = new URL(location.href);
    url.hash = new URLSearchParams({
      places: JSON.stringify(places.map((place) => place.name)),
    }).toString();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: t('pageTitle'), url: url.href });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      $('share').classList.add('done');
      drawShareLabel();
      clearTimeout(shareTimer);
      shareTimer = setTimeout(() => {
        $('share').classList.remove('done');
        drawShareLabel();
      }, 1800);
      say('linkCopied');
    } catch {
      window.prompt(t('copyPrompt'), url.href);
    }
  }

  /* ---------- Food nearby ---------- */

  // Free OpenStreetMap search servers, in order. The next one starts if the
  // last has refused, or hasn't answered within HEAD_START.
  const SERVERS = [
    { name: 'overpass-api.de', search: (...args) => askOverpass('https://overpass-api.de/api/interpreter', ...args) },
    { name: 'private.coffee', search: (...args) => askOverpass('https://overpass.private.coffee/api/interpreter', ...args) },
    { name: 'photon', search: askPhoton },
  ];
  const HEAD_START = 5000;
  const GIVE_UP = 20000;
  const REST = 60000; // leave a server alone this long after it says "too many requests"
  const KEEP = 10 * 60000; // reuse a result for this long
  const MAX_FOUND = 40;
  const KINDS = {
    restaurant: 'Restaurant',
    cafe: 'Café',
    fast_food: 'Fast food',
    food_court: 'Food court',
    ice_cream: 'Ice cream',
  };
  const sheet = $('sheet');
  let found = [];
  let food = '';
  let searchId = 0;
  let addedNearby = 0;

  function locate() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(fail('noGeolocation'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
        (error) => reject(error.code === 1 ? fail('blocked') : fail('noFix')),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      );
    });
  }

  function metresBetween(a, b) {
    const rad = Math.PI / 180;
    const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.hypot(x, y) * 6371000;
  }

  async function getJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw Object.assign(new Error(`error ${response.status}`), { status: response.status });
    return response.json();
  }

  // Both searches return { spots, complete }. Each looks a little wide to allow
  // for the rounded location; readFound trims by real distance.
  async function askOverpass(url, lat, lon, radius, signal) {
    const most = 3000; // a dense city can have about 1000 within 1.5 km, and a cut-off answer can miss the closest
    const query = `[out:json][timeout:12];nwr(around:${radius + 80},${lat},${lon})`
      + `["amenity"~"^(${Object.keys(KINDS).join('|')})$"]["name"];out center ${most};`;
    const data = await getJson(url, {
      method: 'POST',
      body: new URLSearchParams({ data: query }),
      signal,
    });
    // An overloaded server can answer "OK" with a remark and no results.
    if (!Array.isArray(data.elements) || (data.remark && !data.elements.length)) throw fail('overloaded');
    return {
      spots: data.elements.map((element) => ({
        lat: (element.center || element).lat,
        lon: (element.center || element).lon,
        tags: element.tags || {},
      })),
      complete: data.elements.length < most,
    };
  }

  async function askPhoton(lat, lon, radius, signal) {
    const most = 50;
    const query = new URLSearchParams({ lat, lon, radius: (radius + 80) / 1000, limit: most });
    Object.keys(KINDS).forEach((kind) => query.append('osm_tag', `amenity:${kind}`));
    const data = await getJson(`https://photon.komoot.io/reverse?${query}`, { signal });
    if (!Array.isArray(data.features)) throw fail('unreadable');
    return {
      spots: data.features.map(({ geometry, properties }) => ({
        lat: geometry.coordinates[1],
        lon: geometry.coordinates[0],
        tags: { name: properties.name, amenity: properties.osm_value },
      })),
      complete: data.features.length < most,
    };
  }

  // Resolves with the first good answer. If none comes, rejects with the reasons.
  function askServers(here, radius) {
    const lat = here.lat.toFixed(3);
    const lon = here.lon.toFixed(3);
    const stop = new AbortController();
    const reasons = [];
    return new Promise((resolve, reject) => {
      let next = 0;
      let running = 0;
      let headStart = 0;
      const finish = (settle, value) => {
        clearTimeout(headStart);
        clearTimeout(limit);
        settle(value);
        stop.abort();
      };
      const giveUp = () => finish(reject, fail('mapDown', { reasons }));
      const limit = setTimeout(() => {
        reasons.push({ key: 'tooSlow' });
        giveUp();
      }, GIVE_UP);
      const startNext = () => {
        clearTimeout(headStart);
        while (next < SERVERS.length && SERVERS[next].restUntil > Date.now()) {
          reasons.push({ server: SERVERS[next].name, key: 'resting' });
          next += 1;
        }
        if (next === SERVERS.length) {
          if (!running) giveUp();
          return;
        }
        const server = SERVERS[next];
        next += 1;
        running += 1;
        headStart = setTimeout(startNext, HEAD_START);
        server.search(lat, lon, radius, stop.signal).then(
          (answer) => finish(resolve, answer),
          (error) => {
            if (stop.signal.aborted) return;
            running -= 1;
            if ([403, 406, 429].includes(error.status)) server.restUntil = Date.now() + REST;
            let key = error.key || 'unreadable';
            if (error instanceof TypeError) key = 'noConnection';
            else if (error.status) key = 'httpError';
            reasons.push({ server: server.name, key, status: error.status });
            startNext();
          },
        );
      };
      startNext();
    });
  }

  let lastAnswer = null; // kept in memory only, never saved

  // A wider search already covers a narrower one from the same spot.
  function recentAnswer(here, radius) {
    const last = lastAnswer;
    if (!last || Date.now() - last.time > KEEP || metresBetween(here, last.here) > 60) return null;
    return radius === last.radius || (radius < last.radius && last.complete) ? last.spots : null;
  }

  async function searchServers(here, radius) {
    const recent = recentAnswer(here, radius);
    if (recent) return recent;
    const answer = await askServers(here, radius);
    lastAnswer = { ...answer, here, radius, time: Date.now() };
    return answer.spots;
  }

  function readFound(spots, here, radius) {
    const byName = new Map();
    const now = new Date();
    let closed = 0;
    for (const spot of spots) {
      const { tags } = spot;
      const name = clean(tags.name || '');
      if (!name || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lon)) continue;
      const metres = metresBetween(here, spot);
      if (metres > radius) continue;
      // Unknown hours stay in: many places don't list any.
      if (Hours.isOpen(tags.opening_hours, now) === false) {
        closed += 1;
        continue;
      }
      const cuisine = clean((tags.cuisine || '').split(/[;,]/)[0].replace(/_/g, ' '));
      const label = cuisine
        ? cuisine[0].toUpperCase() + cuisine.slice(1)
        : KINDS[tags.amenity] || 'Food';
      const key = name.toLowerCase();
      // Keep only the closest branch of a chain.
      if (!byName.has(key) || byName.get(key).metres > metres) {
        byName.set(key, { name, food: label, lat: spot.lat, lon: spot.lon, metres, hours: tags.opening_hours });
      }
    }
    const open = [...byName.values()].sort((a, b) => a.metres - b.metres).slice(0, MAX_FOUND);
    return { open, closed };
  }

  function drawStatus() {
    let text = '';
    if (status) text = status.key ? t(status.key, status.params) : status.raw;
    $('near-status').textContent = text;
  }

  function setStatus(key, params) {
    status = { key, params };
    drawStatus();
  }

  async function searchNearby() {
    searchId += 1;
    const id = searchId;
    const radius = Number(document.querySelector('[name="radius"]:checked').value);
    const near = radius < 1000 ? `${radius} m` : `${radius / 1000} km`;
    found = [];
    food = '';
    drawFound();
    sheet.classList.add('searching');
    $('near-search').hidden = true;
    setStatus('findingYou');
    try {
      const here = await locate();
      if (id !== searchId) return;
      setStatus('looking', { near });
      const spots = await searchServers(here, radius);
      if (id !== searchId) return;
      const { open, closed } = readFound(spots, here, radius);
      found = open;
      if (found.length) setStatus('found', { count: found.length, closest: found.length === MAX_FOUND, near });
      else setStatus(closed ? 'noneOpen' : 'noneFound', { near });
    } catch (error) {
      if (id !== searchId) return;
      status = error.key ? { key: error.key, params: error.params } : { raw: error.message };
      drawStatus();
      $('near-search').dataset.i18n = 'tryAgain';
      $('near-search').textContent = t('tryAgain');
      $('near-search').hidden = false;
    }
    sheet.classList.remove('searching');
    drawFound();
  }

  function drawFound() {
    const counts = new Map();
    found.forEach((spot) => counts.set(spot.food, (counts.get(spot.food) || 0) + 1));
    const foods = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8);
    $('foods').hidden = foods.length < 2;
    $('foods').replaceChildren(...[['', found.length], ...foods].map(([name, count]) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = `${name ? I18n.foodLabel(lang, name) : t('all')} ${count}`;
      chip.setAttribute('aria-pressed', name === food);
      chip.addEventListener('click', () => {
        food = name;
        [...$('foods').children].forEach((other) => other.setAttribute('aria-pressed', other === chip));
        drawFoundList();
      });
      return chip;
    }));
    drawFoundList();
  }

  const shownSpots = () => found.filter((spot) => !food || spot.food === food);

  function addSpot({ metres, ...place }) {
    places.push({ ...place, on: true });
    addedNearby += 1;
  }

  // Covers only what the food filter is showing.
  function drawAddAll() {
    const shown = shownSpots();
    const left = shown.filter((spot) => !find(spot.name)).length;
    const button = $('add-all');
    button.hidden = shown.length < 2;
    button.disabled = left === 0;
    if (!left) button.textContent = t('allAdded');
    else button.textContent = t(left === shown.length ? 'addAll' : 'addOthers', { count: left });
  }

  function addAll() {
    const fresh = shownSpots().filter((spot) => !find(spot.name));
    if (!fresh.length) return;
    fresh.forEach(addSpot);
    if (navigator.vibrate) navigator.vibrate(12);
    save();
    render();
    // Tick the rows in place, so they don't all fly in again.
    $('near-list').querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', true));
    drawAddAll();
  }

  function drawFoundList() {
    drawAddAll();
    $('near-list').replaceChildren(...shownSpots()
      .map((spot, index) => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        const words = document.createElement('span');
        const name = document.createElement('strong');
        const detail = document.createElement('small');
        item.style.setProperty('--i', Math.min(index, 10));
        name.textContent = spot.name;
        detail.textContent = `${I18n.foodLabel(lang, spot.food)} · ${Math.max(10, Math.round(spot.metres / 10) * 10)} m`;
        words.append(name, detail);
        button.type = 'button';
        button.append(words);
        button.insertAdjacentHTML('beforeend', '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path class="plus" d="M12 6v12M6 12h12"/><path class="tick" pathLength="1" d="m6 12.5 4 4L18 8"/></svg>');
        button.setAttribute('aria-pressed', Boolean(find(spot.name)));
        button.addEventListener('click', () => {
          const had = find(spot.name);
          if (had) {
            places.splice(places.indexOf(had), 1);
            addedNearby -= 1;
          } else {
            addSpot(spot);
            if (navigator.vibrate) navigator.vibrate(12);
          }
          button.setAttribute('aria-pressed', !had);
          save();
          render();
          drawAddAll();
        });
        item.append(button);
        return item;
      }));
  }

  function openNearby() {
    if (picking || sheet.open) return;
    addedNearby = 0;
    say('');
    sheet.showModal();
    sheet.scrollTop = 0;
    drawFound(); // the list may have changed since last time
  }

  sheet.addEventListener('close', () => {
    if (sheet.classList.contains('searching')) {
      searchId += 1; // drop the unfinished search
      sheet.classList.remove('searching');
      status = null;
      drawStatus();
      $('near-search').hidden = false;
    }
    if (addedNearby > 0) say('addedNear', { count: addedNearby });
  });
  sheet.addEventListener('click', (event) => {
    if (event.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right
      && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) sheet.close();
  });
  $('sheet-close').addEventListener('click', () => sheet.close());
  $('nearby').addEventListener('click', openNearby);
  $('near-search').addEventListener('click', searchNearby);
  $('add-all').addEventListener('click', addAll);
  $('radius').addEventListener('change', () => {
    // Once someone has agreed to a search, a new distance searches again.
    if (searchId > 0) searchNearby();
  });

  /* ---------- Start page ---------- */

  const start = $('start');

  function drawStart() {
    makeBlobs($('start-blobs')).forEach(({ node }) => node.classList.add('on'));
  }

  function drawStartText() {
    $('start-text').textContent = active.length >= 2 ? t('startReady', { count: active.length }) : t('startText');
  }

  // Shrinks the start page's ball onto the real one.
  async function enter(then = () => {}) {
    if (start.classList.contains('leaving') || start.hidden) return;
    start.classList.add('leaving');
    $('main').hidden = false;
    if (!reducedMotion()) {
      const from = $('start-ball').getBoundingClientRect();
      const to = stage.getBoundingClientRect();
      const x = to.left + to.width / 2;
      const y = to.top + to.height / 2;
      const options = { duration: 750, easing: 'cubic-bezier(0.6, 0, 0.15, 1)', fill: 'forwards' };
      $('start-copy').animate([{}, { opacity: 0, transform: 'translateY(-24px)' }], { duration: 220, fill: 'forwards' });
      $('main').animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: 750 });
      const shift = `translate(${x - from.left - from.width / 2}px, ${y - from.top - from.height / 2}px)`;
      const small = `${shift} scale(${to.width / from.width})`;
      await $('start-ball').animate([
        { transform: 'none', opacity: 1 },
        { transform: small, opacity: 1, offset: 0.8 },
        { transform: small, opacity: 0 },
      ], options).finished;
    }
    start.hidden = true;
    then();
  }

  // Someone who has already said yes to shaking shouldn't need another tap.
  start.addEventListener('click', () => {
    if (saidYesToMotion()) askForMotion();
  });

  $('enter').addEventListener('click', () => enter(() => {
    if (active.length >= 2) {
      shakeButton.focus({ preventScroll: true });
    } else {
      nameInput.focus({ preventScroll: true });
      nameInput.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }));

  // Back to the start page. The list stays as it is.
  $('home').addEventListener('click', () => {
    if (picking || !start.hidden) return;
    // Undo what entering did, so the start page shows again.
    [$('start-copy'), $('start-ball')].forEach((node) => node.getAnimations().forEach((animation) => animation.cancel()));
    start.classList.remove('leaving');
    drawStartText();
    start.hidden = false;
    $('main').hidden = true;
    say('');
    window.scrollTo(0, 0);
    $('enter').focus({ preventScroll: true });
  });

  /* ---------- Events ---------- */

  // Tell the pressed control where it was touched, so it can glow from there.
  document.addEventListener('pointerdown', (event) => {
    const control = event.target.closest('button, .button');
    if (!control) return;
    const box = control.getBoundingClientRect();
    control.style.setProperty('--tx', `${event.clientX - box.left}px`);
    control.style.setProperty('--ty', `${event.clientY - box.top}px`);
  });

  $('add-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (picking) return;
    const name = clean(nameInput.value);
    if (!name) {
      say('typeName');
      wobble(nameInput);
    } else if (find(name)) {
      say('alreadyOn', { name: find(name).name });
      wobble(nameInput);
      animate(rows.get(find(name).name).item, [{ background: 'rgb(255 210 87 / 0.35)' }, {}], { duration: 1200 });
    } else {
      addNames([name]);
      say('added', { name });
      nameInput.value = '';
    }
    nameInput.focus();
  });

  undoButton.addEventListener('click', () => {
    if (!removed) return;
    if (removed.all) {
      places = removed.all;
      save();
      render();
      say('listBack');
      shakeButton.focus({ preventScroll: true });
      return;
    }
    const { place, index } = removed;
    if (!find(place.name)) places.splice(index, 0, place);
    save();
    render();
    say('putBack', { name: place.name });
    list.children[Math.min(index, places.length - 1)].querySelector('input')
      .focus({ preventScroll: true });
  });

  $('examples').addEventListener('click', () => {
    addNames(I18n.EXAMPLES[lang]);
    say('addedExamples');
    shakeButton.focus({ preventScroll: true });
  });

  $('reset').addEventListener('click', () => {
    const all = places;
    places = [];
    save();
    render();
    removed = { all };
    if (all.length === 1) say('removed', { name: all[0].name }, true);
    else say('removedAll', { count: all.length }, true);
    undoButton.focus({ preventScroll: true });
  });

  $('all-on').addEventListener('click', () => {
    places.forEach((place) => { place.on = true; });
    save();
    render();
    say('everythingBack');
    shakeButton.focus({ preventScroll: true });
  });

  $('shared-add').addEventListener('click', () => {
    const count = addNames(sharedNames).length;
    clearSharedLink();
    say('addedCount', { count });
    shakeButton.focus({ preventScroll: true });
  });

  $('shared-dismiss').addEventListener('click', () => {
    clearSharedLink();
    nameInput.focus({ preventScroll: true });
  });

  function showSound() {
    $('sound-label').textContent = t(soundOn ? 'soundOn' : 'soundOff');
    $('sound').setAttribute('aria-pressed', soundOn);
    $('sound').setAttribute('aria-label', t('sound'));
  }

  /* ---------- Language ---------- */

  // Redraws words only: the list, the result and the message timer are left alone.
  function applyLanguage() {
    document.documentElement.lang = lang;
    document.title = t('pageTitle');
    document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
    document.querySelectorAll('[data-i18n-label]').forEach((node) => {
      node.setAttribute('aria-label', t(node.dataset.i18nLabel));
    });
    document.querySelectorAll('[data-lang]').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.lang === lang);
    });
    rows.forEach(({ button }, name) => button.setAttribute('aria-label', t('removePlace', { name })));
    $('count').textContent = countText();
    drawHint();
    drawShakeLabel();
    showSound();
    drawShareLabel();
    drawStartText();
    drawShared();
    drawMessage();
    drawTicket();
    drawStatus();
    drawAddAll();
  }

  document.querySelectorAll('[data-lang]').forEach((button) => {
    button.addEventListener('click', () => {
      lang = button.dataset.lang;
      try {
        localStorage.setItem(LANG_KEY, lang);
      } catch { /* The choice still holds until the page closes. */ }
      applyLanguage();
    });
  });

  $('sound').addEventListener('click', () => {
    soundOn = !soundOn;
    try {
      localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
    } catch { /* The choice still holds until the page closes. */ }
    showSound();
    wakeAudio();
  });

  window.addEventListener('pagehide', noteLeaving);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) noteLeaving();
  });

  $('share').addEventListener('click', share);
  $('veto').addEventListener('click', veto);
  shakeButton.addEventListener('click', tapToShake);
  window.addEventListener('hashchange', readSharedLink);

  setUpMotion();
  render();
  applyLanguage();
  say('');
  drawStart();
  // Someone opening a shared list goes straight to it.
  if (location.hash.includes('places=')) {
    start.hidden = true;
    $('main').hidden = false;
  }
  readSharedLink();
})();
