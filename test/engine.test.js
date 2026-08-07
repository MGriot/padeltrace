import assert from 'node:assert/strict';
import {
  createMatch,
  scorePoint,
  undo,
  getPointsDisplay,
  getServerInfo,
  isCourtSwapped,
  isTiebreakEndSwap,
  getServeBoxSide,
  endMatchManually,
  TEAM_A,
  TEAM_B,
} from '../shared/engine.js';

function roster() {
  return {
    team_a: { id: 't1', name: 'Team Alpha', players: ['Matteo', 'Marco'] },
    team_b: { id: 't2', name: 'Team Beta', players: ['Alex', 'Luca'] },
  };
}

function playGame(match, winner, loserPointsBeforeWin = 0) {
  for (let i = 0; i < loserPointsBeforeWin; i++) scorePoint(match, other(winner));
  for (let i = 0; i < 4; i++) scorePoint(match, winner);
}
function other(t) {
  return t === TEAM_A ? TEAM_B : TEAM_A;
}

// --- Golden point game win ---------------------------------------------
{
  const m = createMatch({ settings: { goldenPoint: true }, roster: roster() });
  scorePoint(m, TEAM_A); // 15-0
  scorePoint(m, TEAM_B); // 15-15
  scorePoint(m, TEAM_A); // 30-15
  scorePoint(m, TEAM_B); // 30-30
  scorePoint(m, TEAM_A); // 40-30
  scorePoint(m, TEAM_B); // 40-40 golden point
  assert.deepEqual(getPointsDisplay(m), { team_a: '40', team_b: '40' });
  scorePoint(m, TEAM_B); // team_b wins golden point -> game
  assert.equal(m.current.games.team_b, 1);
  assert.deepEqual(m.current.pointCounts, { team_a: 0, team_b: 0 });
  console.log('OK: golden point sudden death wins the game');
}

// --- Advantage system: deuce then back to deuce then ad win -------------
{
  const m = createMatch({ settings: { goldenPoint: false }, roster: roster() });
  for (let i = 0; i < 3; i++) { scorePoint(m, TEAM_A); scorePoint(m, TEAM_B); } // 40-40
  scorePoint(m, TEAM_A); // Ad-A
  assert.deepEqual(getPointsDisplay(m), { team_a: 'AD', team_b: '40' });
  scorePoint(m, TEAM_B); // back to deuce
  assert.deepEqual(getPointsDisplay(m), { team_a: '40', team_b: '40' });
  scorePoint(m, TEAM_B); // Ad-B
  scorePoint(m, TEAM_B); // B wins
  assert.equal(m.current.games.team_b, 1);
  console.log('OK: advantage system requires 2-point margin');
}

// --- Full set to 6-4, then 5-5 -> 7-5, then 6-6 tiebreak -----------------
{
  const m = createMatch({ settings: { goldenPoint: true }, roster: roster() });
  for (let i = 0; i < 4; i++) { playGame(m, TEAM_A); playGame(m, TEAM_B); } // 4-4, no premature win
  playGame(m, TEAM_A); // 5-4
  playGame(m, TEAM_A); // 6-4
  assert.equal(m.current.sets.length, 1);
  assert.deepEqual(m.current.sets[0], { team_a: 6, team_b: 4, winner: TEAM_A, tiebreak: null });
  console.log('OK: set won 6-4');
}

{
  const m = createMatch({ settings: { goldenPoint: true }, roster: roster() });
  for (let i = 0; i < 5; i++) { playGame(m, TEAM_A); playGame(m, TEAM_B); } // 5-5
  playGame(m, TEAM_A); // 6-5
  playGame(m, TEAM_A); // 7-5
  assert.equal(m.current.sets[0].team_a, 7);
  assert.equal(m.current.sets[0].team_b, 5);
  console.log('OK: set extends to 7-5 at 5-5');
}

