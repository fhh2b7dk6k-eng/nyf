import { COLORS, PALETTES, LAYOUTS, EMBLEMS, COUNTRIES, checkData } from './data.js';
import { flagSVG, clearestPair } from './flag.js';
import { hangFlag } from './cloth.js';
import { puzzleFor, dayNumber, dateFor, msUntilNext } from './puzzle.js';
import { regionFromHint, regionMapSVG, checkRegions } from './regionmap.js';
import { namesEnabled, normalizeName, isValidName, displayName, submitName, nameStats } from './names.js';

const MAX_GUESSES = 5;
const REVEAL_STEP = 350; // ms between the ✓/✗ of colours, layout and emblem
const SLOTS = [
  { key: 'palette', name: 'Colors', options: PALETTES },
  { key: 'layout', name: 'Layout', options: LAYOUTS },
  { key: 'emblem', name: 'Emblem', options: EMBLEMS },
];

// Grey placeholders while a part hasn't been chosen yet.
const GREYS = ['#9AA5B1', '#E3E7EC', '#5B6773'];
const GREYS_EMBLEM = ['#E3E7EC', '#3B4652'];

const problems = [...checkData(), ...checkRegions(COUNTRIES)];
if (problems.length) console.error('Flag Builder data problems:\n' + problems.join('\n'));

// Which puzzle: ?day=7 shows puzzle #7. Anything that isn't a whole number ≥ 1 is ignored.
//   daily   = today's puzzle (counts in your stats)
//   archive = an earlier day (doesn't count)
//   test    = a day that hasn't come yet, for testing (doesn't count, no names)
const today = dayNumber();
const dayParam = Number(new URLSearchParams(location.search).get('day'));
const requested = Number.isInteger(dayParam) && dayParam >= 1 ? dayParam : today;
const mode = requested < today ? 'archive' : requested > today ? 'test' : 'daily';
const counts = mode === 'daily';
const puzzle = puzzleFor(requested);
const storageKey = `flag-builder-v2-${puzzle.number}`;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const $ = (selector) => document.querySelector(selector);
const el = {
  game: $('.game'),
  stripe: $('[data-stripe]'),
  number: $('[data-number]'),
  todayLink: $('[data-today-link]'),
  archive: $('[data-archive]'),
  archiveOpen: $('[data-archive-open]'),
  archiveList: $('[data-archive-list]'),
  dist: $('[data-dist]'),
  distList: $('[data-dist-list]'),
  nameTitle: $('[data-name-title]'),
  previewBox: $('.preview'),
  previewFlag: $('.preview__flag'),
  preview: $('[data-preview]'),
  previewEmpty: $('[data-preview-empty]'),
  tries: $('[data-tries]'),
  attempt: $('[data-attempt]'),
  form: $('[data-form]'),
  submit: $('[data-submit]'),
  history: $('[data-history]'),
  historyBlock: $('[data-history-block]'),
  result: $('[data-result]'),
  resultTitle: $('[data-result-title]'),
  resultScore: $('[data-result-score]'),
  resultFlag: $('[data-result-flag]'),
  resultSources: $('[data-result-sources]'),
  stats: $('[data-stats]'),
  countdown: $('[data-countdown]'),
  share: $('[data-share]'),
  shareText: $('[data-share-text]'),
  status: $('[data-status]'),
  help: $('[data-help]'),
  helpOpen: $('[data-help-open]'),
  naming: $('[data-naming]'),
  nameForm: $('[data-name-form]'),
  nameInput: $('[data-name-input]'),
  nameButton: $('[data-name-button]'),
  nameError: $('[data-name-error]'),
  nameResult: $('[data-name-result]'),
  nameSame: $('[data-name-same]'),
  nameTop: $('[data-name-top]'),
  nameTopEmpty: $('[data-name-top-empty]'),
};

// ---------- Storage (always in try/catch: private windows can block it) ----------

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The game still works, it just forgets.
  }
}

