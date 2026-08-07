import { createWidget, widget, prop, align } from '@zos/ui'
import { onGesture, offGesture, GESTURE_LEFT, GESTURE_UP, GESTURE_DOWN } from '@zos/interaction'
import { back } from '@zos/router'
import { TEAM_A } from '../shared/engine'
import { loadHistory, loadSettings } from '../shared/store'
import { getPalette, ACCENTS } from '../shared/theme'
import { addRectHitZone } from '../shared/ui'

const W = 480
// Only 3 rows and a narrower, centered box per row -- a round ~480 display
// only gives the full screen width right at the vertical center, so rows
// near the top/bottom edge need to stay narrow or they get clipped by the
// bezel (confirmed on a real Active Max with the old 4-row, left-aligned,
// full-width layout).
const ROWS_PER_PAGE = 3
const ROW_H = 100
const ROW_START_Y = 80
const ROW_X = 60
const ROW_W = 360
// Row card background stays exactly ROW_X/ROW_W -- same round-safe budget
// already validated for the text above, just taller to wrap both lines
// instead of wider (widening it was the exact mistake the comment above
// warns about). Kept to a tight 2px top pad specifically: row 0 sits close
// enough to the top bezel that the already-validated ROW_W is only a couple
// px under the round-safe width there, so extending upward much further
// risks the card's top corners clipping (the rounded corners themselves
// help -- radius cuts away exactly that corner -- but there's no reason to
// push the margin harder than necessary).
const CARD_PAD_Y = 2
const CARD_H = 58
const CARD_RADIUS = 16
// Winner accent dot, echoing the team-colored perimeter ring from the main
// scoring screen -- a quick "which team" cue without reading the name.
const DOT_X = ROW_X + 16
const DOT_R = 7
// Explicit back button -- swiping left already worked, but nothing on
// screen showed it, so it wasn't discoverable. Sized/positioned to clear
// both the page indicator above it and the round bezel below: at y=458
// (this button's bottom edge) the display is only ~200px wide, so this
// stays well under that at w=150.
const BACK_Y = 424
const BACK_H = 34
const BACK_W = 150
const BACK_X = (W - BACK_W) / 2

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatSets(match) {
  return match.current.sets
    .map((s) => (s.tiebreak ? `${s.team_a}-${s.team_b}(${s.tiebreak.team_a}-${s.tiebreak.team_b})` : `${s.team_a}-${s.team_b}`))
    .join(', ')
}

Page({
  state: {
    history: [],
    page: 0,
    rowWidgets: [],
  },

  onInit() {
    this.state.history = loadHistory()
    this.state.settings = loadSettings()
  },

  build() {
    const pal = getPalette(this.state.settings)

    this.bg = createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: W, color: pal.bg })

    this.title = createWidget(widget.TEXT, {
      x: 140, y: 34, w: 200, h: 30, color: pal.accent, text_size: 22,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'History',
    })

    this.state.rowWidgets = []
    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const y = ROW_START_Y + i * ROW_H
      const card = createWidget(widget.FILL_RECT, {
        x: ROW_X, y: y - CARD_PAD_Y, w: ROW_W, h: CARD_H, radius: CARD_RADIUS, color: pal.divider,
      })
      // FILL_RECT, not CIRCLE -- render() recolors this per row via
      // setProperty, and CIRCLE's color didn't reliably update that way
      // (same issue found and fixed for pages/index.js's serve dot and
      // pages/setup.js's color swatches). FILL_RECT's color updates do.
      const dot = createWidget(widget.FILL_RECT, { x: DOT_X - DOT_R, y: y + 15 - DOT_R, w: DOT_R * 2, h: DOT_R * 2, radius: DOT_R, color: pal.dim })
      const line1 = createWidget(widget.TEXT, {
        x: ROW_X, y, w: ROW_W, h: 30, color: pal.text, text_size: 20,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      })
      const line2 = createWidget(widget.TEXT, {
        x: ROW_X, y: y + 28, w: ROW_W, h: 24, color: pal.dim, text_size: 16,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
      })
      this.state.rowWidgets.push({ card, dot, line1, line2 })
    }

    this.pageIndicator = createWidget(widget.TEXT, {
      x: 90, y: ROW_START_Y + ROWS_PER_PAGE * ROW_H + 10, w: 300, h: 24, color: pal.dim, text_size: 16,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: '',
    })

    createWidget(widget.BUTTON, {
      x: BACK_X, y: BACK_Y, w: BACK_W, h: BACK_H, radius: BACK_H / 2,
      normal_color: 0x222222, press_color: 0x333333, text: '< Back',
      click_func: () => back(),
    })
    addRectHitZone(BACK_X - 10, BACK_Y - 10, BACK_W + 20, BACK_H + 20, () => back())

    this.state.gestureHandler = (info) => {
      const totalPages = Math.max(1, Math.ceil(this.state.history.length / ROWS_PER_PAGE))
      if (info === GESTURE_LEFT) {
        back()
        return true
      }
      if (info === GESTURE_DOWN && this.state.page < totalPages - 1) {
        this.state.page += 1
        this.render()
        return true
      }
      if (info === GESTURE_UP && this.state.page > 0) {
        this.state.page -= 1
        this.render()
        return true
      }
      return false
    }
    onGesture({ callback: this.state.gestureHandler })

    this.render()
  },

  render() {
    const { history, page, rowWidgets } = this.state
    const pal = getPalette(this.state.settings)
    const start = page * ROWS_PER_PAGE
    const totalPages = Math.max(1, Math.ceil(history.length / ROWS_PER_PAGE))

    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const match = history[start + i]
      if (!match) {
        rowWidgets[i].line1.setProperty(prop.MORE, { text: '' })
        rowWidgets[i].line2.setProperty(prop.MORE, { text: '' })
        rowWidgets[i].dot.setProperty(prop.MORE, { color: pal.bg })
        continue
      }
      const winnerIsA = match.current.winner === TEAM_A
      const winnerName = winnerIsA ? match.roster.team_a.name : match.roster.team_b.name
      const winnerColor = ACCENTS[(winnerIsA ? match.roster.team_a : match.roster.team_b).color] || pal.accent
      rowWidgets[i].dot.setProperty(prop.MORE, { color: winnerColor })
      rowWidgets[i].line1.setProperty(prop.MORE, { text: `${winnerName} • ${formatDuration(match.matchInfo.durationSeconds)}` })
      rowWidgets[i].line2.setProperty(prop.MORE, { text: formatSets(match) || 'No sets recorded' })
    }

    if (history.length === 0) {
      rowWidgets[0].line1.setProperty(prop.MORE, { text: 'No matches yet' })
    }

    this.pageIndicator.setProperty(prop.MORE, { text: history.length ? `${page + 1}/${totalPages}` : '' })
  },

  onDestroy() {
    offGesture()
  },
})
