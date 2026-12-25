(() => {
  'use strict';

  // github.io shares browser storage between all of a user's project sites,
  // so the keys need to be specific to this app.
  const STORAGE_KEY = 'where-to-eat-spinner:places';
  const SOUND_KEY = 'where-to-eat-spinner:sound';
  const MAX_LENGTH = 60;
  const MAX_SHARED = 100;
  const SPIN_MS = 5000;
  const LABEL_LENGTH = 65; // room for a name between the hub and the rim
  const FLICK_SPEED = 0.15; // degrees per millisecond
  const EXAMPLES = ['Pizza', 'Sushi', 'Tacos', 'Noodles', 'Burgers', 'Curry'];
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
  const wheel = $('wheel');
  const pointer = $('pointer');
  const spinButton = $('spin');
  const hint = $('hint');
  const ticket = $('ticket');
  const nameInput = $('name');
  const message = $('message');
  const undoButton = $('undo');
  const list = $('list');

  let canSave = true;
  let places = load(); // [{ name, on, food?, lat?, lon? }]
  let active = []; // names currently on the wheel
  let rotation = 0;
  let spinning = false;
  let reloadAfterSpin = false;
  let removed = null;
  let sharedNames = [];
  let soundOn = readSound();

  const mod = (value, size) => ((value % size) + size) % size;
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

  function load() {
    let saved;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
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

  function say(text, undoable = false) {
    message.textContent = canSave
      ? text
      : `${text} This browser is blocking storage, so your list won't be saved.`.trim();
    if (!undoable) removed = null;
    undoButton.hidden = !undoable;
    $('toast').classList.toggle('shown', Boolean(message.textContent));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoable ? 7000 : 4000);
  }

  function colorFor(index) {
    // Stop the last slice matching the first one it sits next to.
    const wraps = index > 0 && index === active.length - 1 && index % COLORS.length === 0;
    return COLORS[wraps ? 4 : index % COLORS.length];
  }

  function svg(tag, attributes, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text) node.textContent = text;
    return node;
  }

  // Angles run clockwise from the pointer at the top.
  function polar(radius, degrees) {
    const radians = (degrees * Math.PI) / 180;
    return [radius * Math.sin(radians), -radius * Math.cos(radians)];
  }

  function wedge(start, size) {
    // A single slice stops just short of a full turn, which an arc can't draw.
    const span = Math.min(size, 359.99);
    const from = polar(108, start).join(' ');
    const to = polar(108, start + span).join(' ');
    return `M0 0L${from}A108 108 0 ${span > 180 ? 1 : 0} 1 ${to}Z`;
  }

  function drawGhost() {
    $('ghost').append(...COLORS.map(({ fill }, i) => svg('path', { d: wedge(i * 60, 60), fill })));
  }

  // One entry per slice, kept between redraws so slices can grow and shrink.
  // `weight` runs from 0 (closed) to 1 (full size).
  let slices = [];
  let morph = 0;

  function makeSlice(name) {
    const group = svg('g', { class: 'slice' });
    const path = svg('path', {});
    const text = svg('text', { x: 102, 'text-anchor': 'end', 'dominant-baseline': 'central' });
    const peg = svg('circle', { r: 2.2, class: 'peg' });
    group.append(path, text, peg);
    return { name, group, path, text, peg, weight: 0, from: 0, target: 1 };
  }

  // Long names go on two lines, split at the space nearest the middle.
  function splitName(name, size) {
    if (name.length < 13 || size < 24 || !name.includes(' ')) return [name];
    const spaces = [...name.matchAll(/ /g)].map((match) => match.index);
    const middle = name.length / 2;
    const at = spaces.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best));
    return [name.slice(0, at), name.slice(at + 1)];
  }

  function writeLabel(slice, size) {
    const lines = splitName(slice.name, size).map((line) => Array.from(line));
    const longest = Math.max(...lines.map((line) => line.length));
    // Shrink to fit between hub and rim, then cut what still won't.
    const fontSize = Math.min(
      12,
      Math.max(3, (size * 0.92) / lines.length),
      Math.max(6.5, LABEL_LENGTH / (longest * 0.6)),
    );
    const maxChars = Math.floor(LABEL_LENGTH / (fontSize * 0.6));
    const words = lines.map((line) => (line.length > maxChars
      ? `${line.slice(0, maxChars - 1).join('').trimEnd()}…`
      : line.join('')));
    slice.text.setAttribute('font-size', fontSize);
    if (slice.label === words.join('\n')) return;
    slice.label = words.join('\n');
    slice.text.replaceChildren(...words.map((line, i) => svg('tspan', {
      x: 102,
      dy: words.length === 1 ? 0 : `${i ? 1.1 : -0.55}em`,
    }, line)));
  }

  function layoutSlices() {
    const total = slices.reduce((sum, slice) => sum + slice.weight, 0) || 1;
    let angle = 0;
    for (const slice of slices) {
      const { path, text, peg, weight } = slice;
      const size = (weight / total) * 360;
      path.setAttribute('d', wedge(angle, size));
      const [cx, cy] = polar(104.5, angle);
      peg.setAttribute('cx', cx);
      peg.setAttribute('cy', cy);
      writeLabel(slice, size);
      text.setAttribute('transform', `rotate(${angle + size / 2 - 90})`);
      text.style.opacity = weight;
      angle += size;
    }
  }

  // Finish any growing or shrinking at once, leaving equal slices in list order.
  function settleWheel() {
    cancelAnimationFrame(morph);
    slices = slices.filter((slice) => slice.target === 1);
    slices.forEach((slice) => { slice.weight = 1; });
    wheel.replaceChildren(...slices.map((slice) => slice.group));
    layoutSlices();
  }

  function drawWheel() {
    cancelAnimationFrame(morph);
    const old = slices;
    slices = active.map((name) => old.find((slice) => slice.name === name) || makeSlice(name));
    slices.forEach((slice, index) => {
      const color = colorFor(index);
      slice.target = 1;
      slice.path.style.fill = color.fill;
      slice.text.style.fill = color.text;
      slice.group.classList.remove('dim', 'winner-slice');
    });
    // Slices on their way out keep their place until they have closed.
    old.forEach((slice, index) => {
      if (slices.includes(slice)) return;
      slice.target = 0;
      slices.splice(slices.indexOf(old[index - 1]) + 1, 0, slice);
    });
    stage.classList.toggle('empty', active.length === 0);
    paintPin();
    if (reducedMotion() || (active.length === 0 && old.length === 0)) {
      settleWheel();
      return;
    }
    wheel.replaceChildren(...slices.map((slice) => slice.group));
    slices.forEach((slice) => { slice.from = slice.weight; });
    const began = performance.now();
    const frame = (now) => {
      const t = Math.min(1, Math.max(0, (now - began) / 420));
      const eased = 1 - (1 - t) ** 3;
      slices.forEach((slice) => {
        slice.weight = slice.from + (slice.target - slice.from) * eased;
      });
      if (t < 1) {
        layoutSlices();
        morph = requestAnimationFrame(frame);
      } else {
        settleWheel();
      }
    };
    layoutSlices();
    morph = requestAnimationFrame(frame);
  }

  function sliceAtPin() {
    return Math.floor(mod(-rotation, 360) / (360 / active.length));
  }

  function paintPin() {
    $('pin-dot').style.fill = active.length ? colorFor(sliceAtPin()).fill : '';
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
    button.setAttribute('aria-label', `Remove ${place.name}`);
    button.addEventListener('click', () => remove(place.name));
    label.append(box, name);
    item.append(label, button);
    return { item, box };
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

  const shake = (node) => animate(node, [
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

  // Fill the page with the winner's colour, spreading out from the wheel.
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
    wash(null);
  }

  function updateControls() {
    stage.classList.toggle('spinning', spinning);
    document.querySelectorAll('.board button, .board li input').forEach((control) => {
      control.disabled = spinning;
    });
    $('sound').disabled = false;
    spinButton.disabled = spinning || active.length < 2;
  }

  function hintText() {
    if (active.length >= 2) return 'Tap Spin, or flick the wheel.';
    if (places.length > active.length && places.length >= 2) return 'Tick at least two places to spin.';
    return places.length ? 'Add one more place to spin.' : 'Add at least two places to spin.';
  }

  function render() {
    active = places.filter((place) => place.on).map((place) => place.name);
    drawWheel();
    drawList();
    closeResult();
    hint.textContent = hintText();
    const count = places.length ? `${active.length} of ${places.length} in play` : '';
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
    say(place.on ? `${place.name} is back on the wheel.` : `Skipping ${place.name} for now.`);
  }

  function remove(name) {
    const index = places.indexOf(find(name));
    const [place] = places.splice(index, 1);
    save();
    render();
    removed = { place, index };
    say(`Removed ${place.name}.`, true);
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

  /* ---------- Spinning ---------- */

  let lastTick = 0;
  let kick = 0;

  function turnTo(degrees) {
        let crossed = false;
    if (active.length > 1) {
      const slice = 360 / active.length;
      if (Math.floor(-degrees / slice) !== Math.floor(-rotation / slice)) {
        crossed = true;
        kick = degrees > rotation ? -22 : 22;
        const now = performance.now();
        if (now - lastTick > 45) {
          beep(1150, 0.035, 0.07, 0, 'square');
          lastTick = now;
        }
      }
    }
    rotation = degrees;
    if (crossed) {
      paintPin();
      if (spinning) hint.textContent = active[sliceAtPin()];
    }
    wheel.style.transform = `rotate(${degrees}deg)`;
    pointer.style.transform = `rotate(${kick}deg)`;
    kick *= 0.82;
  }

  function animateTo(end) {
    const start = rotation;
    const began = performance.now();
    return new Promise((resolve) => {
      const frame = (now) => {
        const t = Math.min(1, Math.max(0, (now - began) / SPIN_MS));
        turnTo(start + (end - start) * (1 - (1 - t) ** 4));
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  async function spin(direction = 1) {
    if (spinning || active.length < 2) return;
    wakeAudio();
    spinning = true;
    say('');
    closeResult();
    settleWheel();
    slices.forEach(({ group }) => group.classList.remove('dim', 'winner-slice'));
    hint.textContent = active[sliceAtPin()];
    hint.classList.add('live');
    stage.classList.add('used');
    updateControls();
    stage.scrollIntoView({ block: 'nearest' });

    // The winner is picked first, with equal odds. The wheel then travels to it.
    const index = Math.floor(Math.random() * active.length);
    const winner = active[index];
    const slice = 360 / active.length;
    const landing = (index + 0.1 + Math.random() * 0.8) * slice;
    const forward = mod(-landing - rotation, 360);
    const end = rotation + (direction > 0 ? 360 * 6 + forward : -360 * 6 - mod(-forward, 360));

    if (reducedMotion()) turnTo(end);
    else await animateTo(end);

    pointer.style.transform = '';
    kick = 0;
    spinning = false;
    hint.classList.remove('live');
    paintPin();
    updateControls();

    slices.forEach(({ group }, position) => {
      group.classList.toggle('dim', position !== index);
      group.classList.toggle('winner-slice', position === index);
    });
    wheel.append(slices[index].group); // draw the winner over its neighbours
    wash(colorFor(index));
    [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.35, 0.1, i * 0.09));
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    throwConfetti();
    showTicket(winner, "You're going to");

    if (reloadAfterSpin) {
      reloadAfterSpin = false;
      syncFromStorage();
    }
  }

  function showTicket(name, lead) {
    stage.classList.add('won');
    $('ticket-lead').textContent = lead;
    $('winner').replaceChildren(...name.split(' ').flatMap((word, i) => {
      const span = document.createElement('span');
      span.textContent = word;
      span.style.setProperty('--i', Math.min(i, 8));
      return i ? [' ', span] : [span];
    }));
    $('winner').classList.toggle('long', name.length > 24);
    const place = find(name);
    const time = new Date().toLocaleString(undefined, {
      weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
    });
    $('ticket-time').textContent = place.food ? `${place.food} · ${time}` : time;
    const located = place.lat !== undefined;
    $('map-label').textContent = located ? 'Directions' : 'Find on map';
    $('map').href = located
      ? `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
    $('veto').hidden = active.length < 2;
    glideBoard(() => { ticket.hidden = false; hint.hidden = true; });
    ticket.parentElement.scrollIntoView({
      block: 'nearest',
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }

  function veto() {
    const place = find($('winner').textContent);
    if (spinning || !place) return;
    place.on = false;
    save();
    render();
    spinButton.focus({ preventScroll: true });
    if (active.length === 1) {
      settleWheel();
      wash(colorFor(0));
      showTicket(active[0], 'Last one standing');
      $('map').focus({ preventScroll: true });
    } else {
      spin();
    }
  }

  function throwConfetti() {
    if (reducedMotion() ) return;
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

  /* ---------- Flicking ---------- */

  let drag = null;

  function angleAt(event) {
    const box = stage.getBoundingClientRect();
    const y = event.clientY - box.top - box.height / 2;
    const x = event.clientX - box.left - box.width / 2;
    return (Math.atan2(y, x) * 180) / Math.PI;
  }

  stage.addEventListener('pointerdown', (event) => {
    if (spinning || drag || active.length < 2 || event.button !== 0) return;
    if (event.target.closest('button')) return;
    wakeAudio();
    drag = { id: event.pointerId, angle: angleAt(event), time: event.timeStamp, samples: [] };
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('dragging');
  });

  stage.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const angle = angleAt(event);
    const change = mod(angle - drag.angle + 180, 360) - 180;
    if (!change) return;
    drag.angle = angle;
    drag.samples.push({ from: drag.time, time: event.timeStamp, change });
    drag.time = event.timeStamp;
    if (!ticket.hidden) render(); // the old result no longer matches the wheel
    turnTo(rotation + change);
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const recent = drag.samples.filter((sample) => event.timeStamp - sample.time < 150);
    drag = null;
    stage.classList.remove('dragging');
    pointer.style.transform = '';
    if (event.type !== 'pointerup' || !recent.length) return;
    const moved = recent.reduce((total, sample) => total + sample.change, 0);
    const speed = moved / Math.max(16, event.timeStamp - recent[0].from);
    if (Math.abs(speed) > FLICK_SPEED) spin(Math.sign(speed));
  }

  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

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
      say('Nothing new in that shared list.');
      return;
    }
    const count = sharedNames.length;
    const preview = sharedNames.slice(0, 4).join(', ') + (count > 4 ? ` and ${count - 4} more` : '');
    $('shared-text').textContent = `Someone shared a list with you: ${preview}.`;
    $('shared').hidden = false;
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
        await navigator.share({ title: 'Where to eat?', url: url.href });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url.href);
      $('share-label').textContent = 'Copied';
      $('share').classList.add('done');
      clearTimeout(shareTimer);
      shareTimer = setTimeout(() => {
        $('share-label').textContent = 'Share list';
        $('share').classList.remove('done');
      }, 1800);
      say('Link copied. Anyone who opens it can add these places.');
    } catch {
      window.prompt('Copy this link:', url.href);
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
        reject(new Error("This browser can't share your location."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
        (error) => reject(new Error(error.code === 1
          ? 'Location is blocked. Allow it for this site in your browser settings, then try again.'
          : "Couldn't find where you are. Check that location is turned on, then try again.")),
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
    const most = 1000;
    const query = `[out:json][timeout:12];nwr(around:${radius + 80},${lat},${lon})`
      + `["amenity"~"^(${Object.keys(KINDS).join('|')})$"]["name"];out center ${most};`;
    const data = await getJson(url, {
      method: 'POST',
      body: new URLSearchParams({ data: query }),
      signal,
    });
    // An overloaded server can answer "OK" with a remark and no results.
    if (!Array.isArray(data.elements) || (data.remark && !data.elements.length)) throw new Error('overloaded');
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
    if (!Array.isArray(data.features)) throw new Error('unreadable');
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
      const fail = () => finish(reject, new Error(
        `The map search isn't answering. Wait a minute, then try again. (${reasons.join(', ')})`,
      ));
      const limit = setTimeout(() => {
        reasons.push('too slow');
        fail();
      }, GIVE_UP);
      const startNext = () => {
        clearTimeout(headStart);
        while (next < SERVERS.length && SERVERS[next].restUntil > Date.now()) {
          reasons.push(`${SERVERS[next].name}: resting`);
          next += 1;
        }
        if (next === SERVERS.length) {
          if (!running) fail();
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
            reasons.push(`${server.name}: ${error instanceof TypeError ? 'no connection' : error.message}`);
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
    for (const spot of spots) {
      const { tags } = spot;
      const name = clean(tags.name || '');
      if (!name || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lon)) continue;
      const metres = metresBetween(here, spot);
      if (metres > radius) continue;
      const cuisine = clean((tags.cuisine || '').split(/[;,]/)[0].replace(/_/g, ' '));
      const label = cuisine
        ? cuisine[0].toUpperCase() + cuisine.slice(1)
        : KINDS[tags.amenity] || 'Food';
      const key = name.toLowerCase();
      // Keep only the closest branch of a chain.
      if (!byName.has(key) || byName.get(key).metres > metres) {
        byName.set(key, { name, food: label, lat: spot.lat, lon: spot.lon, metres });
      }
    }
    return [...byName.values()].sort((a, b) => a.metres - b.metres).slice(0, MAX_FOUND);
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
    $('near-status').textContent = 'Finding where you are…';
    let text;
    try {
      const here = await locate();
      if (id !== searchId) return;
      $('near-status').textContent = `Looking for food within ${near}…`;
      const spots = await searchServers(here, radius);
      if (id !== searchId) return;
      found = readFound(spots, here, radius);
      text = found.length
        ? `${found.length}${found.length === MAX_FOUND ? ' closest' : ''} ${found.length === 1 ? 'place' : 'places'} within ${near}. Tap to add.`
        : `No food on the map within ${near}. Try going further.`;
    } catch (error) {
      if (id !== searchId) return;
      text = error.message;
      $('near-search').textContent = 'Try again';
      $('near-search').hidden = false;
    }
    sheet.classList.remove('searching');
    $('near-status').textContent = text;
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
      chip.textContent = `${name || 'All'} ${count}`;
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
    if (!left) button.textContent = 'All added';
    else button.textContent = left === shown.length ? `Add all ${left}` : `Add the other ${left}`;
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
        detail.textContent = `${spot.food} · ${Math.max(10, Math.round(spot.metres / 10) * 10)} m`;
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
    if (spinning || sheet.open) return;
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
      $('near-status').textContent = '';
      $('near-search').hidden = false;
    }
    if (addedNearby > 0) say(`Added ${addedNearby} ${addedNearby === 1 ? 'place' : 'places'} near you.`);
  });
  sheet.addEventListener('click', (event) => {
    if (event.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right
      && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) sheet.close();
  });
  $('sheet-close').addEventListener('click', () => sheet.close());
  $('near-search').addEventListener('click', searchNearby);
  $('add-all').addEventListener('click', addAll);
  $('radius').addEventListener('change', () => {
    // Once someone has agreed to a search, a new distance searches again.
    if (searchId > 0) searchNearby();
  });

  /* ---------- Start page ---------- */

  const start = $('start');

  function drawStart() {
    const treats = ['🍕', '🍜', '🍣', '🌮', '🍔', '🍛'];
    const disc = $('start-disc');
    COLORS.forEach(({ fill }, i) => {
      disc.append(
        svg('path', { d: wedge(i * 60, 60), fill }),
        svg('text', {
          y: -68,
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-size': 34,
          transform: `rotate(${i * 60 + 30})`,
        }, treats[i]),
      );
    });

    if (active.length >= 2) {
      $('enter').textContent = 'Go to my wheel';
      $('start-text').textContent = `Your ${active.length} places are on the wheel, ready to spin.`;
    } else if (places.length) {
      $('enter').textContent = 'Go to my places';
    }
  }

  // Shrinks the start page's wheel onto the real one.
  async function enter(then = () => {}) {
    if (start.classList.contains('leaving') || start.hidden) return;
    start.classList.add('leaving');
    $('main').hidden = false;
    if (!reducedMotion()) {
      const from = $('start-wheel').getBoundingClientRect();
      const to = stage.getBoundingClientRect();
      const x = to.left + to.width / 2;
      const y = to.top + to.height / 2;
      const options = { duration: 750, easing: 'cubic-bezier(0.6, 0, 0.15, 1)', fill: 'forwards' };
      $('start-copy').animate([{}, { opacity: 0, transform: 'translateY(-24px)' }], { duration: 220, fill: 'forwards' });
      $('main').animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: 750 });
      const shift = `translate(${x - from.left - from.width / 2}px, ${y - from.top - from.height / 2}px)`;
      const small = `${shift} scale(${to.width / from.width})`;
      await $('start-wheel').animate([
        { transform: 'none', opacity: 1 },
        { transform: small, opacity: 1, offset: 0.8 },
        { transform: small, opacity: 0 },
      ], options).finished;
    }
    start.hidden = true;
    then();
  }

  $('enter').addEventListener('click', () => enter(() => {
    if (active.length >= 2) {
      spinButton.focus({ preventScroll: true });
    } else {
      nameInput.focus({ preventScroll: true });
      nameInput.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }));
  $('enter-nearby').addEventListener('click', () => enter(openNearby));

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
    if (spinning) return;
    const name = clean(nameInput.value);
    if (!name) {
      say('Type a name first.');
      shake(nameInput);
    } else if (find(name)) {
      say(`${find(name).name} is already on your list.`);
      shake(nameInput);
      animate(rows.get(find(name).name).item, [{ background: 'rgb(255 210 87 / 0.35)' }, {}], { duration: 1200 });
    } else {
      addNames([name]);
      say(`Added ${name}.`);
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
      say('Your list is back.');
      spinButton.focus({ preventScroll: true });
      return;
    }
    const { place, index } = removed;
    if (!find(place.name)) places.splice(index, 0, place);
    save();
    render();
    say(`Put ${place.name} back.`);
    list.children[Math.min(index, places.length - 1)].querySelector('input')
      .focus({ preventScroll: true });
  });

  $('examples').addEventListener('click', () => {
    addNames(EXAMPLES);
    say("Added some examples. Remove any you don't want.");
    spinButton.focus({ preventScroll: true });
  });

  $('reset').addEventListener('click', () => {
    const all = places;
    places = [];
    save();
    render();
    removed = { all };
    say(all.length === 1 ? `Removed ${all[0].name}.` : `Removed all ${all.length} places.`, true);
    undoButton.focus({ preventScroll: true });
  });

  $('all-on').addEventListener('click', () => {
    places.forEach((place) => { place.on = true; });
    save();
    render();
    say('Everything is back on the wheel.');
    spinButton.focus({ preventScroll: true });
  });

  $('shared-add').addEventListener('click', () => {
    const count = addNames(sharedNames).length;
    clearSharedLink();
    say(`Added ${count} ${count === 1 ? 'place' : 'places'}.`);
    spinButton.focus({ preventScroll: true });
  });

  $('shared-dismiss').addEventListener('click', () => {
    clearSharedLink();
    nameInput.focus({ preventScroll: true });
  });

  function showSound() {
    $('sound-label').textContent = soundOn ? 'Sound on' : 'Sound off';
    $('sound').setAttribute('aria-pressed', soundOn);
    $('sound').setAttribute('aria-label', 'Sound');
  }

  $('sound').addEventListener('click', () => {
    soundOn = !soundOn;
    try {
      localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
    } catch { /* The choice still holds until the page closes. */ }
    showSound();
    wakeAudio();
  });

  $('share').addEventListener('click', share);
  $('veto').addEventListener('click', veto);
  spinButton.addEventListener('click', () => spin());
  window.addEventListener('hashchange', readSharedLink);

  function syncFromStorage() {
    places = load();
    // Leave a result on screen if the names on the wheel haven't changed.
    const names = places.filter((place) => place.on).map((place) => place.name);
    if (names.join('\n') !== active.join('\n') || ticket.hidden) render();
    else drawList();
    say('');
  }

  // Keep other open tabs in step, so one can't overwrite the other's changes.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    if (spinning) reloadAfterSpin = true;
    else syncFromStorage();
  });

  drawGhost();
  render();
  showSound();
  say('');
  drawStart();
  // Someone opening a shared list goes straight to it.
  if (location.hash.includes('places=')) {
    start.hidden = true;
    $('main').hidden = false;
  }
  readSharedLink();
})();
