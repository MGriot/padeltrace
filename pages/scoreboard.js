import { createWidget, widget, prop, align } from '@zos/ui'
import { onGesture, offGesture, GESTURE_LEFT, GESTURE_UP } from '@zos/interaction'
import { back, push } from '@zos/router'
import { loadActiveMatch, loadSettings } from '../shared/store'
import { getPalette, ACCENTS } from '../shared/theme'

const W = 480
const H = 480
const MID = H / 2
const TITLE_Y = 44
const HEADER_Y = 84
const SET_ROW_Y = [126, 160, 194]

// Same perimeter-ring language as the main scoring screen (pages/index.js)
// -- a team-colored ring hugging the bezel, split top/bottom at the
// horizontal court line, so this summary view still visually reads as
// "team A's half / team B's half" even though it's just text rows here.
const RING_INSET = 6
const RING_WIDTH = 10
const RING_TOP_ANGLES = { start_angle: 180, end_angle: 360 }
const RING_BOTTOM_ANGLES = { start_angle: 0, end_angle: 180 }

// Same fixed near-white court-line color as pages/index.js -- represents
// the painted line on a real court, not a themed UI element.
const COURT_LINE_COLOR = 0xf5f5f0
const COURT_LINE_Y = 116
const COURT_LINE_H = 3

// Live-score pill, matching the score-chip motif from the main screen.
// Y is chosen so the pill's vertical center lands where the plain text's
// center used to sit (not simply MID) -- centering on MID would push the
// now-taller pill up into the third set row, which does appear whenever a
// match goes the full 3 sets.
const LIVE_PILL_X = 90
const LIVE_PILL_Y = 236
const LIVE_PILL_W = 300
const LIVE_PILL_H = 48

Page({
  onInit() {
    this.match = loadActiveMatch()
    this.pal = getPalette(loadSettings())
  },

  build() {
    const pal = this.pal
    const match = this.match

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: pal.bg })

    if (!match) {
      createWidget(widget.TEXT, {
        x: 90, y: MID - 20, w: 300, h: 40, color: pal.dim, text_size: 20,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'No match in progress',
      })
    } else {
      const c = match.current
      const colorA = ACCENTS[match.roster.team_a.color] || pal.accent
      const colorB = ACCENTS[match.roster.team_b.color] || pal.accent

      createWidget(widget.ARC, {
        x: RING_INSET, y: RING_INSET, w: W - RING_INSET * 2, h: H - RING_INSET * 2,
        ...RING_TOP_ANGLES, line_width: RING_WIDTH, color: colorA,
      })
      createWidget(widget.ARC, {
        x: RING_INSET, y: RING_INSET, w: W - RING_INSET * 2, h: H - RING_INSET * 2,
        ...RING_BOTTOM_ANGLES, line_width: RING_WIDTH, color: colorB,
      })

      createWidget(widget.TEXT, {
        x: 90, y: TITLE_Y, w: 300, h: 30, color: pal.accent, text_size: 20,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'Scoreboard',
      })
      createWidget(widget.TEXT, {
        x: 60, y: HEADER_Y, w: 360, h: 28, color: pal.text, text_size: 19,
        align_h: align.CENTER_H, align_v: align.CENTER_V,
        text: `${match.roster.team_a.players.join('/')} vs ${match.roster.team_b.players.join('/')}`,
      })
      createWidget(widget.FILL_RECT, { x: 0, y: COURT_LINE_Y, w: W, h: COURT_LINE_H, color: COURT_LINE_COLOR })

      c.sets.forEach((set, i) => {
        if (i >= SET_ROW_Y.length) return
        const label = set.tiebreak
          ? `Set ${i + 1}: ${set.team_a}-${set.team_b} (${set.tiebreak.team_a}-${set.tiebreak.team_b})`
          : `Set ${i + 1}: ${set.team_a}-${set.team_b}`
        createWidget(widget.TEXT, {
          x: 60, y: SET_ROW_Y[i], w: 360, h: 30, color: pal.text, text_size: 19,
          align_h: align.CENTER_H, align_v: align.CENTER_V, text: label,
        })
      })

      let liveText
      if (c.matchOver) {
        const winnerName = c.winner === 'team_a' ? match.roster.team_a.name : match.roster.team_b.name
        liveText = `${winnerName} won`
      } else if (c.isSuperTiebreak) {
        liveText = `Super Tiebreak: ${c.tiebreakPoints.team_a}-${c.tiebreakPoints.team_b}`
      } else if (c.isTiebreak) {
        liveText = `Tiebreak: ${c.tiebreakPoints.team_a}-${c.tiebreakPoints.team_b}`
      } else {
        liveText = `Set ${c.currentSet} (live): ${c.games.team_a}-${c.games.team_b}`
      }
      createWidget(widget.FILL_RECT, {
        x: LIVE_PILL_X, y: LIVE_PILL_Y, w: LIVE_PILL_W, h: LIVE_PILL_H, radius: LIVE_PILL_H / 2, color: pal.divider,
      })
      createWidget(widget.TEXT, {
        x: LIVE_PILL_X, y: LIVE_PILL_Y, w: LIVE_PILL_W, h: LIVE_PILL_H, color: pal.accent, text_size: 24,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: liveText,
      })
      createWidget(widget.TEXT, {
        x: 90, y: LIVE_PILL_Y + LIVE_PILL_H + 4, w: 300, h: 24, color: pal.dim, text_size: 14,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'swipe up for game log',
      })
    }

    this.gestureHandler = (info) => {
      if (info === GESTURE_LEFT) {
        back()
        return true
      }
      if (info === GESTURE_UP) {
        push({ url: 'pages/games' })
        return true
      }
      return false
    }
    onGesture({ callback: this.gestureHandler })
  },

  onDestroy() {
    offGesture()
  },
})
