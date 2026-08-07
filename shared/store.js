// Device-side persistence. Only import this from pages/ (it depends on
// @zos/storage, which doesn't exist outside the watch runtime).
import { LocalStorage } from '@zos/storage';

const ACTIVE_MATCH_KEY = 'padeltrace_active_match';
const HISTORY_KEY = 'padeltrace_history';
const SETTINGS_KEY = 'padeltrace_settings';
const ROSTER_KEY = 'padeltrace_roster';
const MAX_HISTORY_ENTRIES = 50;

export const DEFAULT_SETTINGS = {
  goldenPoint: true,
  matchFormat: 'BEST_OF_3',
  thirdSetMode: 'SUPER_TIEBREAK',
  maxSets: 3,
  theme: 'dark',
  accentColor: 'amber',
};

// team_a always renders on top, team_b always on bottom (see pages/index.js
// layout), so "Them" on top / "Us" on bottom matches how most players think
// about a live match -- names are freely editable per-match in pages/setup.js,
// this is just the placeholder shown before anyone types real names.
export const DEFAULT_ROSTER = {
  team_a: { id: 't1', name: 'Them', players: ['Them'], color: 'blue' },
  team_b: { id: 't2', name: 'Us', players: ['Us'], color: 'red' },
};

let storage = null;
function db() {
  if (!storage) storage = new LocalStorage();
  return storage;
}

export function loadSettings() {
  return db().getItem(SETTINGS_KEY, DEFAULT_SETTINGS);
}

export function saveSettings(settings) {
  db().setItem(SETTINGS_KEY, settings);
}

export function loadActiveMatch() {
  return db().getItem(ACTIVE_MATCH_KEY, null);
}

export function saveActiveMatch(match) {
  db().setItem(ACTIVE_MATCH_KEY, match);
}

export function clearActiveMatch() {
  db().removeItem(ACTIVE_MATCH_KEY);
}

export function loadRoster() {
  return db().getItem(ROSTER_KEY, DEFAULT_ROSTER);
}

export function saveRoster(roster) {
  db().setItem(ROSTER_KEY, roster);
}

export function loadHistory() {
  return db().getItem(HISTORY_KEY, []);
}

export function appendToHistory(match) {
  const history = loadHistory();
  history.unshift(match);
  if (history.length > MAX_HISTORY_ENTRIES) history.length = MAX_HISTORY_ENTRIES;
  db().setItem(HISTORY_KEY, history);
  return history;
}