{
  const m = createMatch({ settings: { goldenPoint: true }, roster: roster() });
  for (let i = 0; i < 6; i++) { playGame(m, TEAM_A); playGame(m, TEAM_B); } // 6-6
  assert.equal(m.current.isTiebreak, true);
  // play tiebreak to 7-3
  for (let i = 0; i < 3; i++) scorePoint(m, TEAM_B);
  for (let i = 0; i < 7; i++) scorePoint(m, TEAM_A);
  assert.equal(m.current.sets[0].winner, TEAM_A);
  assert.deepEqual(m.current.sets[0].tiebreak, { team_a: 7, team_b: 3 });
  assert.equal(m.current.currentSet, 2);
  console.log('OK: 6-6 triggers tiebreak, winner recorded as 7-6 with tiebreak score');
}

// --- Super tiebreak 3rd set ------------------------------------------------
{
  const m = createMatch(
    { settings: { goldenPoint: true, thirdSetMode: 'SUPER_TIEBREAK' }, roster: roster() }
  );
  for (let i = 0; i < 3; i++) { playGame(m, TEAM_A); playGame(m, TEAM_B); } // 3-3
  playGame(m, TEAM_A); playGame(m, TEAM_A); playGame(m, TEAM_A); // set 1: A wins 6-3
  for (let i = 0; i < 3; i++) { playGame(m, TEAM_B); playGame(m, TEAM_A); } // 3-3
  playGame(m, TEAM_B); playGame(m, TEAM_B); playGame(m, TEAM_B); // set 2: B wins 6-3, 1-1
  assert.equal(m.current.currentSet, 3);
  assert.equal(m.current.isSuperTiebreak, true);
  for (let i = 0; i < 8; i++) scorePoint(m, TEAM_B);
  for (let i = 0; i < 10; i++) scorePoint(m, TEAM_A);
  assert.equal(m.current.matchOver, true);
  assert.equal(m.current.winner, TEAM_A);
  assert.equal(m.current.sets[2].tiebreak.team_a, 10);
  console.log('OK: 1-1 sets triggers super tiebreak to 10, decides match');
}

// --- Serve rotation across games -----------------------------------------
{
  const m = createMatch({ settings: {}, roster: roster() });
  assert.equal(getServerInfo(m).player, 'Matteo'); // slot 0: team_a p1
  playGame(m, TEAM_A); // 1 game completed -> slot 1
  assert.equal(getServerInfo(m).player, 'Alex'); // team_b p1
  playGame(m, TEAM_B); // slot 2
  assert.equal(getServerInfo(m).player, 'Marco'); // team_a p2
  playGame(m, TEAM_A); // slot 3
  assert.equal(getServerInfo(m).player, 'Luca'); // team_b p2
  playGame(m, TEAM_B); // slot 0 again
  assert.equal(getServerInfo(m).player, 'Matteo');
  console.log('OK: serve rotates A1 -> B1 -> A2 -> B2 continuously');
}

// --- Choosing who serves first -------------------------------------------
{
  const m = createMatch({ settings: {}, roster: roster(), startingServer: TEAM_B });
  assert.equal(getServerInfo(m).player, 'Alex'); // slot 1: team_b p1
  playGame(m, TEAM_A); // slot 2
  assert.equal(getServerInfo(m).player, 'Marco'); // team_a p2
  playGame(m, TEAM_A); // slot 3
  assert.equal(getServerInfo(m).player, 'Luca'); // team_b p2
  playGame(m, TEAM_B); // slot 0
  assert.equal(getServerInfo(m).player, 'Matteo'); // team_a p1
  console.log('OK: startingServer offsets the rotation without breaking its order');
}

// --- Tiebreak point-by-point server rotation ------------------------------
{
  const m = createMatch({ settings: {}, roster: roster() });
  for (let i = 0; i < 6; i++) { playGame(m, TEAM_A); playGame(m, TEAM_B); } // 6-6, slot base = 12 % 4 = 0
  assert.equal(getServerInfo(m, 1).player, 'Matteo'); // point 1: base
  assert.equal(getServerInfo(m, 2).player, 'Alex'); // points 2-3: next slot
  assert.equal(getServerInfo(m, 3).player, 'Alex');
  assert.equal(getServerInfo(m, 4).player, 'Marco'); // points 4-5
  assert.equal(getServerInfo(m, 5).player, 'Marco');
  assert.equal(getServerInfo(m, 6).player, 'Luca'); // points 6-7
  console.log('OK: tiebreak server serves point 1 alone then rotates every 2 points');
}