// ---------- State ----------

const state = read(storageKey, { guesses: [], hints: { palette: 0, layout: 0, emblem: 0 } });
const pick = { palette: null, layout: null, emblem: null };
let revealing = false;
let justFinished = false; // true right after the last guess: only then the flag is put together (not on reload)
let shownFlag = ''; // which parts the preview shows now, so it only waves when something changed
let optionColors; // the palette the layout and emblem options are drawn in

const save = () => write(storageKey, state);

const isRight = (guess, key) => guess[key] === puzzle.target[key];
const solved = (key) => state.guesses.some((g) => isRight(g, key));
const wrongPicks = (key) => new Set(state.guesses.filter((g) => !isRight(g, key)).map((g) => g[key]));
const won = () => state.guesses.some((g) => SLOTS.every((s) => isRight(g, s.key)));
const finished = () => won() || state.guesses.length >= MAX_GUESSES;
const hintsUsed = () => SLOTS.reduce((sum, s) => sum + state.hints[s.key], 0);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const hintCount = (n) => count(n, 'hint', 'hints');
const guessCount = (n) => count(n, 'guess', 'guesses');

// From part ids to something flagSVG can draw.
function toFlag({ palette, layout, emblem }) {
  return {
    colors: palette ? PALETTES[palette].colors.map((name) => COLORS[name]) : GREYS,
    layout,
    emblem,
  };
}

// The preview: colours without a layout are shown as vertical stripes (like the colour options),
// otherwise a plain field would only show the first colour.
function toPreview(parts) {
  if (!parts.palette || parts.layout) return toFlag(parts);
  const stripes = PALETTES[parts.palette].colors.length === 2 ? 'vertical-2' : 'vertical-3';
  return toFlag({ ...parts, layout: stripes });
}

// The same flag in words, for screen readers.
function describe({ palette, layout, emblem }) {
  if (!palette && !layout && !emblem) return 'nothing chosen yet';
  return [
    palette ? PALETTES[palette].label.toLowerCase() : 'colors not chosen',
    layout ? LAYOUTS[layout].label.toLowerCase() : 'layout not chosen',
    emblem ? `${EMBLEMS[emblem].label.toLowerCase()} emblem` : 'emblem not chosen',
  ].join('; ');
}

// ---------- Header stripe: every colour in the game ----------

el.stripe.innerHTML = Object.values(COLORS).map((hex) => `<span style="background:${hex}"></span>`).join('');

// ---------- Build the options once ----------

// Layouts and emblems in the colours you picked, or grey as long as you haven't.
function optionVisual(key, id, palette = null) {
  const { colors } = toFlag({ palette });
  if (key === 'palette') {
    const stripes = PALETTES[id].colors.map((name) => `<span style="background:${COLORS[name]}"></span>`).join('');
    return `<span class="swatches">${stripes}</span>`;
  }
  if (key === 'layout') return flagSVG({ colors, layout: id, emblem: null });
  // Emblems are shown large on a plain field: on some layouts they'd be too small to recognise
  return flagSVG({ colors: palette ? clearestPair(colors) : GREYS_EMBLEM, layout: 'plain', emblem: id });
}

// Redraw the layout and emblem options when you pick other colours.
function colorOptions() {
  if (optionColors === pick.palette) return;
  optionColors = pick.palette;
  for (const key of ['layout', 'emblem']) {
    for (const input of el.form.querySelectorAll(`[data-slot="${key}"] input`)) {
      input.closest('.option').querySelector('.option__visual').innerHTML = optionVisual(key, input.value, pick.palette);
    }
  }
}

el.tries.innerHTML = '<span class="try"></span>'.repeat(MAX_GUESSES);

