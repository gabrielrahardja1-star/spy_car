import { LANGS, setLang, useLang, useStrings, type Lang } from '../../i18n/lang'
import styles from './ui.module.css'

/** Each language names itself, so it can be found whichever one is showing. */
const NAMES: Record<Lang, { short: string; full: string }> = {
  en: { short: 'EN', full: 'English' },
  id: { short: 'ID', full: 'Bahasa Indonesia' },
}

/** EN | ID switch. The choice is remembered in this browser. */
export function LanguageToggle({ className }: { className?: string }) {
  const lang = useLang()
  const s = useStrings()
  return (
    <div role="group" aria-label={s.common.language} className={`${styles.langToggle} ${className ?? ''}`.trim()}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === lang}
          aria-label={NAMES[l].full}
          title={NAMES[l].full}
          className={`${styles.langOption} ${l === lang ? styles.langActive : ''}`}
          onClick={() => setLang(l)}
        >
          {NAMES[l].short}
        </button>
      ))}
    </div>
  )
}
