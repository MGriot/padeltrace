// View/Section/Button are globals provided by the Zepp OS Settings App
// runtime. Confirmed against real shipped templates bundled with zeus-cli
// (private-modules/zeppos-app-utils/dist/public/template) -- the previous
// version of this file used `View({children:[...]})` and a standalone
// `Text()` component, neither of which exist; real components take
// `(props, childrenArray)` as two separate positional arguments, and static
// labels go through Section's `title`/`description` props, not a Text leaf.
import { DEFAULT_SETTINGS } from '../shared/store'
import { ACCENTS } from '../shared/theme'

const ACCENT_NAMES = Object.keys(ACCENTS)
const ACCENT_LABELS = {
  amber: 'Amber', green: 'Green', blue: 'Blue', red: 'Red', purple: 'Purple',
}

AppSettingsPage({
  state: { ...DEFAULT_SETTINGS },

  build(props) {
    this.props = props
    this.state.goldenPoint = props.settingsStorage.getItem('goldenPoint', DEFAULT_SETTINGS.goldenPoint)
    this.state.thirdSetMode = props.settingsStorage.getItem('thirdSetMode', DEFAULT_SETTINGS.thirdSetMode)
    this.state.theme = props.settingsStorage.getItem('theme', DEFAULT_SETTINGS.theme)
    this.state.accentColor = props.settingsStorage.getItem('accentColor', DEFAULT_SETTINGS.accentColor)

    return View({}, [
      Section({ title: 'PadelTrace', description: 'Match rules and watch appearance' }),

      Section({ title: 'Deuce rule' }, [
        Button({
          label: this.state.goldenPoint ? 'Golden Point (no-ad)' : 'Advantage (2-point margin)',
          onClick: () => {
            const next = !this.state.goldenPoint
            this.state.goldenPoint = next
            props.settingsStorage.setItem('goldenPoint', next)
          },
        }),
      ]),

      Section({ title: 'Third set format' }, [
        Button({
          label: this.state.thirdSetMode === 'SUPER_TIEBREAK' ? 'Super Tiebreak (to 10)' : 'Full Set',
          onClick: () => {
            const next = this.state.thirdSetMode === 'SUPER_TIEBREAK' ? 'FULL_SET' : 'SUPER_TIEBREAK'
            this.state.thirdSetMode = next
            props.settingsStorage.setItem('thirdSetMode', next)
          },
        }),
      ]),

      Section({ title: 'Watch theme' }, [
        Button({
          label: this.state.theme === 'dark' ? 'Dark' : 'Light',
          onClick: () => {
            const next = this.state.theme === 'dark' ? 'light' : 'dark'
            this.state.theme = next
            props.settingsStorage.setItem('theme', next)
          },
        }),
      ]),

      Section({ title: 'Accent color', description: 'Used for the serving-team highlight' }, [
        Button({
          label: ACCENT_LABELS[this.state.accentColor] || 'Amber',
          onClick: () => {
            const i = ACCENT_NAMES.indexOf(this.state.accentColor)
            const next = ACCENT_NAMES[(i + 1) % ACCENT_NAMES.length]
            this.state.accentColor = next
            props.settingsStorage.setItem('accentColor', next)
          },
        }),
      ]),
    ])
  },
})
