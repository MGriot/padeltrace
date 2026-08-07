import { createWidget, deleteWidget, widget, prop, align, event, createKeyboard, deleteKeyboard, inputType } from '@zos/ui'
import { push } from '@zos/router'
import { createMatch, TEAM_A, TEAM_B } from '../shared/engine'
import { loadSettings, loadRoster, saveRoster, saveActiveMatch, DEFAULT_ROSTER } from '../shared/store'
import { getPalette, ACCENTS, contrastText } from '../shared/theme'
import { addRectHitZone } from '../shared/ui'

const W = 480
const H = 480
const ACCENT_NAMES = Object.keys(ACCENTS)

// Row/control heights bumped from an earlier 32px across the board to match
// the heftier 40-46px controls pages/settings.js already uses -- at 32px
// these read as noticeably smaller than every other page's buttons, with a
// lot of unused vertical space around them (a ~100px empty gap under the
// first row, ~100px above the last one). Still comfortably round-safe: at
// y=82 (the topmost row's top edge) the display is ~361px wide, well over
// the 290px the swatch+name row needs.
const ROW_H = 44
const ROW_Y_TOP = 82
const ROW_Y_BOTTOM = H - 82 - ROW_H
const START_Y = 254
const START_H = 46

// "Who serves first" was a single "tap to cycle" button -- reported as not
// reading as an actual choice. Reworked into a segmented control (same
// pattern as pages/settings.js's toggles): both teams are always shown side
// by side, and the selected one is filled with *that team's own* color
// instead of a generic accent, tying it back to the color already chosen
// above for each team.
const SERVE_LABEL_Y = 182
const SERVE_SEG_Y = 202
const SERVE_SEG_H = 44
const SERVE_SEG_W = 145
const SERVE_SEG_GAP = 10
const SERVE_SEG_X = (W - (SERVE_SEG_W * 2 + SERVE_SEG_GAP)) / 2
// Where the Start button's own (padded) hit-zone begins -- the segment
// row's hit-zone stops exactly here so the two don't fight over the same
// few px between them (the gap is only 8px: segments end at 246, Start
// starts at 254).
const START_HIT_Y = START_Y - 6

// Color picker overlay -- tapping a team's color square used to just cycle
// to the next preset one at a time, which meant "I want purple" could take
// up to 4 taps and gave no preview of the other options. This replaces it
// with a full-screen picker (same swatch style as pages/settings.js's
// accent-color row) showing every preset at once.
const PICKER_SWATCH_OUTER = 56
const PICKER_SWATCH_INNER = 42
const PICKER_SWATCH_GAP = 14
const PICKER_SWATCH_Y = 220
const PICKER_CANCEL_Y = 300
const PICKER_CANCEL_W = 160
const PICKER_CANCEL_H = 40

function splitPlayers(text, fallback) {
  const parts = text.split('/').map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) return fallback
  // Keep exactly what was typed -- a single name (no "/") used to get
  // duplicated into ["Name", "Name"], which then rendered as "Name/Name"
  // everywhere players.join('/') is used (team labels, history rows, the
  // win banner). A team of one player should just show that one name.
  return parts.slice(0, 2)
}

