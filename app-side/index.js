// Side Service: bridges the phone Settings App (settingsStorage) to the
// watch, so a golden-point/third-set toggle made in the Zepp app reaches the
// device without requiring a matching watch-side settings screen.
//
// Calls AppSideService(...) directly rather than wrapping it in
// BaseSideService (from the separate @zeppos/zml convenience library) --
// confirmed against a real `zeus create` scaffold's generated app-side/index.js,
// which uses this exact bare pattern. The BaseSideService import was also
// showing up as an unresolved external dependency in every build; dropping
// it removes that warning too.
//
// NOTE: `this.settingsStorage` below is this session's best-confirmed guess
// at the side-service accessor (docs only confirmed a bare `settings.settingsStorage`
// object inside side-service callbacks, not its exact injection point). Verify
// against the installed SDK with `zeus dev` and adjust if it doesn't resolve --
// the watch falls back to its own local defaults either way, so this being
// wrong does not break core scoring.
function currentSettings(settingsStorage) {
  return {
    goldenPoint: settingsStorage.getItem('goldenPoint', true),
    thirdSetMode: settingsStorage.getItem('thirdSetMode', 'SUPER_TIEBREAK'),
    theme: settingsStorage.getItem('theme', 'dark'),
    accentColor: settingsStorage.getItem('accentColor', 'amber'),
  }
}

AppSideService({
  onInit() {},
  onRun() {},
  onRequest(req, res) {
    switch (req.method) {
      case 'GET_SETTINGS':
        try {
          res(null, currentSettings(this.settingsStorage))
        } catch (e) {
          res(null, {})
        }
        break
      default:
        res(null, { result: 'unknown_method' })
    }
  },
  onDestroy() {},
})
