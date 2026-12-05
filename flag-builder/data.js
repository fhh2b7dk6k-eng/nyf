// All game data. Sources and open questions: Projecten/Flag Builder.md in the vault.
// Hint 1 is the UN M49 region (free), hint 2 the neighbours or a fact, hint 3 the capital.

// One shade per colour name, so "red" always looks the same in the game.
export const COLORS = {
  red: '#C8102E',
  white: '#FFFFFF',
  blue: '#003DA5',
  lightblue: '#74ACDF',
  black: '#000000',
  yellow: '#FFCD00',
  green: '#009A44',
  orange: '#FF8200',
};

// One option per colour SET. Countries with the same set (France, the Netherlands, Norway …)
// share an option. The order is how the colours get painted: first = field or top/left stripe.
export const PALETTES = {
  'red-white-blue': { label: 'Red, white, blue', colors: ['red', 'white', 'blue'] },
  'black-red-yellow': { label: 'Black, red, yellow', colors: ['black', 'red', 'yellow'] },
  'green-white-red': { label: 'Green, white, red', colors: ['green', 'white', 'red'] },
  'green-white-orange': { label: 'Green, white, orange', colors: ['green', 'white', 'orange'] },
  'blue-yellow-red': { label: 'Blue, yellow, red', colors: ['blue', 'yellow', 'red'] },
  'green-yellow-red': { label: 'Green, yellow, red', colors: ['green', 'yellow', 'red'] },
  'green-black-yellow': { label: 'Green, black, yellow', colors: ['green', 'black', 'yellow'] },
  'lightblue-white-yellow': { label: 'Light blue, white, yellow', colors: ['lightblue', 'white', 'yellow'] },
  'red-white': { label: 'Red, white', colors: ['red', 'white'] },
  'blue-yellow': { label: 'Blue, yellow', colors: ['blue', 'yellow'] },
  'white-blue': { label: 'White, blue', colors: ['white', 'blue'] },
  'green-red': { label: 'Green, red', colors: ['green', 'red'] },
  'red-yellow': { label: 'Red, yellow', colors: ['red', 'yellow'] },
};

export const LAYOUTS = {
  'horizontal-3': { label: 'Three horizontal stripes' },
  'vertical-3': { label: 'Three vertical stripes' },
  'horizontal-2': { label: 'Two horizontal stripes' },
  'vertical-2': { label: 'Two vertical halves' },
  'horizontal-5': { label: 'Five stripes, wide middle' },
  'nordic-cross': { label: 'Nordic cross' },
  'hoist-triangle': { label: 'Triangle at the pole' },
  saltire: { label: 'Diagonal cross' },
  'stripes-canton': { label: 'Stripes with a cross' },
  plain: { label: 'Plain field' },
};

export const EMBLEMS = {
  disc: { label: 'Disc' },
  star: { label: 'Star' },
  stars: { label: 'Five stars' },
  sun: { label: 'Sun' },
  crescent: { label: 'Crescent and star' },
  cross: { label: 'Cross' },
  wheel: { label: 'Wheel' },
};

