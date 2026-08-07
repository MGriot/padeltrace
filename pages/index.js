import { createWidget, deleteWidget, widget, prop, align } from '@zos/ui'
import { onGesture, offGesture, GESTURE_LEFT, GESTURE_RIGHT, GESTURE_DOWN, GESTURE_UP } from '@zos/interaction'
import { Vibrator, VIBRATOR_SCENE_SHORT_MIDDLE, VIBRATOR_SCENE_NOTIFICATION, VIBRATOR_SCENE_DURATION_LONG } from '@zos/sensor'
import { push, home } from '@zos/router'
import {
  createMatch,
  scorePoint,
  undo,
  endMatchManually,
  getPointsDisplay,
  getServerInfo,
  getServeBoxSide,
  isTiebreakEndSwap,
  TEAM_A,
  TEAM_B,
} from '../shared/engine'
import { loadSettings, saveSettings, loadActiveMatch, saveActiveMatch, appendToHistory, clearActiveMatch, DEFAULT_ROSTER } from '../shared/store'
import { getPalette, ACCENTS, tintBackground, contrastText } from '../shared/theme'
import { addCenteredHitZone } from '../shared/ui'

const W = 480
const H = 480
const MID = H / 2

// Scoring is via explicit +/- buttons now, not tap-anywhere-in-half (the
// original design let a stray tap on the score area register a point with
// no way to tell it apart from an intentional one). Buttons flank the big
// points number and stay close enough to center to clear the round-safe
// band -- see the dy/half-width reasoning in earlier layout comments; a
// 54px button centered at dy<=100 needs the screen to be at least
// 2*180=360px wide there, and it's ~436px at dy=100, comfortable margin.
const NAME_H = 30
const NAME_Y_TOP = 48
const NAME_Y_BOTTOM = H - 48 - NAME_H
const NAME_W = 280
const NAME_X = (W - NAME_W) / 2
const POINTS_Y_TOP = 88
const POINTS_Y_BOTTOM = H - 88 - 100
const BUTTON_Y_TOP = 118
const BUTTON_Y_BOTTOM = H - 118 - 54
const BUTTON_SIZE = 54
// The visible +/- graphic stays small (54px), but the actual tappable area
// is a much bigger invisible FILL_RECT centered on the same point -- a real
// device test found the small BUTTON widget's own hit area unreliable to
// hit precisely. Invisible zones don't need round-safe positioning like
// visible widgets do: touches can only originate from the round touch
// surface itself, so a hit-zone box extending past the visible circle
// simply never receives touches there -- harmless, not a clipping bug.
// Capped at 100 (not bigger) specifically so it stays clear of the serve
// dot's corner position (e.g. plusA's zone would otherwise span x325-465
// y75-215, which fully swallows the dot at (385,85) -- that overlap was
// making the dot invisible). Still ~2x the visible 54px button.
const HIT_ZONE_SIZE = 100

// Score chip straddling the vertical center -- kept just above MID rather
// than centered on it so it never collides with the court-line/net-post
// widgets drawn at MID itself. Two rows (one per team) x three columns
// (finished sets, left-to-right, plus one live column while the match is
// in progress) -- maxSets is fixed at 3 by DEFAULT_SETTINGS and isn't
// user-configurable (see shared/store.js), so 3 columns is always enough:
// at most 2 finished sets plus 1 live. Unused columns show "-" so the grid
// stays a fixed 3-wide block instead of jumping around as sets complete.
const CHIP_COLS = 3
const CHIP_W = 228
const CHIP_H = 44
const CHIP_X = (W - CHIP_W) / 2
const CHIP_Y = 182
const CHIP_COL_W = CHIP_W / CHIP_COLS
const CHIP_ROW_H = 19
const CHIP_ROW_A_Y = CHIP_Y + 3
const CHIP_ROW_B_Y = CHIP_Y + CHIP_H - CHIP_ROW_H - 3

