import { createWidget, widget, prop, align } from '@zos/ui'
import { onGesture, offGesture, GESTURE_LEFT, GESTURE_UP, GESTURE_DOWN } from '@zos/interaction'
import { back } from '@zos/router'
import { TEAM_A } from '../shared/engine'
import { loadActiveMatch, loadSettings } from '../shared/store'
import { getPalette, ACCENTS } from '../shared/theme'
import { addRectHitZone } from '../shared/ui'

const W = 480
// Same round-safe row layout as pages/history.js.
const ROWS_PER_PAGE = 3
const ROW_H = 100
const ROW_START_Y = 80
const ROW_X = 60
const ROW_W = 360
// Row card + winner-color dot, same treatment (and same round-safe
// reasoning) as pages/history.js -- a tight 2px top pad keeps row 0's card
// within the width budget already validated for the text alone.
const CARD_PAD_Y = 2
const CARD_H = 58
const CARD_RADIUS = 16
const DOT_X = ROW_X + 16
const DOT_R = 7
// Same explicit back button as pages/history.js -- see its comment for the
// round-safe sizing reasoning.
const BACK_Y = 424
const BACK_H = 34
const BACK_W = 150
const BACK_X = (W - BACK_W) / 2

Page({
  state: {
    games: [],
    page: 0,
    rowWidgets: [],
  },

  onInit() {
    const match = loadActiveMatch()
    this.state.match = match
    this.state.games = match ? [...match.current.gameLog].reverse() : []
    this.state.pal = getPalette(loadSettings())
  },

  build() {
    const pal = this.state.pal

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: W, color: pal.bg })

    createWidget(widget.TEXT, {
      x: 140, y: 34, w: 200, h: 30, color: pal.accent, text_size: 22,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'Game Log',
    })

    this.state.rowWidgets = []
    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const y = ROW_START_Y + i * ROW_H
      const card = createWidget(widget.FILL_RECT, {
        x: ROW_X, y: y - CARD_PAD_Y, w: ROW_W, h: CARD_H, radius: CARD_RADIUS, color: pal.divider,
      })
      // FILL_RECT, not CIRCLE -- see pages/history.js's identical comment.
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
      const totalPages = Math.max(1, Math.ceil(this.state.games.length / ROWS_PER_PAGE))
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
    const { games, page, rowWidgets, match, pal } = this.state
    const start = page * ROWS_PER_PAGE
    const totalPages = Math.max(1, Math.ceil(games.length / ROWS_PER_PAGE))

    for (let i = 0; i < ROWS_PER_PAGE; i++) {
      const g = games[start + i]
      if (!g || !match) {
        rowWidgets[i].line1.setProperty(prop.MORE, { text: '' })
        rowWidgets[i].line2.setProperty(prop.MORE, { text: '' })
        rowWidgets[i].dot.setProperty(prop.MORE, { color: pal.bg })
        continue
      }
      const winnerIsA = g.winner === TEAM_A
      const winnerName = (winnerIsA ? match.roster.team_a : match.roster.team_b).players.join('/')
      const winnerColor = ACCENTS[(winnerIsA ? match.roster.team_a : match.roster.team_b).color] || pal.accent
      const gameNumber = games.length - (start + i)
      rowWidgets[i].dot.setProperty(prop.MORE, { color: winnerColor })
      rowWidgets[i].line1.setProperty(prop.MORE, { text: `Game ${gameNumber}: ${winnerName}` })
      rowWidgets[i].line2.setProperty(prop.MORE, { text: `Set ${g.set} · ${g.score}${g.tiebreak ? ' (TB)' : ''}` })
    }

    if (games.length === 0) {
      rowWidgets[0].line1.setProperty(prop.MORE, { text: 'No games played yet' })
    }

    this.pageIndicator.setProperty(prop.MORE, { text: games.length ? `${page + 1}/${totalPages}` : '' })
  },

  onDestroy() {
    offGesture()
  },
})
