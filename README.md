# PadelTrace

Padel match scoring, history and rotation tracker for Zepp OS (Amazfit) smartwatches, with settings available both on the watch (`pages/settings.js`) and in a phone-side companion page in the Zepp app (`setting/index.js`).

**Build status:** `zeus build -t "Amazfit Active Max"` succeeds clean (no warnings) against a real, logged-in `zeus-cli`, and has been run on a real Active Max via `zeus preview`.

## Screenshots

<p align="center"><img src="icon/icon.png" width="88" alt="PadelTrace icon"></p>

These are **not** real device photos — this repo's build tooling needs an actual Active Max to render on (see "Getting started" below), so there's no automated screenshot pipeline. Each mockup is instead a pixel-accurate reconstruction built from the exact widget coordinates and colors in the corresponding `pages/*.js` file (generator script not included in this repo), which is why they line up exactly with the layout math described throughout this README.

<table>
<tr>
<td align="center"><img src="renders/home.png" width="180"><br><sub>Home menu</sub></td>
<td align="center"><img src="renders/setup.png" width="180"><br><sub>New match setup</sub></td>
<td align="center"><img src="renders/setup_color_picker.png" width="180"><br><sub>Team color picker</sub></td>
</tr>
<tr>
<td align="center"><img src="renders/index_live.png" width="180"><br><sub>Live scoring</sub></td>
<td align="center"><img src="renders/index_golden_point.png" width="180"><br><sub>Golden point</sub></td>
<td align="center"><img src="renders/scoreboard.png" width="180"><br><sub>Scoreboard summary</sub></td>
</tr>
<tr>
<td align="center"><img src="renders/history.png" width="180"><br><sub>Match history</sub></td>
<td align="center"><img src="renders/games.png" width="180"><br><sub>Game log</sub></td>
<td align="center"><img src="renders/settings.png" width="180"><br><sub>Settings</sub></td>
</tr>
<tr>
<td align="center"><img src="renders/win_them.png" width="180"><br><sub>Win screen — Them</sub></td>
<td align="center"><img src="renders/win_us.png" width="180"><br><sub>Win screen — Us</sub></td>
<td></td>
</tr>
</table>

## Structure