for (const slot of SLOTS) {
  const fieldset = el.form.querySelector(`[data-slot="${slot.key}"]`);
  const list = fieldset.querySelector('[data-options]');
  for (const [id, option] of Object.entries(slot.options)) {
    const label = document.createElement('label');
    label.className = 'option';
    label.innerHTML = `
      <input type="radio" name="${slot.key}" value="${id}" class="visually-hidden">
      <span class="option__visual">${optionVisual(slot.key, id)}</span>
      <span class="option__label">${option.label}<span class="visually-hidden" data-option-state></span></span>`;
    list.append(label);
  }
  list.addEventListener('change', (event) => {
    pick[slot.key] = event.target.value;
    update();
  });
  // The map for the first hint never changes: draw it once (map.js is big, update() runs often)
  const region = regionFromHint(puzzle.sources[slot.key].hints[0]);
  if (region) fieldset.querySelector('[data-map]').innerHTML = regionMapSVG(region);

  fieldset.querySelector('[data-hint]').addEventListener('click', () => {
    state.hints[slot.key] += 1;
    save();
    update();
    el.status.textContent = `${slot.name} hint: ${puzzle.sources[slot.key].hints[state.hints[slot.key]]}`;
  });
}

// ---------- Bottom bar: jump to a part ----------

for (const link of document.querySelectorAll('[data-step]')) {
  link.addEventListener('click', (event) => {
    event.preventDefault(); // no #hash in the address bar
    const fieldset = el.form.querySelector(`[data-slot="${link.dataset.step}"]`);
    fieldset.scrollIntoView({ block: 'start' }); // smooth or not: decided in CSS (reduced motion)
    const target = fieldset.querySelector('input:checked:not(:disabled)') ?? fieldset.querySelector('input:not(:disabled)');
    target?.focus({ preventScroll: true });
  });
}

// On small screens the sticky preview covers the top: CSS uses its height as scroll padding.
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--preview-h', `${el.previewBox.offsetHeight}px`);
}).observe(el.previewBox);

// ---------- Guessing ----------

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (revealing || finished() || SLOTS.some((s) => !pick[s.key])) return;

  const guess = { ...pick };
  state.guesses.push(guess);
  save();

  el.status.textContent = SLOTS.map((s) => `${s.name} ${isRight(guess, s.key) ? 'correct' : 'wrong'}`).join('. ') + '.';

  // First the ✓/✗ appear one by one, then the options update. Without motion: straight away.
  revealing = true;
  el.submit.disabled = true;
  renderHistory(true);
  const wait = reduceMotion.matches ? 0 : REVEAL_STEP * SLOTS.length + 250;
  setTimeout(() => {
    revealing = false;
    for (const s of SLOTS) if (!isRight(guess, s.key)) pick[s.key] = null; // choose again
    if (finished()) recordStats();
    justFinished = finished();
    update();
    if (finished()) {
      el.resultTitle.focus({ preventScroll: true });
      el.result.scrollIntoView({ block: 'start' });
    } else {
      shake(el.previewFlag);
    }
  }, wait);
});

// One-off CSS animation: add the class, remove it when the animation ends so it can run again.
function shake(element) {
  if (reduceMotion.matches) return;
  element.classList.remove('is-shaking');
  void element.offsetWidth; // restart the animation if it was still running
  element.classList.add('is-shaking');
  element.addEventListener('animationend', () => element.classList.remove('is-shaking'), { once: true });
}

// ---------- The end: three parts become one flag ----------

const PART_STEP = 750; // ms per part

