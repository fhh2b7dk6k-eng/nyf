// Puzzle of the day, without a server.
//
// 1. Make a list of every possible mystery flag (colours × layout × emblem) that is fair.
// 2. Shuffle that list once, always in the same way (seeded random).
// 3. Puzzle #N is item N of the list. No repeats until the whole list has been played.
import { COUNTRIES, PALETTES, LAYOUTS, EMBLEMS } from './data.js';

const START = new Date(2026, 11, 3); // 3 December 2026 = puzzle #1
const SHUFFLE_SEED = 20261203;

export function dayNumber(date = new Date()) {
  const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Math.round instead of floor: a day with a clock change is 23 or 25 hours long.
  return Math.max(1, Math.round((today - START) / 86_400_000) + 1);
}

// Milliseconds until the next puzzle (local midnight).
// The calendar day of a puzzle number (for the archive).
export function dateFor(number) {
  const date = new Date(START);
  date.setDate(date.getDate() + number - 1);
  return date;
}

export function msUntilNext(now = new Date()) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return midnight - now;
}

// Small seeded random generator (mulberry32): same seed → same sequence of numbers.
function seededRandom(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const PARTS = ['palette', 'layout', 'emblem'];

// A source country is fair when it shares exactly ONE part with the mystery flag.
// Otherwise one hint gives away two answers (colours of Norway + layout of Iceland).
function fairSource(country, target, part) {
  return PARTS.every((p) => (p === part ? country[p] === target[p] : country[p] !== target[p]));
}

function buildAllPuzzles() {
  const puzzles = [];
  for (const palette of Object.keys(PALETTES)) {
    for (const layout of Object.keys(LAYOUTS)) {
      for (const emblem of Object.keys(EMBLEMS)) {
        const target = { palette, layout, emblem };
        // A real flag is not a mystery.
        if (COUNTRIES.some((c) => PARTS.every((p) => c[p] === target[p]))) continue;

        const options = Object.fromEntries(
          PARTS.map((part) => [part, COUNTRIES.filter((c) => fairSource(c, target, part))]),
        );
        if (PARTS.some((part) => options[part].length === 0)) continue;
        puzzles.push({ target, options });
      }
    }
  }
  return shuffle(puzzles, seededRandom(SHUFFLE_SEED));
}

const ALL = buildAllPuzzles();
export const PUZZLE_COUNT = ALL.length;

export function puzzleFor(number = dayNumber()) {
  const { target, options } = ALL[(number - 1) % ALL.length];
  // Which country gives each part can vary; pick it the same way for everyone on this day.
  const random = seededRandom(number * 7919);
  const sources = {};
  for (const part of PARTS) {
    const free = options[part].filter((c) => !Object.values(sources).includes(c));
    sources[part] = free[Math.floor(random() * free.length)];
  }
  return { number, target, sources };
}
