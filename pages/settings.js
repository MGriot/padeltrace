import { createWidget, widget, prop, align, event } from '@zos/ui'
import { onGesture, offGesture, GESTURE_LEFT } from '@zos/interaction'
import { back } from '@zos/router'
import { loadSettings, saveSettings } from '../shared/store'
import { getPalette, ACCENTS } from '../shared/theme'
import { addRectHitZone } from '../shared/ui'

const W = 480
const H = 480
const ACCENT_NAMES = Object.keys(ACCENTS)

// Reworked from a single "tap to cycle" button per row (reported as
// unclear which option was actually selected) to a segmented control: both
// choices are always visible side by side, the active one is filled with
// the accent color and the other stays dim -- which one is selected is
// visible at a glance instead of having to read the button's text.
const SEG_Y = [78, 160, 242]
const SEG_H = 46
const SEG_W = 145
const SEG_GAP = 10
const SEG_X = (W - (SEG_W * 2 + SEG_GAP)) / 2
const LABEL_OFFSET = 22

const SWATCH_Y = 324
const SWATCH_OUTER = 48
const SWATCH_INNER = 36
const SWATCH_GAP = 10
const SWATCH_X = (W - (SWATCH_OUTER * ACCENT_NAMES.length + SWATCH_GAP * (ACCENT_NAMES.length - 1))) / 2

const BACK_Y = 390
const BACK_H = 40
// No court-line accent here, unlike pages/home.js and pages/scoreboard.js --
// this page's first row label sits only 4px below the title (SEG_Y[0] -
// LABEL_OFFSET = 56, title bottom = 52), so there's no safe gap to put one
// without it cutting through the "Deuce rule" label text.

Page({
  onInit() {
    this.settings = loadSettings()
    this.pal = getPalette(this.settings)
  },

  build() {
    const pal = this.pal

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: pal.bg })
    createWidget(widget.TEXT, {
      x: 90, y: 28, w: 300, h: 24, color: pal.accent, text_size: 22,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'Settings',
    })

    this.goldenSeg = this.makeSegmentRow(0, 'Deuce rule', [
      { value: true, text: 'Golden Point' },
      { value: false, text: 'Advantage' },
    ], () => this.settings.goldenPoint, (v) => {
      this.settings.goldenPoint = v
      saveSettings(this.settings)
      this.updateSegmentRow(this.goldenSeg, this.settings.goldenPoint)
    })

    this.thirdSetSeg = this.makeSegmentRow(1, 'Third set format', [
      { value: 'SUPER_TIEBREAK', text: 'Super TB' },
      { value: 'FULL_SET', text: 'Full Set' },
    ], () => this.settings.thirdSetMode, (v) => {
      this.settings.thirdSetMode = v
      saveSettings(this.settings)
      this.updateSegmentRow(this.thirdSetSeg, this.settings.thirdSetMode)
    })

    this.themeSeg = this.makeSegmentRow(2, 'Watch theme', [
      { value: 'dark', text: 'Dark' },
      { value: 'light', text: 'Light' },
    ], () => this.settings.theme, (v) => {
      this.settings.theme = v
      saveSettings(this.settings)
      this.updateSegmentRow(this.themeSeg, this.settings.theme)
    })

    createWidget(widget.TEXT, {
      x: 40, y: SWATCH_Y - LABEL_OFFSET, w: 400, h: 18, color: pal.dim, text_size: 14,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'Accent color',
    })
    this.accentSwatches = this.makeAccentSwatches()

    const backBtn = createWidget(widget.BUTTON, {
      x: 140, y: BACK_Y, w: 200, h: BACK_H, radius: BACK_H / 2,
      normal_color: 0x222222, press_color: 0x333333, text: '< Back',
      click_func: () => back(),
    })
    addRectHitZone(100, BACK_Y - 12, 280, 64, () => back())

    this.gestureHandler = (info) => {
      if (info === GESTURE_LEFT) {
        back()
        return true
      }
      return false
    }
    onGesture({ callback: this.gestureHandler })
  },

  // Builds one label + two-segment toggle row. Returns the widget pairs so
  // updateSegmentRow can re-color them after a selection changes.
  makeSegmentRow(rowIndex, labelText, options, getCurrent, onSelect) {
    const y = SEG_Y[rowIndex]
    createWidget(widget.TEXT, {
      x: 40, y: y - LABEL_OFFSET, w: 400, h: 18, color: this.pal.dim, text_size: 14,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: labelText,
    })

    const segments = options.map((opt, i) => {
      const x = SEG_X + i * (SEG_W + SEG_GAP)
      const active = getCurrent() === opt.value
      const bg = createWidget(widget.FILL_RECT, {
        x, y, w: SEG_W, h: SEG_H, radius: SEG_H / 2,
        color: active ? this.pal.accent : 0x222222,
      })
      const label = createWidget(widget.TEXT, {
        x, y, w: SEG_W, h: SEG_H, color: active ? 0x000000 : this.pal.dim, text_size: 16,
        align_h: align.CENTER_H, align_v: align.CENTER_V, text: opt.text,
      })
      const handler = () => onSelect(opt.value)
      bg.addEventListener(event.CLICK_UP, handler)
      label.addEventListener(event.CLICK_UP, handler)
      addRectHitZone(x, y - 8, SEG_W, SEG_H + 16, handler)
      return { bg, label, value: opt.value }
    })

    return segments
  },

  updateSegmentRow(segments, currentValue) {
    for (const seg of segments) {
      const active = seg.value === currentValue
      seg.bg.setProperty(prop.MORE, { color: active ? this.pal.accent : 0x222222 })
      seg.label.setProperty(prop.MORE, { color: active ? 0x000000 : this.pal.dim })
    }
  },

  makeAccentSwatches() {
    const swatches = []
    ACCENT_NAMES.forEach((name, i) => {
      const x = SWATCH_X + i * (SWATCH_OUTER + SWATCH_GAP)
      const active = this.settings.accentColor === name
      const ring = createWidget(widget.FILL_RECT, {
        x, y: SWATCH_Y, w: SWATCH_OUTER, h: SWATCH_OUTER, radius: SWATCH_OUTER / 2,
        color: active ? 0xffffff : this.pal.bg,
      })
      const inner = (SWATCH_OUTER - SWATCH_INNER) / 2
      const fill = createWidget(widget.FILL_RECT, {
        x: x + inner, y: SWATCH_Y + inner, w: SWATCH_INNER, h: SWATCH_INNER, radius: SWATCH_INNER / 2,
        color: ACCENTS[name],
      })
      const handler = () => this.selectAccent(name)
      ring.addEventListener(event.CLICK_UP, handler)
      fill.addEventListener(event.CLICK_UP, handler)
      addRectHitZone(x - 6, SWATCH_Y - 6, SWATCH_OUTER + 12, SWATCH_OUTER + 12, handler)
      swatches.push({ ring, name })
    })
    return swatches
  },

  selectAccent(name) {
    this.settings.accentColor = name
    saveSettings(this.settings)
    for (const s of this.accentSwatches) {
      s.ring.setProperty(prop.MORE, { color: s.name === name ? 0xffffff : this.pal.bg })
    }
  },

  onDestroy() {
    offGesture()
  },
})