// Each part flies from its country into the flag, which changes when the part arrives.
function assembleFlag(flag, label) {
  const parts = { palette: null, layout: null, emblem: null };
  hangFlag(el.resultFlag, toPreview(parts), label);
  const items = [...el.resultSources.children];

  SLOTS.forEach((slot, i) => {
    const wait = { delay: i * PART_STEP, fill: 'backwards', easing: 'ease-out' };
    items[i].animate([{ opacity: 0, transform: 'translateY(0.5rem)' }, { opacity: 1, transform: 'none' }], { ...wait, duration: 250 });

    // A copy makes the trip, so the part itself stays next to its country
    const visual = items[i].querySelector('.source__visual');
    const copy = visual.cloneNode(true);
    copy.classList.add('source__visual--flying');
    visual.after(copy);
    const from = visual.getBoundingClientRect();
    const to = el.resultFlag.getBoundingClientRect();
    const dx = to.x + to.width / 2 - (from.x + from.width / 2);
    const dy = to.y + to.height / 2 - (from.y + from.height / 2);
    const trip = copy.animate(
      [
        { transform: 'none', opacity: 0 },
        { transform: 'none', opacity: 1, offset: 0.2 },
        { transform: `translate(${dx}px, ${dy}px) scale(1.8)`, opacity: 0 },
      ],
      { ...wait, delay: wait.delay + 200, duration: PART_STEP - 150, easing: 'ease-in' },
    );
    trip.finished.then(() => {
      copy.remove();
      parts[slot.key] = flag[slot.key];
      const last = i === SLOTS.length - 1;
      hangFlag(el.resultFlag, toPreview(parts), label, last ? { wave: won() ? 13 : 5, ms: 3500 } : {});
    });
  });
}

// ---------- Stats: streak over several days ----------

const NO_STATS = { played: 0, wins: 0, streak: 0, best: 0, lastNumber: 0, lastWin: 0, dist: [0, 0, 0, 0, 0] };

function recordStats() {
  if (!counts) return; // archive and test puzzles don't count
  const saved = read('flag-builder-stats', {});
  // Older saves have no dist yet. [...] makes a copy, so += below never changes NO_STATS itself.
  const stats = { ...NO_STATS, ...saved, dist: [...(saved.dist ?? NO_STATS.dist)] };
  if (stats.lastNumber >= puzzle.number) return; // already counted
  stats.played += 1;
  stats.lastNumber = puzzle.number;
  if (won()) {
    stats.wins += 1;
    stats.streak = stats.lastWin === puzzle.number - 1 ? stats.streak + 1 : 1;
    stats.best = Math.max(stats.best, stats.streak);
    stats.lastWin = puzzle.number;
    stats.dist[state.guesses.length - 1] += 1;
  } else {
    stats.streak = 0;
  }
  write('flag-builder-stats', stats);
}

function renderStats() {
  if (!counts) {
    el.stats.innerHTML = `<p>${mode === 'archive' ? 'Archive' : 'Test'} puzzle: not counted in your stats.</p>`;
    el.dist.hidden = true;
    return;
  }
  const s = { ...NO_STATS, ...read('flag-builder-stats', {}) };
  const items = [['Played', s.played], ['Won', s.wins], ['Streak', s.streak], ['Best streak', s.best]];
  el.stats.innerHTML = items.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  renderDistribution(s.dist);
}

// One bar per number of guesses, as wide as its share of your most common result.
// The bar for today's result is highlighted. Screen readers get one sentence per row instead.
function renderDistribution(dist) {
  const most = Math.max(1, ...dist);
  const mine = won() ? state.guesses.length : 0;
  el.distList.innerHTML = dist
    .map((wins, i) => `
      <li class="dist__row${i + 1 === mine ? ' is-mine' : ''}">
        <span class="dist__guesses" aria-hidden="true">${i + 1}</span>
        <span class="dist__bar" style="--share:${(wins / most) * 100}%" aria-hidden="true"><span>${wins}</span></span>
        <span class="visually-hidden">${guessCount(i + 1)}: ${count(wins, 'win', 'wins')}${i + 1 === mine ? ' (today)' : ''}</span>
      </li>`)
    .join('');
  el.dist.hidden = false;
}

// ---------- Countdown to the next flag ----------

let countdownTimer = null;

