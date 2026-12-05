// Naming the invented country: talking to Supabase with plain fetch (no npm package).
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const namesEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

// "  UKRADIA " and "ukradia" must count as the same name.
export function normalizeName(input) {
  return input.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Same rules as the CHECK in supabase.sql: 2–24 characters, letters, spaces and hyphens,
// starting with a letter. \p{L} = any letter, also é or ø.
export function isValidName(name) {
  return name.length >= 2 && name.length <= 24 && /^\p{L}[\p{L} -]*$/u.test(name);
}

// "new ukradia" → "New Ukradia"
export function displayName(name) {
  return name.replace(/(^|[ -])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
}

const headers = {
  apikey: SUPABASE_KEY, // publishable keys go in the apikey header only
  'Content-Type': 'application/json',
};

// Returns 'saved', or 'duplicate' when this player already named today's country.
export async function submitName(puzzle, name, player) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/country_names`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=minimal' }, // don't send the row back: we may not read it
    body: JSON.stringify({ puzzle, name, player }),
  });
  if (response.status === 409) return 'duplicate';
  if (!response.ok) throw new Error(`Saving the name failed (${response.status})`);
  return 'saved';
}

// { total, same, top: [{ name, count }] }
export async function nameStats(puzzle, name) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/name_stats`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ p_puzzle: puzzle, p_name: name }),
  });
  if (!response.ok) throw new Error(`Loading the stats failed (${response.status})`);
  return response.json();
}