- `shared/engine.js` — pure padel scoring state machine (points, games, sets, golden point vs. advantage, 6-6 tiebreak, 3rd-set super tiebreak, continuous 4-player serve rotation, court/tiebreak side swaps, undo history). Platform-agnostic; covered by `test/engine.test.js`.
- `shared/store.js` — watch-side persistence (`@zos/storage` `LocalStorage`) for settings, roster, the in-progress match, and match history.
- `shared/theme.js` — dark/light theme + 5 accent color palettes, `tintBackground(color, theme, boost)` to turn a team's chosen accent into a legible background tint (`boost` brightens it further, used to highlight whichever team is currently serving), and `contrastText(color)` to pick black or white for readable text on a raw accent color.
- `shared/ui.js` — `addRectHitZone`/`addCenteredHitZone`: invisible, oversized `FILL_RECT` tap-catchers layered on top of small `BUTTON` widgets, shared by `pages/index.js`, `pages/setup.js`, `pages/settings.js`, `pages/home.js` (see the touch-target notes below).
- `pages/home.js` — launch page: a dynamic, evenly-sized menu list (3 or 4 rows depending on state) rather than fixed halves — **Resume Match** and **New Match** are both always available as separate rows whenever a match is in progress (not one hiding the other), plus **History** and **Settings**, every row sharing the exact same card size. This is the app's root page — navigating here uses `home()`, not `push()`, to avoid stacking duplicate instances (see below).
- `pages/settings.js` — **on-watch** settings (golden point vs. advantage, 3rd-set format, theme, accent color), reached from `pages/home.js`, saved straight to local storage — no dependency on finding the phone-side Settings App. Deuce rule/third-set/theme are segmented two-way toggles (both options always visible, the active one filled with the accent color) rather than a single cycling button, and accent color is 5 tappable color swatches with a ring around the selected one — so it's visible at a glance which option is active, not just readable in text. An explicit `< Back` button sits at the bottom — not just the swipe-left gesture every other secondary page relies on.
- `pages/setup.js` — new-match screen: tap a color swatch to cycle a team's accent color, tap the name pill to type player names (`Name1/Name2`) via the on-watch keyboard, tap "Start Match" (dead-center — the one spot on a round screen guaranteed not to clip) to begin. "First serve" is a segmented control — both teams shown side by side, the selected one filled with *that team's own* color — instead of a single cycling button.
- `pages/index.js` — match screen: **+**/**-** buttons flank each team's point total (+ scores a point, - undoes the last point scored by either team — same as the swipe-left gesture, kept as a shortcut), an **End Match** button manually finalizes the match (winner decided by sets, tie-broken on current-set games), and a status banner shows **DEUCE**/**GOLDEN POINT** at 40-40. A compact inline set-summary line (e.g. `6-4, 3-2`) sits above the banner. Swipe right for history, swipe up for the live scoreboard, swipe down for home. The serving team's half is visibly brighter than the other (`tintBackground(..., boost=true)`) and their name renders in the accent color with the serve box appended (`"Matteo/Marco (Right)"`) — which court to serve from, derived from `getServeBoxSide()`. Shows a one-time "Use + to score, - to undo" hint until the first point is scored. When the match ends, a full-screen win overlay (winning team's color, contrast-matched text, final score, duration) replaces the scoring UI entirely.
- `pages/scoreboard.js` — live set-by-set summary of the *in-progress* match (as opposed to `pages/history.js`, which is completed matches), reached with swipe up from the match screen; swipe up again for the per-game log.
- `pages/games.js` — paginated game-by-game log for the in-progress match (who won each game, in which set), reached from `pages/scoreboard.js`.
- `pages/history.js` — scrollable match history (swipe up/down to page, swipe left to go back).
- `app-side/index.js` — side service; a `GET_SETTINGS` bridge stub so the watch can pick up phone-configured rules (golden point, 3rd-set format, theme, accent).
- `setting/index.js` — phone-side Settings App page (golden point vs. advantage, 3rd-set format, dark/light theme, accent color).
- `app.json` — targets **Amazfit Active Max** only (`deviceSource: 10813697`/`10813699`, round 480×480). See below for why the other three devices this project briefly targeted were dropped.

## Getting started

```bash
npm install
npm test          # runs the engine unit tests (no device needed)
```