function startCountdown() {
  if (countdownTimer) return;
  const tick = () => {
    const ms = msUntilNext();
    const t = Math.floor(ms / 1000);
    const hh = String(Math.floor(t / 3600)).padStart(2, '0');
    const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    el.countdown.textContent = ms > 1000 ? `Next flag in ${hh}:${mm}:${ss}` : 'A new flag is ready. Reload the page.';
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

// ---------- Share ----------

el.share.addEventListener('click', async () => {
  const rows = state.guesses.map((g) => SLOTS.map((s) => (isRight(g, s.key) ? '🟩' : '🟥')).join('')).join('\n');
  const score = won() ? `${state.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const named = state.countryName ? `\nI named it ${displayName(state.countryName)}` : '';
  const text = `Flag Builder #${puzzle.number} ${score} 💡${hintsUsed()}\n${rows}${named}`;
  try {
    await navigator.clipboard.writeText(text);
    el.status.textContent = 'Result copied to the clipboard.';
    el.share.textContent = 'Copied!';
  } catch {
    // No clipboard access (older browser, no permission): show the text to copy by hand.
    el.shareText.textContent = text;
    el.shareText.hidden = false;
    el.status.textContent = 'Copying failed. Your result is shown below the button.';
  }
});

// ---------- Naming the invented country (Supabase, see names.js) ----------

let namingShown = false;

// A random id per browser, so the database can allow one name per player per day.
function playerId() {
  let id = read('flag-builder-player', null);
  if (!id) {
    id = crypto.randomUUID();
    write('flag-builder-player', id);
  }
  return id;
}

function showNameError(message) {
  el.nameError.textContent = message;
  el.nameError.hidden = !message;
  el.nameInput.setAttribute('aria-invalid', message ? 'true' : 'false');
}

// Only after a win, only once per page, and not for ?day test puzzles (they would fill the
// database with names for puzzles that haven't been played yet).
function renderNaming() {
  if (namingShown || !namesEnabled || mode === 'test' || !won()) return;
  namingShown = true;
  el.naming.hidden = false;
  if (state.countryName) loadNameStats();
  else el.nameForm.hidden = false;
}

async function loadNameStats() {
  el.nameForm.hidden = true;
  el.nameResult.hidden = false;
  el.nameSame.textContent = 'Counting names…';
  try {
    const { total, same, top } = await nameStats(puzzle.number, state.countryName);
    const name = displayName(state.countryName);
    const others = Math.max(0, same - 1);
    el.nameSame.textContent =
      others === 0
        ? `You named it ${name}. Nobody else came up with that yet: it's all yours. (${count(total, 'player', 'players')} named this country.)`
        : `You named it ${name}, just like ${count(others, 'other player', 'other players')}. (${count(total, 'player', 'players')} named this country.)`;
    el.nameTop.innerHTML = top
      .map((t) => `<li><span>${displayName(t.name)}</span> <span class="names__count">${t.count}</span></li>`)
      .join('');
    el.nameTop.hidden = top.length === 0;
    el.nameTopEmpty.hidden = top.length > 0;
  } catch (error) {
    console.error(error);
    el.nameSame.textContent = `You named it ${displayName(state.countryName)}. The name list can't be reached right now, try again later.`;
    el.nameTop.hidden = true;
    el.nameTopEmpty.hidden = true;
  }
}

el.nameForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = normalizeName(el.nameInput.value);
  if (!isValidName(name)) {
    showNameError('Use 2 to 24 characters: letters, spaces and hyphens, starting with a letter.');
    el.nameInput.focus();
    return;
  }
  showNameError('');
  el.nameButton.disabled = true;
  try {
    await submitName(puzzle.number, name, playerId()); // 'duplicate' is fine: already counted
    state.countryName = name;
    save();
    el.status.textContent = `Saved: ${displayName(name)}.`;
    await loadNameStats();
  } catch (error) {
    console.error(error);
    showNameError("Couldn't save the name. Check your connection and try again.");
  } finally {
    el.nameButton.disabled = false;
  }
});

// ---------- Archive ----------

