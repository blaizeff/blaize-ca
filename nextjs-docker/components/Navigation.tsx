import { languages, pathOf, textIn, type Language } from '@/content/site';
import { Wordmark } from './Wordmark';

const labels: Record<Language, string> = { en: 'EN, English', fr: 'FR, Français' };

export function Navigation({ language }: { language: Language }) {
  return (
    <nav className="nav" id="nav" aria-label={textIn(language, 'site')}>
      <div className="pill" id="pill">
        <a className="home" id="home" href="#start" aria-label={textIn(language, 'home')}>
          <Wordmark className="logo" viewBox="0 0 159.42 53.34" />
        </a>
        <div className="lang" id="lang" role="group" aria-label={textIn(language, 'language')}>
          {/* The addresses are real ones. With the script running, the words change in place instead of loading a page. */}
          {languages.map((each) => (
            <a
              key={each}
              className="lg"
              data-lg={each}
              href={pathOf[each]}
              hrefLang={each}
              lang={each}
              aria-label={labels[each]}
              aria-current={each === language ? 'true' : undefined}
            >
              {each.toUpperCase()}
            </a>
          ))}
        </div>
        <a className="cta" id="cta" href="#contact">
          <b>
            <span data-text="contact">{textIn(language, 'contact')}</span>
          </b>
        </a>
      </div>
    </nav>
  );
}
