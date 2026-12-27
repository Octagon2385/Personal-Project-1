'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STRINGS, pickLang, translate, foodLabel, dateLocale } = require('../i18n.js');

test('pickLang prefers a saved choice', () => {
  assert.equal(pickLang('en', ['ms-MY']), 'en');
  assert.equal(pickLang('ms', ['en-US']), 'ms');
});

test('pickLang follows the first browser language', () => {
  assert.equal(pickLang(null, ['ms-MY', 'en']), 'ms');
  assert.equal(pickLang(null, ['en-GB', 'ms']), 'en');
  assert.equal(pickLang('fr', ['ms']), 'ms');
  assert.equal(pickLang(null, []), 'en');
});

test('both languages have the same keys', () => {
  assert.deepEqual(Object.keys(STRINGS.ms).sort(), Object.keys(STRINGS.en).sort());
});

test('counts and names are filled in', () => {
  assert.equal(translate('en', 'addedCount', { count: 1 }), 'Added 1 place.');
  assert.equal(translate('en', 'addedCount', { count: 2 }), 'Added 2 places.');
  assert.match(translate('ms', 'added', { name: 'Kopitiam' }), /Kopitiam/);
});

test('search failures list their reasons', () => {
  const text = translate('en', 'mapDown', {
    reasons: [{ server: 'photon', key: 'httpError', status: 500 }, { key: 'tooSlow' }],
  });
  assert.match(text, /\(photon: error 500, too slow\)/);
});

test('food labels', () => {
  assert.equal(foodLabel('ms', 'Chinese'), 'Cina');
  assert.equal(foodLabel('en', 'Chinese'), 'Chinese');
  assert.equal(foodLabel('ms', 'Peruvian'), 'Peruvian');
});

test('every key the page and app use exists', () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const used = [
    ...read('index.html').matchAll(/data-i18n(?:-label)?="(\w+)"/g),
    ...read('app.js').matchAll(/\b(?:t|say|fail|setStatus)\('(\w+)'/g),
  ].map((match) => match[1]);
  assert.ok(used.length > 40);
  assert.deepEqual(used.filter((key) => !(key in STRINGS.en)), []);
});

test('dates follow the chosen language, not only the browser', () => {
  assert.equal(dateLocale('ms', ['en-US']), 'ms-MY');
  assert.equal(dateLocale('en', ['ms-MY', 'en-GB']), 'en-GB');
  assert.equal(dateLocale('en', ['ms-MY']), 'en');
  assert.equal(dateLocale('en', ['fr-FR']), 'en');
});
