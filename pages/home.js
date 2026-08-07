import { createWidget, widget, prop, align, event } from '@zos/ui'
import { push } from '@zos/router'
import { loadActiveMatch, loadSettings } from '../shared/store'
import { getPalette, contrastText } from '../shared/theme'
import { addRectHitZone } from '../shared/ui'

const W = 480
const H = 480

// A dynamic, evenly-sized menu list instead of two fixed "half" cards plus
// a separate small settings link -- that older layout couldn't offer both
// Resume and New Match at once (one replaced the other), and Settings was
// visibly smaller than everything else. Every row here shares the exact
// same width/height regardless of how many rows there are, which is what
// actually guarantees Settings looks the same size as the rest.
const MENU_TOP = 70
const MENU_BOTTOM = 428
const GAP = 14
const CARD_W = 290
const CARD_X = (W - CARD_W) / 2
// Same court-line accent as pages/scoreboard.js -- ties the menu back to
// the same "real court" motif instead of being purely a plain list.
const COURT_LINE_COLOR = 0xf5f5f0
const COURT_LINE_Y = 64
const COURT_LINE_H = 3

Page({
  build() {
    const settings = loadSettings()
    const pal = getPalette(settings)
    const activeMatch = loadActiveMatch()
    const hasActive = !!(activeMatch && !activeMatch.current.matchOver)
    const neutralCard = settings.theme === 'light' ? 0xe4e4de : 0x1c1c1c
    // Full bright accent, not a dimmed tint -- every other page's primary
    // action (Start Match, an active settings segment) is a solid accent
    // pill, so a dark-tinted "Resume Match" card was reading as muted/
    // secondary next to those instead of as the primary action it is.
    const primaryCard = pal.accent
    const primaryText = contrastText(pal.accent)

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: pal.bg })
    createWidget(widget.TEXT, {
      x: 90, y: 26, w: 300, h: 34, color: pal.accent, text_size: 24,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'PadelTrace',
    })
    createWidget(widget.FILL_RECT, { x: 0, y: COURT_LINE_Y, w: W, h: COURT_LINE_H, color: COURT_LINE_COLOR })

    const items = []
    if (hasActive) {
      items.push({ label: 'Resume Match', sub: 'continue scoring', primary: true, action: () => push({ url: 'pages/index' }) })
      items.push({ label: 'New Match', sub: 'start a fresh match', action: () => push({ url: 'pages/setup' }) })
    } else {
      items.push({ label: 'New Match', sub: 'set up teams and start', primary: true, action: () => push({ url: 'pages/setup' }) })
    }
    items.push({ label: 'History', sub: 'past matches', action: () => push({ url: 'pages/history' }) })
    items.push({ label: 'Settings', sub: null, action: () => push({ url: 'pages/settings' }) })

    const rowH = Math.floor((MENU_BOTTOM - MENU_TOP - GAP * (items.length - 1)) / items.length)

    items.forEach((item, i) => {
      const y = MENU_TOP + i * (rowH + GAP)
      // Radius bumped from a fixed 16 to a share of the row's own height --
      // matches the fully-rounded pill language the rest of the app uses
      // now (Start Match, settings toggles, the End Match button) instead
      // of looking like a plain rounded-rect list, capped so it doesn't
      // turn into a stretched capsule on the taller rows.
      const radius = Math.min(28, rowH / 2)
      const card = createWidget(widget.FILL_RECT, {
        x: CARD_X, y, w: CARD_W, h: rowH, radius,
        color: item.primary ? primaryCard : neutralCard,
      })
      const widgets = [card]
      const labelColor = item.primary ? primaryText : pal.text
      const subColor = item.primary ? primaryText : pal.dim

      if (item.sub) {
        widgets.push(createWidget(widget.TEXT, {
          x: CARD_X, y: y + rowH * 0.22, w: CARD_W, h: 30, color: labelColor, text_size: 22,
          align_h: align.CENTER_H, align_v: align.CENTER_V, text: item.label,
        }))
        widgets.push(createWidget(widget.TEXT, {
          x: CARD_X, y: y + rowH * 0.58, w: CARD_W, h: 22, color: subColor, text_size: 14,
          align_h: align.CENTER_H, align_v: align.CENTER_V, text: item.sub,
        }))
      } else {
        widgets.push(createWidget(widget.TEXT, {
          x: CARD_X, y, w: CARD_W, h: rowH, color: labelColor, text_size: 22,
          align_h: align.CENTER_H, align_v: align.CENTER_V, text: item.label,
        }))
      }

      for (const w of widgets) w.addEventListener(event.CLICK_UP, item.action)
      addRectHitZone(CARD_X - 10, y - 6, CARD_W + 20, rowH + 12, item.action)
    })
  },
})
