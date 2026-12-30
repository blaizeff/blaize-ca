import { links, textIn, type Language } from '@/content/site';
import { limits } from '@/content/message';
import { Icon } from './Icon';

const elsewhere = { target: '_blank', rel: 'noopener' };

export function Contact({ language }: { language: Language }) {
  const t = (key: Parameters<typeof textIn>[1]) => textIn(language, key);
  return (
    <section className="stop s-contact" id="contact" aria-labelledby="h-contact">
      <form className="write" id="write" action="/api/message" method="post" noValidate>
        <h2 id="h-contact" tabIndex={-1} data-measure>
          <span className="lit" data-text="contact">
            {t('contact')}
          </span>
        </h2>
        <div className="fld msg" data-measure>
          <label htmlFor="msg" data-text="message">
            {t('message')}
          </label>
          <p className="err" id="e-msg" />
          <div className="paper">
            <textarea
              id="msg"
              name="message"
              maxLength={limits.message}
              placeholder={t('messageExample')}
              data-example="messageExample"
              aria-describedby="e-msg"
            />
            <i className="rule" id="r-msg" aria-hidden="true" />
          </div>
        </div>
        <div className="fld from" data-measure>
          <label htmlFor="from" data-text="from">
            {t('from')}
          </label>
          <p className="err" id="e-from" />
          <div className="paper">
            <input
              id="from"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={limits.email}
              placeholder={t('emailExample')}
              data-example="emailExample"
              aria-describedby="e-from"
            />
            <i className="rule" id="r-from" aria-hidden="true" />
          </div>
        </div>
        {/* People don't see this field, and its name means nothing to a browser or a password manager that fills in
            forms for them. Machines that fill in everything are caught by it: see worker/message.ts. */}
        <input
          className="trap"
          name="leave-empty"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          data-1p-ignore=""
          data-bwignore=""
          data-lpignore="true"
          data-form-type="other"
        />
        <input type="hidden" name="language" value={language} readOnly />
        <div className="sendrow" id="sendrow">
          <button type="submit" className="btn" id="send">
            <span data-text="send">{t('send')}</span>
            <Icon name="paper-plane-tilt" />
          </button>
          <p className="note" id="note" role="status" />
        </div>
      </form>
      <div className="ways" id="ways">
        <ul className="list">
          <li className="w-addr">
            <a className="lk big" id="addr" href={`mailto:${links.email}`} data-measure>
              <Icon name="envelope-simple" />
              <span translate="no">{links.email}</span>
            </a>
            <button
              type="button"
              className="tb copy"
              id="copy"
              data-label="copy"
              data-tip={t('copy')}
              aria-label={t('copy')}
              data-measure
            >
              <Icon name="copy" className="a" />
              <Icon name="check" className="b" />
            </button>
          </li>
          <li>
            <a className="lk big" id="book" href={links.book} {...elsewhere} data-measure>
              <Icon name="calendar-blank" />
              <span data-text="book">{t('book')}</span>
            </a>
          </li>
        </ul>
        <ul className="links" id="links">
          <li>
            <a className="lk" href={links.github} {...elsewhere} data-measure>
              <Icon name="github-logo" />
              <span data-text="github">{t('github')}</span>
            </a>
          </li>
          <li>
            <a className="lk" href={links.linkedin} {...elsewhere} data-measure>
              <Icon name="linkedin-logo" />
              <span data-text="linkedin">{t('linkedin')}</span>
            </a>
          </li>
        </ul>
        <p className="place" id="place" data-measure>
          <Icon name="map-pin-area" />
          <span data-text="place">{t('place')}</span>
        </p>
      </div>
    </section>
  );
}