Real builds/previews need a **global, logged-in** `zeus-cli` (see below for why the local one in this project doesn't work):

```bash
npm install -g @zeppos/zeus-cli
zeus login
zeus build -t "Amazfit Active Max"
zeus preview -t "Amazfit Active Max"   # QR code -> scan with the Zepp app (Developer Mode required, see below)
zeus dev -t "Amazfit Active Max"       # needs the Zepp OS Simulator app open first
```

## Things confirmed/fixed by actually running this against real tooling and a real watch

### The phone-side Settings App was blank because `appId` was never a real, registered ID

`app.json`'s `appId` was a placeholder (`1000721`) invented when this project was first scaffolded — never created through Zepp's actual developer console. This matters because the watch pages and the Settings App load through *completely different pipelines*: the device UI transfers over Bluetooth directly (`zeus preview`) with no server involved and no appId validation, which is why everything on the watch itself has worked throughout this project. The Settings App (and app-side services) instead route through Zepp's cloud infrastructure, keyed by `appId` — confirmed via an official Zepp maintainer's reply on a [GitHub discussion](https://github.com/orgs/zepp-health/discussions/478): *"App side and settings side work with zepp servers,"* with the maintainer's first troubleshooting question being whether the user had "create[d] app in zepp-developer account and get appId" from the console. An appId Zepp's servers have never heard of has nothing to associate a settings-load request with — which produces exactly a permanently blank page, regardless of whether `setting/index.js`'s own code is correct.

Fixed by running `zeus create` in a scratch directory (`New/PadelTrace/`) — the interactive flow prompts for real login/app registration and returns an actual registered `appId` (`28213` in this case). Swapped that in for the placeholder. That scratch project is also a good reference for anything else that seems off in the future: it's the *actual* current output of Zepp's own generator, not a doc snippet or a template three SDK versions old.

While cross-checking that scaffold: its `app-side/index.js` calls `AppSideService({...})` directly, with no `BaseSideService` wrapper at all — unlike this project's version, which imported `BaseSideService` from `@zeppos/zml/base-side` (a separate convenience library) and was also the one import in every build log flagged as an unresolved external dependency. Simplified `app-side/index.js` to the same bare `AppSideService({...})` pattern; the warning is gone and the lifecycle methods (`onInit`/`onRun`/`onRequest`/`onDestroy`) are unchanged. Its generated icons are also 248×248 RGBA PNGs (color type 6) — exactly matching this project's hand-generated one, confirming that format choice was right independent of the appId issue.

### Only Active Max is targeted — the API level this project needs (4.0, for the on-watch keyboard in `pages/setup.js`) exceeds what GTR 3/GTR 4/Balance support

Checked against the live device table (`config.getDeviceConf()` on a logged-in `zeus-cli`): GTR 3 maxes out at API 1.0, GTR 4 at 3.5, Balance at 3.7 — all below the 4.0 that `createKeyboard`/`SYSTEM_KEYBOARD` requires. Active Max supports up to 4.2. Since those three were never actually verified beyond a clean build (no real device to test on) and would now be flat-out incompatible, `app.json` was simplified to just `active-max` rather than carry speculative, now-broken targets. Add devices back to `targets` (and `assets/<key>/icon.png` per device — see below) if you get access to test on one and want to lower `runtime.apiVersion` back down (dropping the on-watch keyboard, or making it conditional, if you need broader compatibility).

### Use a global, logged-in `zeus-cli` — not the local `npx zeus`

The **local** `npx zeus`/`node_modules/@zeppos/zeus-cli` path in this project hits a real upstream bug: the npm-published `@zeppos/zeus-cli@1.9.3` depends on `zeppos-app-utils` without declaring it, and the standalone npm-published `zeppos-app-utils@1.0.0` is an incomplete/stale snapshot missing `modules.fetchDevices`, `config.getDeviceConf`, per-device `apiLevelLimit`, and `modules.buildSupportV3Config` (the actual webpack build orchestration). `scripts/patch-zeus-shim.cjs` papers over the first three but dead-ends at the last one, which only exists in Zepp's real internal package (shipped as `private-modules/zeppos-app-utils` inside a *global* `npm install -g @zeppos/zeus-cli`). The local `zeus`/shim in this repo is only useful for offline sanity checks; don't rely on it for real builds.

### Scanning a `zeus preview` QR code fails with "Download failed" unless Developer Mode is enabled first

Zepp app → Profile → Settings → About → tap the Zepp logo 7 times until a popup confirms it. Scan from inside the Zepp app itself, not the phone's camera app, and do it while `zeus preview` is still running in the terminal.

### Icon asset layout: keyed by the app.json target *key*, not the platform name

`app.json`'s `"icon"` field must be a **bare filename** (`"icon.png"`, not a path), resolved against `assets/<targetKey>/icon.png` where `<targetKey>` is the exact key used in `app.json`'s `targets` object (`active-max` here) — confirmed by testing both naming schemes against a real build; the nested `platforms[].name` field is *not* what's used. Active Max also enforces a **248×248 minimum**; `scripts/gen-icon.mjs` generates a 288×288 icon.

The icon itself is generated procedurally (no external image tool available) as an RGBA PNG (color type 6, real alpha channel) — a shaded padel-ball sphere with a curved seam, transparent everywhere outside the ball, built by hand-writing PNG chunks + `zlib.deflateSync` since there's no `sharp`/`canvas` dependency in this project. `zeus build`'s `[PNG2TGA]` step accepted the RGBA icon without complaint.

### `zeus dev` needs the Zepp OS Simulator app running first

`connect simulator failed on http://127.0.0.1:7650` means `zeus dev` couldn't reach the simulator over its local port — it doesn't launch the simulator itself. Download and open the **Zepp OS Simulator** desktop app first, then re-run `zeus dev`.

### Round-display layout: everything must stay near vertical center

A round ~480px display only gives you the full screen width right at the vertical center (y=240) — a chord at y=18 (near the top) is only ~180px wide, not 480. The first version of `pages/index.js` used left-aligned, wide text boxes starting near the top-left corner, which got clipped by the physical bezel on the real Active Max (confirmed by a photo — text visibly cut off on the left). Fixed by centering all text (`align_h: CENTER_H`) and keeping every widget's y-position within roughly ±180px of center, per the safe-chord-width comments in `pages/index.js`, `pages/history.js`, and `pages/setup.js`. `pages/setup.js`'s Start button deliberately sits exactly on the center line (y=240) — the one row on the whole screen with the full 480px available. Keep this in mind for any new widgets: the further from center, the narrower it needs to be.

### Settings App component API: `(props, childrenArray)`, not `{children: [...]}`, and there's no standalone `Text` component

The first version of `setting/index.js` used `View({children: [...]})` and a bare `Text({text: ..., style: {...}})` component, both guessed from doc snippets that never showed a working example — result: a completely blank Settings page on the phone. Fixed by finding real, shipped Zepp templates bundled inside a global `zeus-cli` install (`private-modules/zeppos-app-utils/dist/public/template/**/setting/index.js`) and matching their actual, working pattern: `View(props, childrenArray)` and `Section(props, childrenArray)` take **two separate positional arguments**, not a `children` key inside props; static text goes through `Section({title, description})`, since there's no plain `Text` leaf component in practice. `Button({label, onClick, style})` was already correct. If you add more Settings App UI, check that template directory for a real example before trusting a doc snippet in isolation — several doc pages here gave a type signature but no actual working code.

### Widget stacking can eat touch events meant for the widget underneath

`pages/home.js` originally had click listeners only on the background `FILL_RECT` "card" for each option, with `TEXT` labels drawn on top of it and no listener of their own -- reported as the menu feeling unresponsive, most likely because taps landing on the visible label text (the most natural place to tap) never reached the card underneath. Fixed by making the *entire* top/bottom half the real hit target again (matching `pages/index.js`'s generous tap zones, since the small centered card alone was also just a small target) and attaching the same click handler to every widget in a half -- zone, card, and both text lines -- as defense-in-depth. Applied the same pattern to `pages/index.js`'s score taps too, even though it wasn't specifically reported as broken there.

### Match screen redesign: explicit +/- buttons instead of tap-anywhere scoring

Reworked after feedback referencing other padel scoring apps (PadelScore, padel.watch, PadelDeck) — the original design let a stray tap anywhere in a team's half register a point, with no way to tell an accidental tap from an intentional one. `pages/index.js` now has dedicated `+`/`-` `BUTTON` widgets flanking each team's point total (`-` calls the same `undo()` used by swipe-left, regardless of which team's button is pressed, since "undo" is inherently "undo the last point scored by anyone" — there's no well-defined way to "remove a point from team B" if team A scored most recently without violating the engine's history-stack invariant), plus a manual **End Match** button (`endMatchManually()` in `shared/engine.js`, tested in `test/engine.test.js`) for retirements/early finishes. `getPointsDisplay()` already returned `'AD'`/`'40'` for advantage state; added a `DEUCE`/`GOLDEN POINT` banner specifically for the 40-40 moment itself, reusing the same banner slot as the fresh-match hint and match-over text.

### +/- buttons hard to press: the tappable area is now much bigger than the visible graphic

Reported as difficulty pressing the small (54px) `+`/`-` `BUTTON` widgets on the real watch. Rather than resize the graphic itself, `pages/index.js` now layers a 140×140 invisible `FILL_RECT` (`alpha: 0`) centered on each button, wired to the identical handler, and creates these hit-zones *last* so they're topmost in z-order and reliably win the touch regardless of what's drawn underneath — the same underlying lesson as the widget-stacking issue above, applied in the opposite direction (make the invisible layer win, instead of making sure it doesn't lose). These zones don't need round-safe positioning the way visible widgets do: a touch can only originate from the round touch surface itself, so a hit-zone box extending past the visible circle just never receives touches out there — nothing to clip.

The same issue turned up on `pages/setup.js`: the "First serve" toggle is only 24px tall (smaller than the +/- buttons that already needed this fix) and was reported as doing nothing when tapped. Applied the identical enlarged-hit-zone pattern there via `addRectHitZone(x, y, w, h, handler)`, and proactively to the other setup buttons (color swatches, name pills, Start Match) too, since they're all similarly small and this is clearly a systemic issue with small `BUTTON` widgets on this hardware, not a one-off. This pattern is now extracted into `shared/ui.js` (`addRectHitZone`/`addCenteredHitZone`) and reused by every page with tappable `BUTTON`s, including the new on-watch settings page below — applied proactively there from the start rather than waiting for another bug report.

### On-watch settings page

The phone-side Settings App (`setting/index.js`) turned out to be hard to find in the Zepp app's UI (varies by where a sideloaded/preview app shows up vs. a store-installed one), so settings are now *also* available directly on the watch: `pages/settings.js`, reached via a small "Settings" link on `pages/home.js` sitting dead-center between the two cards (y=192-288 gap, the safest spot on the screen — same reasoning as `pages/setup.js`'s Start Match button). It reads/writes the exact same `shared/store.js` `loadSettings()`/`saveSettings()` the match screen already uses, so it's actually more reliable than the phone route, which depends on the `GET_SETTINGS` bridge documented as unverified below.

### Page-entry fade transition: tried, broke every button project-wide, reverted

A `fadeIn()` helper (`prop.ANIM`, animating a full-screen `FILL_RECT`'s `ALPHA` 255→0 over 200ms, confirmed against the official animation API docs) was added to every page as a lightweight entry transition. Reported result: buttons stopped working on *every* page, not just where they'd overlap — tapping anything did nothing. The likely cause: animating `ALPHA` to 0 makes a widget invisible but doesn't destroy it or remove it from hit-testing, and it has no click listener of its own, so as a full-screen widget created last (topmost), it silently swallowed every touch on the whole screen, forever, once created — regardless of the alpha value. This directly contradicted the assumption the hit-zone fixes elsewhere in this project relied on (that topmost widgets without a listener let touches fall through), which turned out to only reliably hold for the *enlarged hit-zones themselves* (which do have listeners) — not for an inert overlay with none. Given the severity (total interaction loss) and no way to test the fix live before shipping again, `fadeIn()` and `shared/transition.js` were removed outright rather than risk a cleverer variant blindly. If revisited, it would need explicit widget deletion after the animation completes (`anim_complete_func` is a documented callback for this) verified hands-on before landing again.

### `push()` to a page already on the stack duplicates it — use `home()`/`back()` instead

Reported as "overlap of boxes" on the home screen. The actual bug: `pages/index.js`'s swipe-down-to-home gesture called `push({ url: 'pages/home' })`, which — like every `push()` — adds a *new* page instance to the navigation stack rather than returning to the existing one. Round-trip a few times (home → new match → home → ...) during normal use or testing and you accumulate several stacked home page instances, each rendering its own identical set of cards at the same coordinates — which is exactly what "overlapping boxes" looks like. `@zos/router` has `push`/`back`/`replace`/`home` (confirmed from the official routing guide): `back()` pops to the previous page (already used correctly by every "back" gesture in this project), and `home()` clears the stack straight back to the root page, which is what "go home" actually means here. Fixed by swapping that one `push()` for `home()`. If this doesn't fully clear up after updating, fully closing and relaunching the mini-program (not just navigating within it) discards any stale stack that built up under the old buggy build.

The Settings card's own hit-zone had a related, smaller version of the same class of bug: it was sized to start at y=176/196, which crept a few pixels into the top card's own 96-192 range — since the Settings hit-zone is created after (topmost), it would silently steal taps meant for "New Match" in that sliver. Fixed by keeping it strictly inside the 192-288 gap between the two cards (`pages/home.js`'s `settingsCard`/hit-zone now sit at y=212/198 respectively), and enlarged it (240×56 visible card, 320×84 hit-zone) per feedback that it read as too small.

### `pages/settings.js` rework: bigger rows, fewer widgets, an actual Back button

Three separate reports, one redesign: the toggle rows were hard to press, the page felt slow to interact with, and there was no way back once you'd gone in. The old layout paired each toggle button (44px tall) with its own static category label above it ("Deuce rule" as a separate `TEXT` row) — 13 widgets total for 4 settings. Folding the category into the button's own label ("Deuce: Golden Point" instead of a label reading "Deuce rule" plus a button reading "Golden Point") cut that to 6 widgets and freed enough vertical space to grow the buttons to 60px with real 18px gaps between rows instead of packing them edge to edge — addressing both the "too small" complaint and, by cutting more than half the widget count on the page, whatever was contributing to it feeling slow (fewer widgets to lay out and hit-test per interaction). Separately: `pages/settings.js` only ever had a swipe-left gesture to leave, same convention as every other secondary page, but with zero on-screen indication that swiping does anything — reported as simply not being able to get back. Added an explicit `< Back` button (wired to the same `back()`) as a discoverable, reliable fallback; the gesture still works too.

### Second round: home menu made dynamic (Resume *and* New, not one hiding the other) and Settings turned into segmented controls

Follow-up feedback after the above: Settings still read as smaller than the other home-screen options (true — it was a 240×56 card next to two 320×96 halves), there was no way to start a brand new match while one was in progress (the single top card just said "Resume Match" and swallowed "New Match" entirely), and the settings toggles didn't make clear *which* option was currently active (a button just showing "Deuce: Golden Point" doesn't visually distinguish "this is the selected state" from "tap this text to change it").

`pages/home.js` is now a dynamic, generic menu builder: an `items` array (3 entries normally, 4 whenever a match is in progress — Resume Match and New Match both present) is laid out into evenly-sized rows computed from `items.length`, so Settings is mechanically guaranteed to be the same size as everything else, whatever the count. "New Match" while a match is active just pushes to `pages/setup.js` as normal; starting that match overwrites the old active one via the existing `saveActiveMatch()`, no special-case logic needed. Row-count-dependent sizing was verified against the round-safe chord-width formula for both the 3- and 4-item cases before shipping, not just eyeballed.

`pages/settings.js`'s three binary toggles (deuce rule, third-set format, theme) became segmented controls: both options sit side by side, permanently visible, and the active one is filled with the accent color (dark text) while the inactive one stays dim — so selection state is a color you see, not text you have to read. Accent color itself became 5 tappable swatches in its actual color, with a white ring drawn around whichever is currently selected (a second, larger `FILL_RECT` behind the color swatch, `0xffffff` when active and matching the background otherwise) — the same "state as a visible ring" idea iOS/Android color pickers use.

If "the app feels slow" persists on a *different* screen after this, it'd help to know exactly which one and what "slow" means there — a delay before the vibration/haptic fires, a delay before the number on screen updates, or something else — since those point at different parts of the code.

### Third round: an actual win screen, a real choice for who serves first, and a highlighted serve side

Three more: a text banner change for "match over" wasn't impactful enough for actually winning, the "First serve" toggle in `pages/setup.js` didn't read as a real choice (same underlying issue the settings toggles had — a single button whose current state you have to read rather than see), and the serving team's name changing color wasn't a strong enough highlight during play.

`pages/index.js` now has `showWinOverlay()`: once the match is decided, a full-screen `FILL_RECT` in the winning team's own color replaces the scoring UI entirely, with the winner's name, a large "WINS!", the final set score, and match duration — text color picked automatically via the new `contrastText()` helper (perceptual luminance, not just "always black" or "always white", since the 5 accent colors range from very bright amber to darker purple). It's created once, guarded by a `winShown` flag, only at the moment the match actually ends — not as a permanently-present hidden widget, after the `fadeIn()` incident showed what happens when a full-screen overlay lingers unnecessarily. Swipe gestures are page-level (not tied to a specific widget), so navigating away from the win screen still works.

`pages/setup.js`'s "First serve" toggle became a segmented control (same pattern as the settings rework above): both teams shown side by side, and the selected one is filled with *that team's own* chosen color rather than a generic accent — reinforcing the color-coding already established elsewhere instead of introducing a new one.

The serving-team highlight during play needed to be more than a name-color change, but placing an indicator "next to" the name isn't reliable when the name is center-aligned text of unknown rendered width. Instead, `tintBackground()` gained a `boost` parameter: the serving team's entire half is now visibly brighter than the other (mix factor 0.22→0.36 dark theme, 0.35→0.52 light theme), which doesn't depend on knowing where any particular piece of text ends.

### Fourth round: which box (left/right) to serve from

Team-color highlighting made it obvious *who* serves but not *which side of the court* — a real padel/tennis rule (serve from the right/deuce court when points played so far are even, left/ad court when odd) that neither the engine nor the UI tracked at all. Added `getServeBoxSide(match)` to `shared/engine.js`: one parity check (`(pointCounts.team_a + pointCounts.team_b) % 2`, or `tiebreakPoints` during a tiebreak) covers both regular games and tiebreaks with the same formula — 0-0/15-15/30-30/40-40 are all "even" → right (which is exactly the real deuce-court rule), and the tiebreak's documented "point 1 right, then left-then-right" pattern turns out to be the identical parity rule applied to points played so far, not a separate case. Tested directly (`test/engine.test.js`) rather than trusted by inspection. One deliberate simplification, noted in the code: FIP rules let the *receiving* team choose their box once a game reaches golden point, overriding the parity convention — this is treated as a default suggestion, not enforced, since modeling an interactive per-point receiver choice for one specific score state wasn't judged worth the added complexity.

Showing it needed a spot, and the gap between the name row and the points number turned out to be only ~14px — not enough for a new legible text row without redoing the whole layout's vertical budget. Simpler: appended into the name text that's already there and already highlighted for the server (`"Matteo/Marco (Right)"`), rather than adding a new widget.

### Choosing who serves first

`shared/engine.js`'s serve rotation was previously hardcoded to always start with `team_a` (`gamesCompletedInMatch % 4`, base case 0). `createMatch({ ..., startingServer })` now accepts `TEAM_A`/`TEAM_B` and stores a `startingServerSlot` offset (0 or 1) in `match.current`, added into the rotation calculation in `getServerSlot()` — the A1→B1→A2→B2 order itself is unchanged, it just starts from a different point in that cycle. `pages/setup.js` exposes this as a "First serve: ..." toggle button; tested in `test/engine.test.js`.

## Known limitations / things to verify against the current SDK

- The `this.request(...)` call in `pages/index.js` (`syncSettingsFromPhone`) and `this.settingsStorage` in `app-side/index.js` are this session's best-confirmed reading of the Zepp OS docs for bridging phone settings to the watch, but I could not find a fully worked example pinning down the exact device-side receive API. Both are wrapped defensively — if the API differs on your SDK version, the watch just keeps using its own local defaults instead of crashing.
- `pages/setup.js`'s `createKeyboard`/`inputType.CHAR` usage, and `pages/index.js`'s `BUTTON` widgets for +/-/End Match, are based on the official API docs/confirmed component shapes but haven't been exercised on the real device yet in this exact combination (only `zeus build` succeeding) — worth confirming the keyboard opens correctly and the small 54px round buttons are comfortable to tap.
- Player name entry is one combined `Name1/Name2` text field per team (split on `/`), not four separate fields — a deliberate scope cut for a small round screen; a single name with no `/` gets duplicated into both `players[0]`/`players[1]` internally.
- Only Active Max is targeted (see above). The layout assumes a square ~480×480 canvas and will letterbox on non-square screens if you add rectangular devices (GTS/Bip) back.
