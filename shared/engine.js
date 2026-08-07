// Platform-agnostic padel scoring state machine (FIP rules).
// Pure functions over a plain-object match state so it can run on the
// watch page, the side-service, and in plain Node tests without changes.

export const TEAM_A = 'team_a';
export const TEAM_B = 'team_b';

const POINT_LABELS = ['0', '15', '30', '40'];
const MAX_HISTORY = 50;
const ROTATION_ORDER = [TEAM_A, TEAM_A, TEAM_B, TEAM_B]; // unused directly; see getServerRotationSlot

function other(team) {
  return team === TEAM_A ? TEAM_B : TEAM_A;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createMatch({ settings = {}, roster, startingServer = TEAM_A }) {
  const matchSettings = {
    goldenPoint: true,
    matchFormat: 'BEST_OF_3',
    thirdSetMode: 'SUPER_TIEBREAK', // 'SUPER_TIEBREAK' | 'FULL_SET'
    maxSets: 3,
    ...settings,
  };

  return {
    matchInfo: {
      id: `padel_${Date.now()}`,
      timestampStart: Date.now(),
      timestampEnd: null,
      durationSeconds: 0,
    },
    settings: matchSettings,
    roster,
    current: {
      currentSet: 1,
      gamesCompletedInMatch: 0,
      // Offsets the fixed A1->B1->A2->B2 rotation so the chosen team serves
      // the very first game instead of always defaulting to team_a.
      startingServerSlot: startingServer === TEAM_B ? 1 : 0,
      isTiebreak: false,
      isSuperTiebreak: false,
      pointCounts: { team_a: 0, team_b: 0 },
      tiebreakPoints: { team_a: 0, team_b: 0 },
      games: { team_a: 0, team_b: 0 },
      sets: [],
      gameLog: [],
      matchOver: false,
      winner: null,
    },
    historyStack: [],
  };
}

// --- Point-level display -----------------------------------------------

function pointLabel(n) {
  return POINT_LABELS[Math.min(n, 3)];
}

export function getPointsDisplay(match) {
  const { pointCounts, isTiebreak, isSuperTiebreak, tiebreakPoints } = match.current;
  if (isTiebreak || isSuperTiebreak) {
    return { team_a: String(tiebreakPoints.team_a), team_b: String(tiebreakPoints.team_b) };
  }
  const pa = pointCounts.team_a;
  const pb = pointCounts.team_b;
  const golden = match.settings.goldenPoint;

  if (pa >= 3 && pb >= 3) {
    if (pa === pb) return { team_a: '40', team_b: '40' };
    if (golden) return { team_a: '40', team_b: '40' }; // sudden-death point in progress
    return pa > pb ? { team_a: 'AD', team_b: '40' } : { team_a: '40', team_b: 'AD' };
  }
  return { team_a: pointLabel(pa), team_b: pointLabel(pb) };
}

// --- Win checks -----------------------------------------------------------

function checkGameWinner(pa, pb, goldenPoint) {
  if (goldenPoint) {
    if (pa >= 3 && pb >= 3) {
      if (pa > pb) return TEAM_A;
      if (pb > pa) return TEAM_B;
      return null;
    }
    if (pa >= 4 && pb < 3) return TEAM_A;
    if (pb >= 4 && pa < 3) return TEAM_B;
    return null;
  }
  if (pa >= 4 && pa - pb >= 2) return TEAM_A;
  if (pb >= 4 && pb - pa >= 2) return TEAM_B;
  return null;
}

function checkSetWinner(gamesA, gamesB) {
  if (gamesA >= 6 && gamesA - gamesB >= 2) return TEAM_A;
  if (gamesB >= 6 && gamesB - gamesA >= 2) return TEAM_B;
  if (gamesA === 7 && gamesB === 6) return TEAM_A;
  if (gamesB === 7 && gamesA === 6) return TEAM_B;
  return null;
}

function checkTiebreakWinner(pa, pb, target) {
  if (pa >= target && pa - pb >= 2) return TEAM_A;
  if (pb >= target && pb - pa >= 2) return TEAM_B;
  return null;
}

function setsWon(sets, team) {
  return sets.filter((s) => s.winner === team).length;
}

// --- Serve rotation & side switches ---------------------------------------

// Fixed order is Team A P1 -> Team B P1 -> Team A P2 -> Team B P2, and it
// runs continuously across the whole match (sets don't reset it), so the
// slot is just gamesCompletedInMatch mod 4 with no extra stored state.
export function getServerSlot(match, tiebreakPointNumber = null) {
  const base = (match.current.startingServerSlot + match.current.gamesCompletedInMatch) % 4;
  if (tiebreakPointNumber === null) return base;
  // Point 1 is served by `base`; points 2-3 by the next slot, then every 2
  // points thereafter rotates to the next slot in the fixed order.
  const offset = tiebreakPointNumber === 1 ? 0 : Math.ceil((tiebreakPointNumber - 1) / 2);
  return (base + offset) % 4;
}

export function getServerInfo(match, tiebreakPointNumber = null) {
  const slot = getServerSlot(match, tiebreakPointNumber);
  const team = slot % 2 === 0 ? TEAM_A : TEAM_B;
  const playerIndex = slot < 2 ? 0 : 1;
  return { team, playerIndex, player: match.roster[team].players[playerIndex] };
}

export function isCourtSwapped(match) {
  const { games } = match.current;
  return (games.team_a + games.team_b) % 2 === 1;
}

export function isTiebreakEndSwap(match) {
  const { tiebreakPoints } = match.current;
  const total = tiebreakPoints.team_a + tiebreakPoints.team_b;
  return total > 0 && total % 6 === 0;
}

// Which box the server serves the *next* point from: right (deuce court)
// when the points played so far in this game/tiebreak sum to an even
// number, left (ad court) when odd. One formula covers both regular games
// (0-0, 15-15, 30-30, 40-40 are all "even" -> right, matching real deuce
// court rules) and tiebreaks (point 1 at 0 played -> right; the doc's
// "points 2 & 3 from left then right" example is just this same parity
// rule continuing: 1 played -> left, 2 played -> right). Golden point is
// the one exception this doesn't try to model: FIP rules let the receiving
// team choose their box once the game reaches sudden death, overriding the
// parity convention -- callers should treat the return value as a default,
// not a hard rule, whenever getPointsDisplay() reports a golden-point state.
export function getServeBoxSide(match) {
  const c = match.current;
  const counts = c.isTiebreak || c.isSuperTiebreak ? c.tiebreakPoints : c.pointCounts;
  const total = counts.team_a + counts.team_b;
  return total % 2 === 0 ? 'right' : 'left';
}

// --- History / undo --------------------------------------------------------

function pushHistory(match, scoredBy) {
  match.historyStack.push({
    step: match.historyStack.length + 1,
    scoredBy,
    snapshot: clone(match.current),
  });
  if (match.historyStack.length > MAX_HISTORY) {
    match.historyStack.shift();
  }
}

export function undo(match) {
  const last = match.historyStack.pop();
  if (!last) return match;
  match.current = last.snapshot;
  match.matchInfo.timestampEnd = null;
  return match;
}

// --- Core transition --------------------------------------------------------

function requiredSetsToWin(maxSets) {
  return Math.ceil(maxSets / 2);
}

function startNextSetIfNeeded(match) {
  const c = match.current;
  const needed = requiredSetsToWin(match.settings.maxSets);
  if (setsWon(c.sets, TEAM_A) >= needed || setsWon(c.sets, TEAM_B) >= needed) {
    c.matchOver = true;
    c.winner = setsWon(c.sets, TEAM_A) >= needed ? TEAM_A : TEAM_B;
    match.matchInfo.timestampEnd = Date.now();
    match.matchInfo.durationSeconds = Math.round(
      (match.matchInfo.timestampEnd - match.matchInfo.timestampStart) / 1000
    );
    return;
  }
  c.currentSet += 1;
  c.games = { team_a: 0, team_b: 0 };
  c.pointCounts = { team_a: 0, team_b: 0 };
  c.tiebreakPoints = { team_a: 0, team_b: 0 };
  c.isTiebreak = false;
  c.isSuperTiebreak =
    match.settings.thirdSetMode === 'SUPER_TIEBREAK' &&
    c.currentSet === 3 &&
    setsWon(c.sets, TEAM_A) === 1 &&
    setsWon(c.sets, TEAM_B) === 1;
}

function finishSet(match, winner, gamesA, gamesB, tiebreakScore = null) {
  const c = match.current;
  c.sets.push({ team_a: gamesA, team_b: gamesB, winner, tiebreak: tiebreakScore });
  startNextSetIfNeeded(match);
}

export function scorePoint(match, scoringTeam) {
  if (match.current.matchOver) return match;
  pushHistory(match, scoringTeam);
  const c = match.current;

  if (c.isTiebreak || c.isSuperTiebreak) {
    c.tiebreakPoints[scoringTeam] += 1;
    const target = c.isSuperTiebreak ? 10 : 7;
    const winner = checkTiebreakWinner(c.tiebreakPoints.team_a, c.tiebreakPoints.team_b, target);
    if (winner) {
      c.gamesCompletedInMatch += 1;
      const tbScore = { ...c.tiebreakPoints };
      if (c.isSuperTiebreak) {
        c.gameLog.push({ set: c.currentSet, winner, score: `${tbScore.team_a}-${tbScore.team_b}`, tiebreak: true });
        finishSet(match, winner, winner === TEAM_A ? 1 : 0, winner === TEAM_A ? 0 : 1, tbScore);
      } else {
        c.games[winner] += 1;
        c.gameLog.push({ set: c.currentSet, winner, score: `${c.games.team_a}-${c.games.team_b}`, tiebreak: true });
        finishSet(match, winner, c.games.team_a, c.games.team_b, tbScore);
      }
    }
    return match;
  }

  c.pointCounts[scoringTeam] += 1;
  const winner = checkGameWinner(c.pointCounts.team_a, c.pointCounts.team_b, match.settings.goldenPoint);
  if (!winner) return match;

  c.games[winner] += 1;
  c.gameLog.push({ set: c.currentSet, winner, score: `${c.games.team_a}-${c.games.team_b}`, tiebreak: false });
  c.pointCounts = { team_a: 0, team_b: 0 };
  c.gamesCompletedInMatch += 1;

  if (c.games.team_a === 6 && c.games.team_b === 6) {
    c.isTiebreak = true;
    return match;
  }

  const setWinner = checkSetWinner(c.games.team_a, c.games.team_b);
  if (setWinner) {
    finishSet(match, setWinner, c.games.team_a, c.games.team_b);
  }
  return match;
}

export function isMatchOver(match) {
  return match.current.matchOver;
}

// Manually conclude a match before the normal win condition is reached
// (e.g. a retirement). Winner is whoever has more sets; ties break on
// games in the current set, then arbitrarily on team_a.
export function endMatchManually(match) {
  if (match.current.matchOver) return match;
  const c = match.current;
  const a = setsWon(c.sets, TEAM_A);
  const b = setsWon(c.sets, TEAM_B);
  let winner;
  if (a !== b) winner = a > b ? TEAM_A : TEAM_B;
  else winner = c.games.team_a >= c.games.team_b ? TEAM_A : TEAM_B;

  c.matchOver = true;
  c.winner = winner;
  match.matchInfo.timestampEnd = Date.now();
  match.matchInfo.durationSeconds = Math.round(
    (match.matchInfo.timestampEnd - match.matchInfo.timestampStart) / 1000
  );
  return match;
}
