// Checks the hints in data.js against an open country dataset.
//
// Run (Node 22 or newer):
//   node tools/check-hints.mjs <countries.json>
//
// countries.json: github.com/mledoze/countries (ODbL licence), downloaded by hand, not part of the game.
// What is checked automatically:
//   "It borders A, B and C."       -> every named country is a land neighbour
//   "Its only land border is with" -> exactly that one neighbour
//   "landlocked"                   -> the dataset says landlocked
//   "Its capital is X." / "Its seat of government is X." -> matches the dataset's capital
// Everything else (islands, "largest country", …) is listed with the facts that help you check it by hand.

import { readFileSync } from 'node:fs';
import { COUNTRIES } from '../data.js';

const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));

// Find a country by the name we use in the hints ("the Netherlands", "Turkey", "The Gambia").
const simplify = (name) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^the /, '');
const byName = new Map();
for (const c of data) {
  for (const name of [c.name.common, c.name.official, ...c.altSpellings]) byName.set(simplify(name), c);
}
byName.set('turkey', data.find((c) => c.cca3 === 'TUR')); // the dataset uses Türkiye
const find = (name) => byName.get(simplify(name));
const nameOf = (cca3) => data.find((c) => c.cca3 === cca3)?.name.common ?? cca3;

// "France, Switzerland and Austria" -> ['France', 'Switzerland', 'Austria']
const splitList = (text) => text.split(/, | and /).map((s) => s.trim()).filter(Boolean);

let problems = 0;
const manual = [];

for (const country of COUNTRIES) {
  const me = find(country.name);
  if (!me) {
    console.log(`?  ${country.name}: not found in the dataset`);
    problems++;
    continue;
  }
  const facts = `borders: ${me.borders.map(nameOf).join(', ') || 'none'}; landlocked: ${me.landlocked}; area: ${me.area} km²`;

  for (const hint of country.hints.slice(1)) {
    let checked = false;

    const borders = hint.match(/borders (.+?)(?: and lies .*)?\.$/);
    if (borders) {
      checked = true;
      for (const name of splitList(borders[1])) {
        const other = find(name);
        if (!other) {
          console.log(`?  ${country.name}: "${name}" not found in the dataset`);
          problems++;
        } else if (!me.borders.includes(other.cca3)) {
          console.log(`✗  ${country.name}: does not border ${name}. Real neighbours: ${me.borders.map(nameOf).join(', ')}`);
          problems++;
        }
      }
    }

    const only = hint.match(/only land border is with (.+)\.$/);
    if (only) {
      checked = true;
      const other = find(only[1]);
      if (!other || me.borders.length !== 1 || me.borders[0] !== other.cca3) {
        console.log(`✗  ${country.name}: "${hint}" but neighbours are: ${me.borders.map(nameOf).join(', ')}`);
        problems++;
      }
    }

    if (/landlocked/.test(hint) && !me.landlocked) {
      console.log(`✗  ${country.name}: hint says landlocked, the dataset says it has a coast`);
      problems++;
    }

    const capital = hint.match(/Its (?:capital|seat of government) is (.+)\.$/);
    if (capital) {
      checked = true;
      if (!me.capital.map(simplify).includes(simplify(capital[1]))) {
        console.log(`✗  ${country.name}: capital "${capital[1]}", the dataset says ${me.capital.join(' / ')}`);
        problems++;
      }
    }

    if (!checked) manual.push(`   ${country.name}: "${hint}"  (${facts})`);
  }
}

console.log(problems ? `\n${problems} problem(s) found.` : '\nAll borders and capitals match the dataset.');
if (manual.length) console.log(`\nCheck by hand:\n${manual.join('\n')}`);