export const COUNTRIES = [
  // Europe
  { name: 'the Netherlands', palette: 'red-white-blue', layout: 'horizontal-3', emblem: null,
    hints: ['A country in Western Europe.', 'It borders Germany and Belgium.', 'Its capital is Amsterdam.'] },
  { name: 'Germany', palette: 'black-red-yellow', layout: 'horizontal-3', emblem: null,
    hints: ['A country in Western Europe.', 'It borders the Netherlands, Poland and Austria.', 'Its capital is Berlin.'] },
  { name: 'France', palette: 'red-white-blue', layout: 'vertical-3', emblem: null,
    hints: ['A country in Western Europe.', 'It borders Belgium, Germany and Spain.', 'Its capital is Paris.'] },
  { name: 'Belgium', palette: 'black-red-yellow', layout: 'vertical-3', emblem: null,
    hints: ['A country in Western Europe.', 'It borders the Netherlands, Germany and France.', 'Its capital is Brussels.'] },
  { name: 'Switzerland', palette: 'red-white', layout: 'plain', emblem: 'cross',
    hints: ['A country in Western Europe.', 'It is landlocked and borders Germany, France and Italy.', 'Its seat of government is Bern.'] },

  { name: 'Ireland', palette: 'green-white-orange', layout: 'vertical-3', emblem: null,
    hints: ['A country in Northern Europe.', 'It shares an island with part of the United Kingdom.', 'Its capital is Dublin.'] },
  { name: 'Denmark', palette: 'red-white', layout: 'nordic-cross', emblem: null,
    hints: ['A country in Northern Europe.', 'Its only land border is with Germany.', 'Its capital is Copenhagen.'] },
  { name: 'Sweden', palette: 'blue-yellow', layout: 'nordic-cross', emblem: null,
    hints: ['A country in Northern Europe.', 'It borders Norway and Finland.', 'Its capital is Stockholm.'] },
  { name: 'Finland', palette: 'white-blue', layout: 'nordic-cross', emblem: null,
    hints: ['A country in Northern Europe.', 'It borders Sweden, Norway and Russia.', 'Its capital is Helsinki.'] },
  { name: 'Norway', palette: 'red-white-blue', layout: 'nordic-cross', emblem: null,
    hints: ['A country in Northern Europe.', 'It borders Sweden, Finland and Russia.', 'Its capital is Oslo.'] },
  { name: 'Iceland', palette: 'red-white-blue', layout: 'nordic-cross', emblem: null,
    hints: ['A country in Northern Europe.', 'It is an island in the North Atlantic.', 'Its capital is Reykjavík.'] },

  { name: 'Russia', palette: 'red-white-blue', layout: 'horizontal-3', emblem: null,
    hints: ['A country in Eastern Europe.', 'It is the largest country in the world by area.', 'Its capital is Moscow.'] },
  { name: 'Hungary', palette: 'green-white-red', layout: 'horizontal-3', emblem: null,
    hints: ['A country in Eastern Europe.', 'It is landlocked and borders Austria and Romania.', 'Its capital is Budapest.'] },
  { name: 'Romania', palette: 'blue-yellow-red', layout: 'vertical-3', emblem: null,
    hints: ['A country in Eastern Europe.', 'It borders Hungary and Ukraine and lies on the Black Sea.', 'Its capital is Bucharest.'] },
  { name: 'Poland', palette: 'red-white', layout: 'horizontal-2', emblem: null,
    hints: ['A country in Eastern Europe.', 'It borders Germany and Ukraine.', 'Its capital is Warsaw.'] },
  { name: 'Ukraine', palette: 'blue-yellow', layout: 'horizontal-2', emblem: null,
    hints: ['A country in Eastern Europe.', 'It borders Poland and Romania.', 'Its capital is Kyiv.'] },
  { name: 'the Czech Republic', palette: 'red-white-blue', layout: 'hoist-triangle', emblem: null,
    hints: ['A country in Eastern Europe.', 'It is landlocked and borders Germany, Poland and Austria.', 'Its capital is Prague.'] },

  { name: 'Italy', palette: 'green-white-red', layout: 'vertical-3', emblem: null,
    hints: ['A country in Southern Europe.', 'It borders France, Switzerland and Austria.', 'Its capital is Rome.'] },
  { name: 'Greece', palette: 'white-blue', layout: 'stripes-canton', emblem: null,
    hints: ['A country in Southern Europe.', 'It borders Albania, North Macedonia, Bulgaria and Turkey.', 'Its capital is Athens.'] },

  // Asia
  { name: 'Turkey', palette: 'red-white', layout: 'plain', emblem: 'crescent',
    hints: ['A country in Western Asia.', 'It borders Greece and Georgia.', 'Its capital is Ankara.'] },
  { name: 'India', palette: 'green-white-orange', layout: 'horizontal-3', emblem: 'wheel',
    hints: ['A country in Southern Asia.', 'It borders Pakistan, China and Bangladesh.', 'Its capital is New Delhi.'] },
  { name: 'Bangladesh', palette: 'green-red', layout: 'plain', emblem: 'disc',
    hints: ['A country in Southern Asia.', 'It borders India and Myanmar.', 'Its capital is Dhaka.'] },
  { name: 'Japan', palette: 'red-white', layout: 'plain', emblem: 'disc',
    hints: ['A country in Eastern Asia.', 'It is an island country in the Pacific Ocean.', 'Its capital is Tokyo.'] },
  { name: 'China', palette: 'red-yellow', layout: 'plain', emblem: 'stars',
    hints: ['A country in Eastern Asia.', 'It borders India, Mongolia and Vietnam.', 'Its capital is Beijing.'] },
  { name: 'Vietnam', palette: 'red-yellow', layout: 'plain', emblem: 'star',
    hints: ['A country in South-eastern Asia.', 'It borders China, Laos and Cambodia.', 'Its capital is Hanoi.'] },
  { name: 'Thailand', palette: 'red-white-blue', layout: 'horizontal-5', emblem: null,
    hints: ['A country in South-eastern Asia.', 'It borders Myanmar, Laos, Cambodia and Malaysia.', 'Its capital is Bangkok.'] },

  // Africa
  { name: 'Algeria', palette: 'green-white-red', layout: 'vertical-2', emblem: 'crescent',
    hints: ['A country in Northern Africa.', 'It borders Morocco, Tunisia and Libya.', 'Its capital is Algiers.'] },
  { name: 'Senegal', palette: 'green-yellow-red', layout: 'vertical-3', emblem: 'star',
    hints: ['A country in Western Africa.', 'It almost completely surrounds The Gambia.', 'Its capital is Dakar.'] },

  // Americas
  { name: 'Jamaica', palette: 'green-black-yellow', layout: 'saltire', emblem: null,
    hints: ['A country in the Caribbean.', 'It is an island south of Cuba.', 'Its capital is Kingston.'] },
  { name: 'Argentina', palette: 'lightblue-white-yellow', layout: 'horizontal-3', emblem: 'sun',
    hints: ['A country in South America.', 'It borders Chile, Bolivia, Paraguay, Brazil and Uruguay.', 'Its capital is Buenos Aires.'] },
];

// Catch typos early: a country pointing to a part that doesn't exist breaks the game silently.
export function checkData() {
  const problems = [];
  for (const c of COUNTRIES) {
    if (!PALETTES[c.palette]) problems.push(`${c.name}: unknown palette "${c.palette}"`);
    if (!LAYOUTS[c.layout]) problems.push(`${c.name}: unknown layout "${c.layout}"`);
    if (c.emblem !== null && !EMBLEMS[c.emblem]) problems.push(`${c.name}: unknown emblem "${c.emblem}"`);
    if (c.hints.length !== 3) problems.push(`${c.name}: needs exactly 3 hints`);
  }
  for (const [id, p] of Object.entries(PALETTES)) {
    for (const name of p.colors) if (!COLORS[name]) problems.push(`palette ${id}: unknown colour "${name}"`);
  }
  return problems;
}
