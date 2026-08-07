// Device-side only (depends on @zos/ui). Small BUTTON widgets on this
// hardware have proven unreliable to tap precisely (confirmed on a real
// Active Max for both the match screen's +/- and pages/setup.js's toggles).
// This lays an invisible, generously-sized FILL_RECT on top of a visible
// widget, wired to the same handler, so the tappable area is much bigger
// than the graphic without changing how anything looks. Doesn't need
// round-safe positioning like visible widgets do -- a touch can only
// originate from the round touch surface itself, so a hit-zone extending
// past the visible circle just never receives touches out there.
import { createWidget, widget, event } from '@zos/ui'

export function addRectHitZone(x, y, w, h, handler) {
  const z = createWidget(widget.FILL_RECT, { x, y, w, h, alpha: 0, color: 0x000000 })
  z.addEventListener(event.CLICK_UP, handler)
  return z
}

export function addCenteredHitZone(cx, cy, size, handler) {
  return addRectHitZone(cx - size / 2, cy - size / 2, size, size, handler)
}