const BANNER_Y = 229
const BANNER_TEXT_SIZE = 24
// Compact pill only for the short DEUCE/GOLDEN POINT badge -- other banner
// states (win text, first-match hint) are longer strings that wouldn't sit
// nicely in a fixed-width pill, so they stay plain text like before. The
// pill's position never moves; showing/hiding it toggles alpha only (0/255)
// -- the same technique shared/ui.js already relies on for its invisible
// hit-zones, unlike an earlier attempt at this that moved it to off-screen
// coordinates, which turned out not to reliably hide it.
const BANNER_PILL_W = 210
const BANNER_PILL_H = 36
const BANNER_PILL_X = (W - BANNER_PILL_W) / 2
const END_MATCH_Y = 267
const END_MATCH_H = 24

// Perimeter ring sits just inside the physical bezel. ARC widgets draw
// along the circle inscribed in their x/y/w/h box, so insetting a few px
// keeps the stroke itself (line_width straddles the inscribed circle) from
// touching the true edge.
const RING_INSET = 6
const RING_WIDTH = 10
// Angle convention assumed here: 0deg = 3 o'clock, increasing clockwise
// (standard for the Zepp OS ARC widget). 180->360 sweeps 9 -> 12 -> 3
// o'clock (the top half); 0->180 sweeps 3 -> 6 -> 9 o'clock (the bottom
// half). If this renders split left/right instead of top/bottom on a real
// device, swap these two angle pairs.
const RING_TOP_ANGLES = { start_angle: 180, end_angle: 360 }
const RING_BOTTOM_ANGLES = { start_angle: 0, end_angle: 180 }

// Fixed near-white regardless of theme -- represents the painted lines on a
// real padel court, not a themed UI element. Horizontal = the net, vertical
// = the center service line, crossing at MID to form a "+" like a real
// court diagram. The vertical line runs the full height at low z-order, so
// it's naturally hidden behind opaque widgets (buttons, chip) wherever they
// overlap it -- but the big point-number digits (pointsA/pointsB) are drawn
// with a transparent background around the glyphs, not an opaque box, so
// the line still shows through right behind the numbers. Faded via alpha
// (not just a dimmer color) so it reads as a faint court marking instead of
// competing with the digits for attention.
const COURT_LINE_COLOR = 0xf5f5f0
const COURT_LINE_H = 5
const COURT_LINE_W = 3
const COURT_LINE_V_ALPHA = 70
const NET_POST_W = 4
const NET_POST_H = 16
const NET_POST_INSET = 46

// Serve-box indicator, two parts:
// 1) The serving team's exact quadrant (top/bottom x left/right, split by
//    the court lines above) is tinted brighter than the other three --
//    generalizes the old "serving half is brighter" trick down to quarters,
//    so which quadrant to serve into is unmistakable even at a glance.
// 2) A dot badge sits in that quadrant's outer corner (clear of the name,
//    score digits and +/- buttons) as a second, more literal cue.
//
// This is built from FILL_RECT (rounded into a circle via radius), not the
// CIRCLE widget, and is deleted+recreated fresh every render() rather than
// moved via setProperty. Two rounds of "the dot doesn't show up" reports
// survived both a position fix and a hit-zone-overlap fix, which points at
// something more basic than layout -- FILL_RECT is the one widget type
// already *confirmed* visible in this exact file (quadrants, court lines,
// chip, buttons all use it and show up fine in device photos), and a fresh
// createWidget() every render sidesteps any doubt about whether moving an
// existing widget via setProperty actually works reliably on this device.
const QUAD_W = W / 2
const QUAD_H = H / 2
const SERVE_DOT_Y_TOP = 85
const SERVE_DOT_Y_BOTTOM = H - 85
const SERVE_DOT_X_LEFT = 100
const SERVE_DOT_X_RIGHT = W - 100
const SERVE_DOT_HALO_R = 13
const SERVE_DOT_CORE_R = 8