Page({
  state: {
    roster: null,
    pal: null,
    colorPickerWidgets: null,
  },

  onInit() {
    const saved = loadRoster()
    const roster = {
      team_a: { ...DEFAULT_ROSTER.team_a, ...saved.team_a },
      team_b: { ...DEFAULT_ROSTER.team_b, ...saved.team_b },
    }
    // Teams must always have visibly different colors -- a roster saved
    // before this rule existed (or edited by hand) could have both teams on
    // the same color, so nudge team B off of it on load.
    if (roster.team_a.color === roster.team_b.color) {
      const i = ACCENT_NAMES.indexOf(roster.team_b.color)
      roster.team_b.color = ACCENT_NAMES[(i + 1) % ACCENT_NAMES.length]
    }
    this.state.roster = roster
    this.state.pal = getPalette(loadSettings())
    this.state.startingServer = TEAM_A
  },

  build() {
    const pal = this.state.pal
    const roster = this.state.roster

    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: pal.bg })

    // FILL_RECT, not BUTTON -- a BUTTON's normal_color/press_color turned
    // out not to update reliably via setProperty after creation (confirmed
    // by pickColor() updating this and the "First serve" segment, a
    // FILL_RECT, in the same call: the segment always refreshed, this
    // didn't). Tapping still works the same as before via the dedicated
    // addRectHitZone below -- that was already doing the real hit-testing,
    // this BUTTON's own click_func was redundant.
    this.swatchA = createWidget(widget.FILL_RECT, {
      x: 95, y: ROW_Y_TOP, w: 60, h: ROW_H, radius: ROW_H / 2,
      color: ACCENTS[roster.team_a.color],
    })
    this.nameA = createWidget(widget.BUTTON, {
      x: 165, y: ROW_Y_TOP, w: 220, h: ROW_H, radius: ROW_H / 2,
      normal_color: 0x222222, press_color: 0x333333, text: roster.team_a.players.join('/'),
      click_func: () => this.editName('team_a'),
    })

    createWidget(widget.TEXT, {
      x: 40, y: SERVE_LABEL_Y, w: 400, h: 16, color: pal.dim, text_size: 13,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'First serve',
    })
    this.buildServeSegments()

    createWidget(widget.BUTTON, {
      x: 140, y: START_Y, w: 200, h: START_H, radius: START_H / 2,
      normal_color: pal.accent, press_color: pal.accent, text: 'Start Match',
      click_func: () => this.startMatch(),
    })

    this.swatchB = createWidget(widget.FILL_RECT, {
      x: 95, y: ROW_Y_BOTTOM, w: 60, h: ROW_H, radius: ROW_H / 2,
      color: ACCENTS[roster.team_b.color],
    })
    this.nameB = createWidget(widget.BUTTON, {
      x: 165, y: ROW_Y_BOTTOM, w: 220, h: ROW_H, radius: ROW_H / 2,
      normal_color: 0x222222, press_color: 0x333333, text: roster.team_b.players.join('/'),
      click_func: () => this.editName('team_b'),
    })

    // Enlarged tap targets, created last so they're topmost -- see the
    // addRectHitZone comment above.
    addRectHitZone(60, ROW_Y_TOP - 16, 100, ROW_H + 32, () => this.openColorPicker('team_a'))
    addRectHitZone(160, ROW_Y_TOP - 16, 260, ROW_H + 32, () => this.editName('team_a'))
    addRectHitZone(100, START_HIT_Y, 280, START_H + 6 + 14, () => this.startMatch())
    addRectHitZone(60, ROW_Y_BOTTOM - 16, 100, ROW_H + 32, () => this.openColorPicker('team_b'))
    addRectHitZone(160, ROW_Y_BOTTOM - 16, 260, ROW_H + 32, () => this.editName('team_b'))
  },

  buildServeSegments() {
    const roster = this.state.roster
    const pal = this.state.pal
    const aActive = this.state.startingServer === TEAM_A
    const bX = SERVE_SEG_X + SERVE_SEG_W + SERVE_SEG_GAP

    const colorA = ACCENTS[roster.team_a.color]
    const colorB = ACCENTS[roster.team_b.color]

    this.serveSegABg = createWidget(widget.FILL_RECT, {
      x: SERVE_SEG_X, y: SERVE_SEG_Y, w: SERVE_SEG_W, h: SERVE_SEG_H, radius: SERVE_SEG_H / 2,
      color: aActive ? colorA : 0x222222,
    })
    this.serveSegALabel = createWidget(widget.TEXT, {
      x: SERVE_SEG_X, y: SERVE_SEG_Y, w: SERVE_SEG_W, h: SERVE_SEG_H,
      color: aActive ? contrastText(colorA) : pal.dim, text_size: 14,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: roster.team_a.players.join('/'),
    })
    this.serveSegBBg = createWidget(widget.FILL_RECT, {
      x: bX, y: SERVE_SEG_Y, w: SERVE_SEG_W, h: SERVE_SEG_H, radius: SERVE_SEG_H / 2,
      color: !aActive ? colorB : 0x222222,
    })
    this.serveSegBLabel = createWidget(widget.TEXT, {
      x: bX, y: SERVE_SEG_Y, w: SERVE_SEG_W, h: SERVE_SEG_H,
      color: !aActive ? contrastText(colorB) : pal.dim, text_size: 14,
      align_h: align.CENTER_H, align_v: align.CENTER_V, text: roster.team_b.players.join('/'),
    })

    // Padding is asymmetric (10px above, stops exactly at START_HIT_Y below)
    // -- the Start button's own hit-zone starts there and is created later
    // (topmost), so extending any further down would let it steal a sliver
    // of taps meant for these segments.
    const segHitTop = SERVE_SEG_Y - 10
    addRectHitZone(SERVE_SEG_X, segHitTop, SERVE_SEG_W, START_HIT_Y - segHitTop, () => this.selectServeFirst(TEAM_A))
    addRectHitZone(bX, segHitTop, SERVE_SEG_W, START_HIT_Y - segHitTop, () => this.selectServeFirst(TEAM_B))
  },

  selectServeFirst(team) {
    this.state.startingServer = team
    this.updateServeSegments()
  },

  updateServeSegments() {
    const roster = this.state.roster
    const pal = this.state.pal
    const aActive = this.state.startingServer === TEAM_A
    const colorA = ACCENTS[roster.team_a.color]
    const colorB = ACCENTS[roster.team_b.color]
    this.serveSegABg.setProperty(prop.MORE, { color: aActive ? colorA : 0x222222 })
    this.serveSegALabel.setProperty(prop.MORE, { color: aActive ? contrastText(colorA) : pal.dim })
    this.serveSegBBg.setProperty(prop.MORE, { color: !aActive ? colorB : 0x222222 })
    this.serveSegBLabel.setProperty(prop.MORE, { color: !aActive ? contrastText(colorB) : pal.dim })
  },

  // Full-screen swatch picker for one team's color -- shows every preset at
  // once (rather than the old "tap to cycle one at a time" button) so
  // picking a specific color is a single tap. Widgets are tracked in
  // state.colorPickerWidgets purely so closeColorPicker can tear the whole
  // overlay back down again; nothing here is meant to linger once a color
  // is picked or the picker is cancelled.
  openColorPicker(team) {
    if (this.state.colorPickerWidgets) return // already open
    const roster = this.state.roster
    const pal = this.state.pal
    const other = team === 'team_a' ? 'team_b' : 'team_a'
    const otherColor = roster[other].color
    const currentColor = roster[team].color
    const widgets = []

    widgets.push(createWidget(widget.FILL_RECT, { x: 0, y: 0, w: W, h: H, color: pal.bg }))
    // Backdrop tap-to-close -- created right after the background and
    // before any swatch, so it only catches taps that miss every swatch
    // and the Cancel button (those are added later/on top).
    widgets.push(addRectHitZone(0, 0, W, H, () => this.closeColorPicker()))

    widgets.push(createWidget(widget.TEXT, {
      x: 90, y: 130, w: 300, h: 30, color: pal.accent, text_size: 20,
      align_h: align.CENTER_H, align_v: align.CENTER_V,
      text: `${roster[team].players.join('/')} color`,
    }))

    const totalW = ACCENT_NAMES.length * PICKER_SWATCH_OUTER + (ACCENT_NAMES.length - 1) * PICKER_SWATCH_GAP
    const startX = (W - totalW) / 2
    ACCENT_NAMES.forEach((name, i) => {
      const x = startX + i * (PICKER_SWATCH_OUTER + PICKER_SWATCH_GAP)
      const cx = x + PICKER_SWATCH_OUTER / 2
      const cy = PICKER_SWATCH_Y + PICKER_SWATCH_OUTER / 2
      // The other team's current color can't be picked -- teams must
      // always look visually distinct, same rule onInit already enforces.
      const disabled = name === otherColor
      const ring = createWidget(widget.CIRCLE, {
        center_x: cx, center_y: cy, radius: PICKER_SWATCH_OUTER / 2,
        color: name === currentColor ? 0xffffff : pal.bg,
      })
      const fill = createWidget(widget.CIRCLE, {
        center_x: cx, center_y: cy, radius: PICKER_SWATCH_INNER / 2,
        color: disabled ? pal.divider : ACCENTS[name],
      })
      widgets.push(ring, fill)
      if (!disabled) {
        const handler = () => this.pickColor(team, name)
        ring.addEventListener(event.CLICK_UP, handler)
        fill.addEventListener(event.CLICK_UP, handler)
        widgets.push(addRectHitZone(x - 6, PICKER_SWATCH_Y - 6, PICKER_SWATCH_OUTER + 12, PICKER_SWATCH_OUTER + 12, handler))
      }
    })

    const cancelX = (W - PICKER_CANCEL_W) / 2
    widgets.push(createWidget(widget.BUTTON, {
      x: cancelX, y: PICKER_CANCEL_Y, w: PICKER_CANCEL_W, h: PICKER_CANCEL_H, radius: PICKER_CANCEL_H / 2,
      normal_color: 0x222222, press_color: 0x333333, text: 'Cancel',
      click_func: () => this.closeColorPicker(),
    }))
    widgets.push(addRectHitZone(cancelX - 10, PICKER_CANCEL_Y - 10, PICKER_CANCEL_W + 20, PICKER_CANCEL_H + 20, () => this.closeColorPicker()))

    this.state.colorPickerWidgets = widgets
  },

  closeColorPicker() {
    const widgets = this.state.colorPickerWidgets
    if (!widgets) return
    widgets.forEach((w) => deleteWidget(w))
    this.state.colorPickerWidgets = null
  },

  pickColor(team, colorName) {
    const roster = this.state.roster
    roster[team].color = colorName
    const swatch = team === 'team_a' ? this.swatchA : this.swatchB
    swatch.setProperty(prop.MORE, { color: ACCENTS[colorName] })
    // The serve segment for this team shows its color when selected, so a
    // color change needs to refresh it too (even if not currently active,
    // the swap keeps the two in sync).
    this.updateServeSegments()
    this.closeColorPicker()
    // Persist immediately, not just at startMatch() -- previously a color
    // or name change only survived if you went on to start a match right
    // away. Backing out (physical back button, home) without starting one
    // discarded it silently, since onInit() re-reads from storage next
    // time. Reads as "the change doesn't show up until I restart the app."
    saveRoster(roster)
  },

  editName(team) {
    const roster = this.state.roster
    createKeyboard({
      inputType: inputType.CHAR,
      text: roster[team].players.join('/'),
      onComplete: (_, result) => {
        roster[team].players = splitPlayers(result.data, roster[team].players)
        roster[team].name = roster[team].players.join('/')
        const nameWidget = team === 'team_a' ? this.nameA : this.nameB
        nameWidget.setProperty(prop.MORE, { text: roster[team].players.join('/') })
        const segLabel = team === 'team_a' ? this.serveSegALabel : this.serveSegBLabel
        segLabel.setProperty(prop.MORE, { text: roster[team].players.join('/') })
        deleteKeyboard()
        // Same reasoning as pickColor -- persist right away rather than
        // only at startMatch(), so a name typed here survives backing out
        // without starting a match.
        saveRoster(roster)
      },
      onCancel: () => deleteKeyboard(),
    })
  },

  startMatch() {
    const roster = this.state.roster
    saveRoster(roster)
    const match = createMatch({ settings: loadSettings(), roster, startingServer: this.state.startingServer })
    saveActiveMatch(match)
    push({ url: 'pages/index' })
  },
})
