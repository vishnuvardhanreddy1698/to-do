/**
 * Date helpers + the natural-language parser used by the quick-add box.
 * Due dates are plain 'YYYY-MM-DD' strings in the user's local timezone, so
 * there are no timezone surprises when a task is read back.
 */

const DAY_MS = 86400000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO() {
  return toISO(new Date());
}

export function addDaysISO(iso, days) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Days from today: negative = overdue, 0 = today, 1 = tomorrow. */
export function daysFromToday(iso, today = todayISO()) {
  if (!iso) return null;
  return Math.round((fromISO(iso) - fromISO(today)) / DAY_MS);
}

/** Display text + CSS class for a due date. */
export function formatDue(iso, today = todayISO()) {
  if (!iso) return null;
  const diff = daysFromToday(iso, today);
  const d = fromISO(iso);
  const t = fromISO(today);
  let text;
  if (diff === 0) text = 'Today';
  else if (diff === 1) text = 'Tomorrow';
  else if (diff === -1) text = 'Yesterday';
  else if (diff > 1 && diff < 7) text = d.toLocaleDateString('en-IN', { weekday: 'short' });
  else {
    text = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    if (d.getFullYear() !== t.getFullYear()) text += ' ' + d.getFullYear();
  }
  const cls = diff < 0 ? 'overdue' : diff === 0 ? 'today' : diff <= 2 ? 'soon' : 'future';
  return { text, cls, diff };
}

/**
 * Turn "Call Ravi tomorrow p1 #work" into
 *   { title: 'Call Ravi', due: '2026-12-07', priority: 1, labels: ['work'] }
 * Understands: today, tonight, tomorrow, in 3 days, +3d, mon..sun,
 * next friday, 2026-12-31, 31/12, 31/12/2027, p1..p4 / !1..!4, #labels.
 */
export function parseQuickAdd(input, today = todayISO()) {
  let text = ' ' + String(input || '').replace(/\s+/g, ' ').trim() + ' ';
  let due = null;
  let priority = 4;
  const labels = [];

  // #labels
  text = text.replace(/(^|\s)#([a-z0-9_-]+)/gi, (m, space, tag) => {
    const clean = tag.toLowerCase();
    if (!labels.includes(clean)) labels.push(clean);
    return space;
  });

  // p1..p4 or !1..!4
  text = text.replace(/(^|\s)(?:p|!)([1-4])(?=\s)/gi, (m, space, level) => {
    priority = Number(level);
    return space;
  });

  const take = (regex) => {
    const m = text.match(regex);
    if (!m) return null;
    text = text.replace(regex, ' ');
    return m;
  };

  // today / tonight
  if (take(/\b(?:due\s+)?(?:today|tonight)\b/i)) due = today;
  // tomorrow
  else if (take(/\b(?:due\s+)?tomorrow\b/i)) due = addDaysISO(today, 1);
  // in N days / +Nd
  else {
    const inN = take(/\bin\s+(\d{1,3})\s+days?\b/i) || take(/\+\s?(\d{1,3})\s?d\b/i);
    if (inN) due = addDaysISO(today, Number(inN[1]));
  }

  if (!due) {
    // next <weekday>
    const nextWd = take(/\bnext\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (nextWd) {
      const target = WEEKDAYS.indexOf(nextWd[1].toLowerCase());
      const base = fromISO(today);
      let delta = (target - base.getDay() + 7) % 7;
      due = addDaysISO(today, delta === 0 ? 7 : delta);
    }
  }

  if (!due) {
    // plain <weekday> = the coming one, today included
    const wd = take(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (wd) {
      const target = WEEKDAYS.indexOf(wd[1].toLowerCase());
      const delta = (target - fromISO(today).getDay() + 7) % 7;
      due = addDaysISO(today, delta);
    }
  }

  if (!due) {
    const iso = take(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) {
      due = `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`;
    }
  }

  if (!due) {
    // dd/mm or dd/mm/yyyy (day first, as used in India)
    const dm = take(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
    if (dm) {
      const day = Number(dm[1]);
      const month = Number(dm[2]);
      let year = dm[3] ? Number(dm[3]) : fromISO(today).getFullYear();
      if (year < 100) year += 2000;
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        due = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
  }

  const title = text.replace(/\s+/g, ' ').trim();
  return { title: title || String(input || '').trim(), due, priority, labels };
}

/** Short human summary of what the parser found, for the live hint line. */
export function describeParse(parsed, today = todayISO()) {
  const bits = [];
  if (parsed.due) {
    const f = formatDue(parsed.due, today);
    bits.push(`due ${f.text.toLowerCase()}`);
  }
  if (parsed.priority < 4) bits.push(`P${parsed.priority}`);
  if (parsed.labels.length) bits.push(parsed.labels.map((l) => '#' + l).join(' '));
  return bits.join(' · ');
}
