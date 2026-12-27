'use strict';

// Reads the common forms of OpenStreetMap's opening_hours tag. Anything else
// counts as unknown, so a place is only hidden when we're sure it's closed.
(() => {
  const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const DAY = '(?:Su|Mo|Tu|We|Th|Fr|Sa|PH)';
  const DAY_LIST = `${DAY}(?:\\s*[-,]\\s*${DAY})*`;
  const TIMES = '\\d{1,2}:\\d\\d\\s*-\\s*\\d{1,2}:\\d\\d(?:\\s*,\\s*\\d{1,2}:\\d\\d\\s*-\\s*\\d{1,2}:\\d\\d)*';
  const RULE = new RegExp(`^(${DAY_LIST})?:?\\s*(${TIMES}|24/7|off|closed)?$`);

  // Day numbers for "Mo-We,Sa". Public holidays are left out: we don't know them.
  function readDays(list) {
    return list.split(',').flatMap((part) => {
      const [from, to = from] = part.split('-').map((day) => DAYS.indexOf(day.trim()));
      if (from < 0 || to < 0) return [];
      return Array.from({ length: ((to - from + 7) % 7) + 1 }, (_, i) => (from + i) % 7);
    });
  }

  // Opening times for each day as [start, end] minutes, or null if unreadable.
  // An end past 1440 runs into the next day.
  function readWeek(value) {
    const week = DAYS.map(() => []);
    let understood = false;
    for (const rule of value.replace(/[–—]/g, '-').split(';').map((part) => part.trim()).filter(Boolean)) {
      // A comma between a time and a day adds a rule instead of replacing.
      const parts = rule.split(/(?<=\d|off|closed)\s*,\s*(?=[A-Z])/);
      for (const [index, part] of parts.entries()) {
        const match = part.match(RULE);
        if (!match) return null;
        const [, list, times] = match;
        if (!times) return null;
        const days = list ? readDays(list) : [0, 1, 2, 3, 4, 5, 6];
        let spans = [];
        if (times === '24/7') spans = [[0, 1440]];
        else if (times !== 'off' && times !== 'closed') {
          spans = times.split(',').map((span) => {
            const [start, end] = span.split('-').map((time) => {
              const [hours, minutes] = time.split(':').map(Number);
              return hours * 60 + minutes;
            });
            return [start, end > start ? end : end + 1440];
          });
        }
        for (const day of days) {
          week[day] = index ? week[day].concat(spans) : spans;
          understood = true;
        }
      }
    }
    return understood ? week : null;
  }

  // true or false, or null when the hours don't tell.
  function isOpen(value, date) {
    const week = value ? readWeek(value) : null;
    if (!week) return null;
    const day = date.getDay();
    const now = date.getHours() * 60 + date.getMinutes();
    const covers = (spans, minute) => spans.some(([start, end]) => minute >= start && minute < end);
    return covers(week[day], now) || covers(week[(day + 6) % 7], now + 1440);
  }

  // The day's opening times as "12:00–14:00, 18:00–22:00", or null if unknown or shut.
  function today(value, date) {
    const week = value ? readWeek(value) : null;
    const spans = week ? week[date.getDay()] : [];
    const clock = (minutes) => {
      const late = minutes > 1440 ? minutes - 1440 : minutes;
      return `${String(Math.floor(late / 60)).padStart(2, '0')}:${String(late % 60).padStart(2, '0')}`;
    };
    return spans.map(([start, end]) => `${clock(start)}–${clock(end)}`).join(', ') || null;
  }

  const api = { isOpen, today };
  if (typeof module === 'object') module.exports = api;
  else window.Hours = api;
})();