// --- Serve box side (deuce/right vs ad/left court) ------------------------
{
  const m = createMatch({ settings: {}, roster: roster() });
  assert.equal(getServeBoxSide(m), 'right'); // 0-0
  scorePoint(m, TEAM_A); // 15-0 (1-0)
  assert.equal(getServeBoxSide(m), 'left');
  scorePoint(m, TEAM_B); // 15-15 (1-1)
  assert.equal(getServeBoxSide(m), 'right');
  scorePoint(m, TEAM_A); scorePoint(m, TEAM_B); // 30-30 (2-2)
  assert.equal(getServeBoxSide(m), 'right');
  scorePoint(m, TEAM_A); scorePoint(m, TEAM_B); // 40-40 (3-3, deuce/golden point)
  assert.equal(getServeBoxSide(m), 'right');
  console.log('OK: serve box alternates right/left by point-count parity, deuce sits at right');

  const tb = createMatch({ settings: {}, roster: roster() });
  for (let i = 0; i < 6; i++) { playGame(tb, TEAM_A); playGame(tb, TEAM_B); } // 6-6 tiebreak
  assert.equal(getServeBoxSide(tb), 'right'); // point 1
  scorePoint(tb, TEAM_A);
  assert.equal(getServeBoxSide(tb), 'left'); // point 2
  scorePoint(tb, TEAM_B);
  assert.equal(getServeBoxSide(tb), 'right'); // point 3
  console.log('OK: same parity rule applies inside a tiebreak');
}

// --- Side / end swaps -------------------------------------------------------
{
  const m = createMatch({ settings: {}, roster: roster() });
  assert.equal(isCourtSwapped(m), false); // 0-0
  scorePoint(m, TEAM_A); scorePoint(m, TEAM_A); scorePoint(m, TEAM_A); scorePoint(m, TEAM_A); // 1-0
  assert.equal(isCourtSwapped(m), true);
  console.log('OK: courts swap on odd total game count within a set');

  const tb = createMatch({ settings: {}, roster: roster() });
  for (let i = 0; i < 6; i++) { playGame(tb, TEAM_A); playGame(tb, TEAM_B); }
  for (let i = 0; i < 5; i++) scorePoint(tb, TEAM_A);
  assert.equal(isTiebreakEndSwap(tb), false);
  scorePoint(tb, TEAM_B); // total = 6
  assert.equal(isTiebreakEndSwap(tb), true);
  console.log('OK: tiebreak swaps ends every 6 points');
}

// --- Manual end match -------------------------------------------------------
{
  const m = createMatch({ settings: {}, roster: roster() });
  for (let i = 0; i < 3; i++) { playGame(m, TEAM_A); playGame(m, TEAM_B); }
  playGame(m, TEAM_A); playGame(m, TEAM_A); playGame(m, TEAM_A); // set 1: A wins 6-3
  playGame(m, TEAM_B); playGame(m, TEAM_B); // 0-2 in set 2, retiring here
  endMatchManually(m);
  assert.equal(m.current.matchOver, true);
  assert.equal(m.current.winner, TEAM_A); // 1 set to 0, decides on sets alone
  assert.ok(m.matchInfo.timestampEnd !== null);
  scorePoint(m, TEAM_A); // no-op once match is over
  assert.equal(m.current.games.team_b, 2);
  console.log('OK: manual end-match declares a winner by sets, then ignores further points');
}

// --- Undo -----------------------------------------------------------------
{
  const m = createMatch({ settings: {}, roster: roster() });
  scorePoint(m, TEAM_A);
  scorePoint(m, TEAM_A);
  assert.deepEqual(getPointsDisplay(m), { team_a: '30', team_b: '0' });
  undo(m);
  assert.deepEqual(getPointsDisplay(m), { team_a: '15', team_b: '0' });
  undo(m);
  assert.deepEqual(getPointsDisplay(m), { team_a: '0', team_b: '0' });
  undo(m); // no-op, stack empty
  assert.deepEqual(getPointsDisplay(m), { team_a: '0', team_b: '0' });
  console.log('OK: undo pops the history stack point by point');
}

console.log('\nAll engine tests passed.');