function formatSetSummary(match) {
  const c = match.current
  const parts = c.sets.map((s) => (s.tiebreak ? `${s.team_a}-${s.team_b}(${s.tiebreak.team_a}-${s.tiebreak.team_b})` : `${s.team_a}-${s.team_b}`))
  if (!c.matchOver) {
    if (c.isSuperTiebreak) parts.push(`STB ${c.tiebreakPoints.team_a}-${c.tiebreakPoints.team_b}`)
    else if (c.isTiebreak) parts.push(`${c.games.team_a}-${c.games.team_b} TB ${c.tiebreakPoints.team_a}-${c.tiebreakPoints.team_b}`)
    else parts.push(`${c.games.team_a}-${c.games.team_b}`)
  }
  return parts.join(', ')
}

// Per-column {a, b} game counts for the two-row score grid -- one column
// per finished set, plus a trailing live column while the match is still
// in progress. During a tiebreak/super-tiebreak the live column shows
// tiebreak points instead of games, matching what the big point numbers
// switch to at the same moment (getPointsDisplay does the same swap), so
// the two stay consistent rather than showing two different numbers for
// "the current score". Tiebreak sub-scores for *finished* sets aren't
// broken out here (that stays on the full scoreboard page) -- this grid is
// the compact glance view.
function getSetColumns(match) {
  const c = match.current
  const cols = c.sets.map((s) => ({ a: String(s.team_a), b: String(s.team_b) }))
  if (!c.matchOver) {
    if (c.isTiebreak || c.isSuperTiebreak) {
      cols.push({ a: String(c.tiebreakPoints.team_a), b: String(c.tiebreakPoints.team_b) })
    } else {
      cols.push({ a: String(c.games.team_a), b: String(c.games.team_b) })
    }
  }
  return cols
}