// What happened with an earlier puzzle, read from its saved state.
function archiveStatus(number) {
  const saved = read(`flag-builder-v2-${number}`, null);
  if (!saved?.guesses?.length) return { state: 'new', text: 'Not played' };
  const target = puzzleFor(number).target;
  if (saved.guesses.some((g) => SLOTS.every((s) => g[s.key] === target[s.key]))) {
    return { state: 'won', text: `Solved in ${guessCount(saved.guesses.length)}` };
  }
  return saved.guesses.length >= MAX_GUESSES ? { state: 'lost', text: 'Out of guesses' } : { state: 'busy', text: 'In progress' };
}

function renderArchive() {
  const rows = [];
  for (let n = today; n >= 1; n--) {
    const { state: status, text } = archiveStatus(n);
    const date = n === today ? 'Today' : dateFor(n).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const current = n === puzzle.number ? ' aria-current="page"' : '';
    rows.push(`
      <li>
        <a class="archive__link" href="${n === today ? './' : `?day=${n}`}"${current}>
          <span class="archive__number">#${n}</span>
          <span class="archive__date">${date}</span>
          <span class="archive__status" data-state="${status}">${text}</span>
        </a>
      </li>`);
  }
  el.archiveList.innerHTML = rows.join('');
}

el.archiveOpen.addEventListener('click', () => {
  renderArchive(); // fresh every time: the status of today's puzzle may have changed
  el.archive.showModal();
});

// ---------- How to play ----------

// The example guess in the explanation (just an example, not today's answer)
const EXAMPLE = { palette: 'green-white-red', layout: 'horizontal-3', emblem: 'star' };
$('[data-help-example]').innerHTML = flagSVG(toFlag(EXAMPLE), `Example guess: ${describe(EXAMPLE)}`);

el.helpOpen.addEventListener('click', () => el.help.showModal());
if (!read('flag-builder-seen', false)) {
  write('flag-builder-seen', true);
  el.help.showModal();
}

// ---------- Drawing the page from the state ----------

function renderHistory(animateLast = false) {
  el.historyBlock.hidden = state.guesses.length === 0;
  el.history.innerHTML = state.guesses
    .map((g, i) => {
      const animate = animateLast && i === state.guesses.length - 1 && !reduceMotion.matches;
      const marks = SLOTS.map((s, j) => {
        const ok = isRight(g, s.key);
        const style = animate ? ` style="--delay:${j * REVEAL_STEP}ms"` : '';
        return `<li class="mark ${ok ? 'mark--right' : 'mark--wrong'}${animate ? ' mark--reveal' : ''}"${style}>${ok ? '✓' : '✗'} ${s.name}</li>`;
      }).join('');
      return `
        <li class="guess">
          <span class="guess__flag">${flagSVG(toFlag(g), `Guess ${i + 1}: ${describe(g)}`)}</span>
          <ul class="guess__marks">${marks}</ul>
        </li>`;
    })
    .join('');
}