Page({
  state: {
    match: null,
    vibrator: null,
    gestureHandler: null,
  },

  onInit() {
    const saved = loadActiveMatch()
    if (saved && !saved.current.matchOver) {
      this.state.match = saved
      return
    }
    // Normal flow is pages/home -> pages/setup, which already creates and
    // saves an active match before pushing here. This only fires if the
    // page is somehow opened directly with nothing active -- a safety net,
    // not the primary path.
    this.state.match = createMatch({ settings: loadSettings(), roster: DEFAULT_ROSTER })
    saveActiveMatch(this.state.match)
    this.syncSettingsFromPhone()
  },

  // Best-effort: ask the side service for the latest phone-configured
  // settings. If there's no phone connection or the bridge API doesn't
  // resolve on this SDK version, this silently no-ops and the match keeps
  // using its own local defaults -- never blocks or breaks scoring.
  syncSettingsFromPhone() {
    try {
      this.request({ method: 'GET_SETTINGS' }, (err, data) => {
        if (err || !data || !this.state.match) return
        Object.assign(this.state.match.settings, data)
        saveSettings(this.state.match.settings)
        saveActiveMatch(this.state.match)
        this.render()
      })
    } catch (e) {
      // No side service / no phone connection - keep local defaults.
    }
  },

  build() {
    this.state.vibrator = new Vibrator()

    const minusACenter = { x: 58 + BUTTON_SIZE / 2, y: BUTTON_Y_TOP + BUTTON_SIZE / 2 }
    const plusACenter = { x: W - 58 - BUTTON_SIZE / 2, y: BUTTON_Y_TOP + BUTTON_SIZE / 2 }
    const minusBCenter = { x: 58 + BUTTON_SIZE / 2, y: BUTTON_Y_BOTTOM + BUTTON_SIZE / 2 }
    const plusBCenter = { x: W - 58 - BUTTON_SIZE / 2, y: BUTTON_Y_BOTTOM + BUTTON_SIZE / 2 }

    this.widgets = {
      // Four quadrants instead of two halves -- each is tinted
      // independently in render() so the exact serve quadrant (not just
      // the serving team's whole half) can be highlighted.
      qTL: createWidget(widget.FILL_RECT, { x: 0, y: 0, w: QUAD_W, h: QUAD_H, color: 0x000000 }),
      qTR: createWidget(widget.FILL_RECT, { x: QUAD_W, y: 0, w: QUAD_W, h: QUAD_H, color: 0x000000 }),
      qBL: createWidget(widget.FILL_RECT, { x: 0, y: QUAD_H, w: QUAD_W, h: QUAD_H, color: 0x000000 }),
      qBR: createWidget(widget.FILL_RECT, { x: QUAD_W, y: QUAD_H, w: QUAD_W, h: QUAD_H, color: 0x000000 }),

      // Perimeter color contour -- a team-colored ring hugging the bezel so
      // each half reads as "belonging" to its team even at a glance, on
      // top of the (dimmer) full-half tint used for the serving highlight.
      ringTop: createWidget(widget.ARC, {
        x: RING_INSET, y: RING_INSET, w: W - RING_INSET * 2, h: H - RING_INSET * 2,
        ...RING_TOP_ANGLES, line_width: RING_WIDTH, color: 0x2196f3,
      }),
      ringBottom: createWidget(widget.ARC, {
        x: RING_INSET, y: RING_INSET, w: W - RING_INSET * 2, h: H - RING_INSET * 2,
        ...RING_BOTTOM_ANGLES, line_width: RING_WIDTH, color: 0xef5350,
      }),

      // Court lines: a real padel court has painted white lines (net +
      // center service line), so these stay white regardless of theme
      // rather than using the themed divider grey. The vertical line spans
      // the full height at this z-order (under the score digits/buttons/
      // chip created below), so it only shows through the gaps between
      // them instead of cutting across the big point numbers. Two short
      // "posts" either side of the net line hint at real net posts.
      courtLine: createWidget(widget.FILL_RECT, { x: 0, y: MID - COURT_LINE_H / 2, w: W, h: COURT_LINE_H, color: COURT_LINE_COLOR }),
      courtLineV: createWidget(widget.FILL_RECT, { x: MID - COURT_LINE_W / 2, y: 0, w: COURT_LINE_W, h: H, color: COURT_LINE_COLOR, alpha: COURT_LINE_V_ALPHA }),
      netPostL: createWidget(widget.FILL_RECT, { x: NET_POST_INSET, y: MID - NET_POST_H / 2, w: NET_POST_W, h: NET_POST_H, color: COURT_LINE_COLOR }),
      netPostR: createWidget(widget.FILL_RECT, { x: W - NET_POST_INSET - NET_POST_W, y: MID - NET_POST_H / 2, w: NET_POST_W, h: NET_POST_H, color: COURT_LINE_COLOR }),

      nameA: createWidget(widget.TEXT, {
        x: NAME_X, y: NAME_Y_TOP, w: NAME_W, h: NAME_H, color: 0xffffff, text_size: 21,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      }),
      pointsA: createWidget(widget.TEXT, {
        x: 0, y: POINTS_Y_TOP, w: W, h: 100, color: 0xffffff, text_size: 78,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '0',
      }),
      minusA: createWidget(widget.BUTTON, {
        x: 58, y: BUTTON_Y_TOP, w: 54, h: 54, radius: 27,
        normal_color: 0x2a2a2a, press_color: 0x3a3a3a, text: '-',
        click_func: () => this.handleMinus(),
      }),
      plusA: createWidget(widget.BUTTON, {
        x: W - 58 - 54, y: BUTTON_Y_TOP, w: 54, h: 54, radius: 27,
        normal_color: 0x2a2a2a, press_color: 0x3a3a3a, text: '+',
        click_func: () => this.handlePlus(TEAM_A),
      }),

      pointsB: createWidget(widget.TEXT, {
        x: 0, y: POINTS_Y_BOTTOM, w: W, h: 100, color: 0xffffff, text_size: 78,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '0',
      }),
      minusB: createWidget(widget.BUTTON, {
        x: 58, y: BUTTON_Y_BOTTOM, w: 54, h: 54, radius: 27,
        normal_color: 0x2a2a2a, press_color: 0x3a3a3a, text: '-',
        click_func: () => this.handleMinus(),
      }),
      plusB: createWidget(widget.BUTTON, {
        x: W - 58 - 54, y: BUTTON_Y_BOTTOM, w: 54, h: 54, radius: 27,
        normal_color: 0x2a2a2a, press_color: 0x3a3a3a, text: '+',
        click_func: () => this.handlePlus(TEAM_B),
      }),
      nameB: createWidget(widget.TEXT, {
        x: NAME_X, y: NAME_Y_BOTTOM, w: NAME_W, h: NAME_H, color: 0xffffff, text_size: 21,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      }),

      // Serve-box indicator dot: NOT created here -- render() creates it
      // fresh (and deletes the previous one) every call. See the big
      // comment above SERVE_DOT_Y_TOP for why.

      // Center score chip -- a two-row (team A / team B) x three-column
      // (set, set, live) grid on a rounded pill, mirroring the reference
      // scoreboard's "6 1 -" / "4 2 -" layout instead of one joined string.
      chipBg: createWidget(widget.FILL_RECT, { x: CHIP_X, y: CHIP_Y, w: CHIP_W, h: CHIP_H, radius: 12, color: 0x262626 }),

      bannerBg: createWidget(widget.FILL_RECT, {
        x: BANNER_PILL_X, y: BANNER_Y - 1, w: BANNER_PILL_W, h: BANNER_PILL_H, radius: BANNER_PILL_H / 2, color: 0x262626, alpha: 0,
      }),
      banner: createWidget(widget.TEXT, {
        x: 60, y: BANNER_Y, w: W - 120, h: 32, color: 0xffc107, text_size: 20,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      }),
      endMatch: createWidget(widget.BUTTON, {
        x: 170, y: END_MATCH_Y, w: 140, h: END_MATCH_H, radius: END_MATCH_H / 2,
        normal_color: 0x3a1f1f, press_color: 0x4a2828, text: 'End Match',
        click_func: () => this.handleEndMatch(),
      }),
    }

    // Serve-dot tracking slots -- render() deletes+recreates these every
    // call, so they start out null rather than being created here.
    this.widgets.serveHalo = null
    this.widgets.serveCore = null

    // Score-grid column text, created in a loop rather than listed
    // individually in the object literal above since it's the same widget
    // shape repeated CHIP_COLS times per row.
    this.widgets.chipColsA = []
    this.widgets.chipColsB = []
    for (let i = 0; i < CHIP_COLS; i++) {
      const x = CHIP_X + i * CHIP_COL_W
      this.widgets.chipColsA.push(createWidget(widget.TEXT, {
        x, y: CHIP_ROW_A_Y, w: CHIP_COL_W, h: CHIP_ROW_H, color: 0xffffff, text_size: 15,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      }))
      this.widgets.chipColsB.push(createWidget(widget.TEXT, {
        x, y: CHIP_ROW_B_Y, w: CHIP_COL_W, h: CHIP_ROW_H, color: 0xffffff, text_size: 15,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      }))
    }

    // Big invisible tap-catchers layered on top of everything above --
    // created last so they're topmost and reliably win the hit test
    // regardless of what's drawn underneath (alpha:0 keeps them invisible
    // either way). Whichever widget actually catches a given touch, the
    // same handler fires, so this is purely about making the tappable area
    // much bigger than the small +/- graphics without changing how they look.
    addCenteredHitZone(minusACenter.x, minusACenter.y, HIT_ZONE_SIZE, () => this.handleMinus())
    addCenteredHitZone(plusACenter.x, plusACenter.y, HIT_ZONE_SIZE, () => this.handlePlus(TEAM_A))
    addCenteredHitZone(minusBCenter.x, minusBCenter.y, HIT_ZONE_SIZE, () => this.handleMinus())
    addCenteredHitZone(plusBCenter.x, plusBCenter.y, HIT_ZONE_SIZE, () => this.handlePlus(TEAM_B))

    this.state.gestureHandler = (info) => {
      if (info === GESTURE_LEFT) {
        this.handleMinus()
        return true
      }
      if (info === GESTURE_RIGHT) {
        push({ url: 'pages/history' })
        return true
      }
      if (info === GESTURE_DOWN) {
        // home(), not push() -- push would stack a *new* home instance on
        // top every time instead of returning to the existing one. Repeated
        // round trips (match -> home -> new match -> home -> ...) would
        // accumulate duplicate home pages, each rendering its own set of
        // cards at the same coordinates -- exactly the "overlapping boxes"
        // this caused on a real device. home() clears back to the root page.
        home()
        return true
      }
      if (info === GESTURE_UP) {
        push({ url: 'pages/scoreboard' })
        return true
      }
      return false
    }
    onGesture({ callback: this.state.gestureHandler })

    this.render()
  },

  handlePlus(team) {
    const match = this.state.match
    if (match.current.matchOver) return
    const prevGameLogLen = match.current.gameLog.length
    scorePoint(match, team)
    this.afterScore(prevGameLogLen)
  },

  handleMinus() {
    const match = this.state.match
    if (match.current.matchOver) return
    undo(match)
    saveActiveMatch(match)
    this.state.vibrator.setMode({ mode: VIBRATOR_SCENE_SHORT_MIDDLE })
    this.state.vibrator.start()
    this.render()
  },

  handleEndMatch() {
    const match = this.state.match
    if (match.current.matchOver) return
    endMatchManually(match)
    this.state.vibrator.setMode({ mode: VIBRATOR_SCENE_DURATION_LONG })
    this.state.vibrator.start()
    appendToHistory(match)
    clearActiveMatch()
    this.render()
    if (!this.state.winShown) {
      this.state.winShown = true
      this.showWinOverlay()
    }
  },

  afterScore(prevGameLogLen) {
    const match = this.state.match
    const gameJustWon = match.current.gameLog.length > prevGameLogLen
    const vib = this.state.vibrator

    if (match.current.matchOver || gameJustWon) {
      vib.setMode({ mode: VIBRATOR_SCENE_DURATION_LONG })
    } else if ((match.current.isTiebreak || match.current.isSuperTiebreak) && isTiebreakEndSwap(match)) {
      vib.setMode({ mode: VIBRATOR_SCENE_NOTIFICATION })
    } else {
      vib.setMode({ mode: VIBRATOR_SCENE_SHORT_MIDDLE })
    }
    vib.start()

    if (match.current.matchOver) {
      appendToHistory(match)
      clearActiveMatch()
    } else {
      saveActiveMatch(match)
    }
    this.render()
    if (match.current.matchOver && !this.state.winShown) {
      this.state.winShown = true
      this.showWinOverlay()
    }
  },

  // Full-screen celebration, replacing the scoring UI once the match is
  // decided -- a small banner-text change was reported as not impactful
  // enough for "you won". Created once (guarded by winShown) rather than
  // in build(), so there's no permanently-present overlay widget sitting
  // around for the whole match (the fadeIn regression showed what happens
  // when a full-screen widget lingers unnecessarily). Swipe gestures are
  // page-level, not tied to any widget, so navigating away still works.
  showWinOverlay() {
    const match = this.state.match
    const c = match.current
    const pal = getPalette(match.settings)
    const winnerIsA = c.winner === TEAM_A
    const winnerColor = ACCENTS[winnerIsA ? match.roster.team_a.color : match.roster.team_b.color] || pal.accent
    const winnerName = (winnerIsA ? match.roster.team_a.players : match.roster.team_b.players).join('/')
    const textColor = contrastText(winnerColor)
    const mins = Math.floor(match.matchInfo.durationSeconds / 60)
    const secs = match.matchInfo.durationSeconds % 60

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: winnerColor })
    createWidget(widget.TEXT, {
      x: 40, y: 140, w: W - 80, h: 40, color: textColor, text_size: 26,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: winnerName,
    })
    createWidget(widget.TEXT, {
      x: 20, y: 186, w: W - 40, h: 64, color: textColor, text_size: 46,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'WINS!',
    })
    createWidget(widget.TEXT, {
      x: 40, y: 266, w: W - 80, h: 28, color: textColor, text_size: 18,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: formatSetSummary(match),
    })
    createWidget(widget.TEXT, {
      x: 40, y: 300, w: W - 80, h: 22, color: textColor, text_size: 14,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: `Duration ${mins}:${String(secs).padStart(2, '0')}`,
    })
    createWidget(widget.TEXT, {
      x: 40, y: 344, w: W - 80, h: 22, color: textColor, text_size: 13,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'Swipe up: scoreboard   down: home',
    })
  },

  render() {
    const match = this.state.match
    const w = this.widgets
    const c = match.current
    const pal = getPalette(match.settings)
    const pts = getPointsDisplay(match)

    const colorA = ACCENTS[match.roster.team_a.color] || pal.accent
    const colorB = ACCENTS[match.roster.team_b.color] || pal.accent
    const serving = c.matchOver ? null : getServerInfo(
      match,
      c.isTiebreak || c.isSuperTiebreak ? c.tiebreakPoints.team_a + c.tiebreakPoints.team_b + 1 : null
    ).team

    // Which quadrant (team x box side) is the active serve target -- drives
    // both the quadrant brighten-highlight below and the dot badge further
    // down. boxSide is null once the match is over, so both isLeft/isRight
    // end up false and no quadrant gets highlighted.
    const boxSide = c.matchOver ? null : getServeBoxSide(match)
    const servingA = serving === TEAM_A
    const servingB = serving === TEAM_B
    const isLeftBox = boxSide === 'left'
    const isRightBox = boxSide === 'right'

    // Only the serving team's exact quadrant is brightened -- name color
    // alone was reported as too subtle to read as a real highlight, and a
    // whole-half highlight didn't communicate which service box to use.
    w.qTL.setProperty(prop.MORE, { color: tintBackground(colorA, match.settings.theme, servingA && isLeftBox) })
    w.qTR.setProperty(prop.MORE, { color: tintBackground(colorA, match.settings.theme, servingA && isRightBox) })
    w.qBL.setProperty(prop.MORE, { color: tintBackground(colorB, match.settings.theme, servingB && isLeftBox) })
    w.qBR.setProperty(prop.MORE, { color: tintBackground(colorB, match.settings.theme, servingB && isRightBox) })
    w.ringTop.setProperty(prop.MORE, { color: colorA })
    w.ringBottom.setProperty(prop.MORE, { color: colorB })
    w.pointsA.setProperty(prop.MORE, { color: pal.text, text: pts.team_a })
    w.pointsB.setProperty(prop.MORE, { color: pal.text, text: pts.team_b })
    w.chipBg.setProperty(prop.MORE, { color: pal.divider })
    const setCols = getSetColumns(match)
    for (let i = 0; i < CHIP_COLS; i++) {
      const col = setCols[i]
      w.chipColsA[i].setProperty(prop.MORE, { color: pal.text, text: col ? col.a : '-' })
      w.chipColsB[i].setProperty(prop.MORE, { color: pal.text, text: col ? col.b : '-' })
    }

    w.nameA.setProperty(prop.MORE, {
      text: match.roster.team_a.players.join('/'),
      color: serving === TEAM_A ? pal.accent : pal.text,
    })
    w.nameB.setProperty(prop.MORE, {
      text: match.roster.team_b.players.join('/'),
      color: serving === TEAM_B ? pal.accent : pal.text,
    })

    // Serve-box indicator dot: sits in the outer corner of the highlighted
    // quadrant (clear of the name, score digits and +/- buttons), matching
    // which box (deuce/ad court) the serving team is serving from --
    // replaces the old "(Left)/(Right)" text suffix, which turned out too
    // easy to miss sharing a row with the team name. Deleted and recreated
    // every render (see the comment above SERVE_DOT_Y_TOP) instead of
    // moved, so it's always freshly on top and never relies on a dynamic
    // position update actually taking effect.
    if (w.serveHalo) { deleteWidget(w.serveHalo); w.serveHalo = null }
    if (w.serveCore) { deleteWidget(w.serveCore); w.serveCore = null }
    if (serving && boxSide) {
      const dotY = servingA ? SERVE_DOT_Y_TOP : SERVE_DOT_Y_BOTTOM
      const dotX = isRightBox ? SERVE_DOT_X_RIGHT : SERVE_DOT_X_LEFT
      const dotColor = servingA ? colorA : colorB
      w.serveHalo = createWidget(widget.FILL_RECT, {
        x: dotX - SERVE_DOT_HALO_R, y: dotY - SERVE_DOT_HALO_R,
        w: SERVE_DOT_HALO_R * 2, h: SERVE_DOT_HALO_R * 2, radius: SERVE_DOT_HALO_R, color: 0xffffff,
      })
      w.serveCore = createWidget(widget.FILL_RECT, {
        x: dotX - SERVE_DOT_CORE_R, y: dotY - SERVE_DOT_CORE_R,
        w: SERVE_DOT_CORE_R * 2, h: SERVE_DOT_CORE_R * 2, radius: SERVE_DOT_CORE_R, color: dotColor,
      })
    }

    const isFreshMatch = c.gameLog.length === 0 && c.pointCounts.team_a === 0 && c.pointCounts.team_b === 0
    const atDeuceThreshold = !c.isTiebreak && !c.isSuperTiebreak &&
      c.pointCounts.team_a >= 3 && c.pointCounts.team_b >= 3 && c.pointCounts.team_a === c.pointCounts.team_b

    if (c.matchOver) {
      const winnerName = c.winner === TEAM_A ? match.roster.team_a.name : match.roster.team_b.name
      w.banner.setProperty(prop.MORE, { color: pal.accent, text_size: 20, text: `${winnerName} wins!` })
      w.endMatch.setProperty(prop.MORE, { text: 'Match Over' })
      w.bannerBg.setProperty(prop.MORE, { alpha: 0 })
    } else if (atDeuceThreshold) {
      // The one banner state that gets its own pill -- bigger text than the
      // other (longer, plain-text) banner states, since it's short enough
      // ("DEUCE" / "GOLDEN POINT") to afford it, and it's the moment a
      // player is most likely to glance at the watch mid-rally.
      w.banner.setProperty(prop.MORE, { color: pal.accent, text_size: BANNER_TEXT_SIZE, text: match.settings.goldenPoint ? 'GOLDEN POINT' : 'DEUCE' })
      w.bannerBg.setProperty(prop.MORE, { color: pal.divider, alpha: 255 })
    } else if (isFreshMatch) {
      // One-time affordance hint -- disappears as soon as the first point is
      // scored, reusing the banner slot that's otherwise idle mid-match.
      w.banner.setProperty(prop.MORE, { color: pal.dim, text_size: 20, text: 'Use + to score, - to undo' })
      w.bannerBg.setProperty(prop.MORE, { alpha: 0 })
    } else {
      w.banner.setProperty(prop.MORE, { text: '' })
      w.bannerBg.setProperty(prop.MORE, { alpha: 0 })
    }
  },

  onDestroy() {
    offGesture()
  },
})