function update() {
  const done = finished();

  for (const slot of SLOTS) {
    const { key } = slot;
    const right = solved(key);
    const wrong = wrongPicks(key);
    if (right) pick[key] = puzzle.target[key];

    const fieldset = el.form.querySelector(`[data-slot="${key}"]`);
    for (const input of fieldset.querySelectorAll('input')) {
      const isWrong = wrong.has(input.value);
      const isAnswer = right && input.value === puzzle.target[key];
      const option = input.closest('.option');
      input.checked = pick[key] === input.value;
      input.disabled = done || isWrong || (right && !isAnswer);
      option.classList.toggle('is-wrong', isWrong);
      option.classList.toggle('is-right', isAnswer);
      option.querySelector('[data-option-state]').textContent = isWrong ? ', wrong' : isAnswer ? ', correct' : '';
    }

    // Your choice in the heading
    fieldset.querySelector('[data-choice]').textContent = pick[key] ? ` · ${slot.options[pick[key]].label}` : '';

    // Solved: the part folds to one line, hints and options disappear.
    const source = puzzle.sources[key];
    fieldset.classList.toggle('slot--solved', right);
    const solvedLine = fieldset.querySelector('[data-solved]');
    solvedLine.hidden = !right;
    solvedLine.textContent = right ? `✓ Solved: ${source.name}` : '';

    // Hints: the first is free, the others cost a point each.
    const shown = 1 + state.hints[key];
    fieldset.querySelector('[data-clue]').hidden = right;
    const hints = fieldset.querySelector('[data-hints]');
    hints.innerHTML = source.hints.slice(0, shown).map((h) => `<li>${h}</li>`).join('');

    const button = fieldset.querySelector('[data-hint]');
    button.hidden = done || right || shown >= source.hints.length;
    button.setAttribute('aria-label', `Show another hint for ${slot.name}, costs 1 point`);
    fieldset.querySelector('[data-options]').hidden = right;

    // The matching step in the bottom bar: empty, chosen or solved
    const step = document.querySelector(`[data-step="${key}"]`);
    const status = right ? 'solved' : pick[key] ? 'chosen' : 'empty';
    const spoken = right ? 'solved' : pick[key] ? slot.options[pick[key]].label : 'not chosen yet';
    step.dataset.status = status;
    step.innerHTML = `
      <span class="step__dot" aria-hidden="true">${right ? '✓' : ''}</span>
      <span class="step__label">${slot.name}<span class="visually-hidden">: ${spoken}</span></span>`;
  }

  const nothingPicked = SLOTS.every((s) => !pick[s.key]);
  el.number.textContent = `Puzzle #${puzzle.number}${mode === 'archive' ? ' · Archive' : mode === 'test' ? ' · Test' : ''}`;
  el.todayLink.hidden = mode === 'daily';
  el.nameTitle.textContent = mode === 'daily' ? 'Popular names today' : 'Popular names'; 
  colorOptions();
  const parts = JSON.stringify(pick);
  if (parts !== shownFlag) {
    shownFlag = parts;
    hangFlag(el.preview, toPreview(pick), `Your flag: ${describe(pick)}`, { wave: reduceMotion.matches ? 0 : 8 });
  }
  [...el.tries.children].forEach((flag, i) => flag.classList.toggle('is-down', i < state.guesses.length));
  el.previewEmpty.hidden = !nothingPicked || done;
  el.attempt.textContent = done
    ? ''
    : `Guess ${state.guesses.length + 1} of ${MAX_GUESSES} · ${hintCount(hintsUsed())} used`;
  el.submit.disabled = revealing || done || SLOTS.some((s) => !pick[s.key]);

  // Game over: the builder folds away and the result comes first (one column, no preview).
  el.form.hidden = done;
  el.game.classList.toggle('is-done', done);

  renderHistory(false);

  el.result.hidden = !done;
  if (done) {
    const { sources } = puzzle;
    const guesses = state.guesses.length;
    el.resultTitle.textContent = won() ? `Solved in ${guessCount(guesses)}!` : 'Out of guesses';
    el.resultScore.textContent = won()
      ? `Score: ${guesses + hintsUsed()} (${guessCount(guesses)} + ${hintCount(hintsUsed())}). Lower is better.`
      : `Score: X (${hintCount(hintsUsed())} used).`;
    el.resultSources.innerHTML = SLOTS.map(({ key, name }) => `
      <li class="source">
        <span class="source__visual" aria-hidden="true">${optionVisual(key, puzzle.target[key])}</span>
        <span><strong>${name}</strong> from ${sources[key].name}</span>
      </li>`).join('');
    const label = `Today's flag: ${describe(puzzle.target)}`;
    if (justFinished && !reduceMotion.matches) assembleFlag(puzzle.target, label);
    else hangFlag(el.resultFlag, toFlag(puzzle.target), label);
    justFinished = false;
    renderStats();
    startCountdown();
    renderNaming();
  }
}

update();
