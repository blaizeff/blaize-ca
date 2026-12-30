import { Fragment } from 'react';
import { howIn, nameIn, names, textIn, type Language } from '@/content/site';
import { Icon } from './Icon';

export function Work({ language }: { language: Language }) {
  return (
    <section className="stop s-work" id="work" aria-labelledby="h-work">
      <div className="say">
        <h2 id="h-work" tabIndex={-1} data-text="statement">
          {textIn(language, 'statement')}
        </h2>
        <p className="how" id="how">
          {howIn(language).map((part, i) =>
            i % 2 ? (
              <span key={part} className="ph lit">
                {part}
              </span>
            ) : (
              part
            ),
          )}
        </p>
        <div className="ask">
          <p className="invite" id="invite" data-text="invite">
            {textIn(language, 'invite')}
          </p>
          <a className="btn ready" id="talk" href="#contact">
            <span data-text="contactMe">{textIn(language, 'contactMe')}</span>
            <Icon name="arrow-right" />
          </a>
        </div>
        {/* The names behind the four phrases, for whoever cannot see them light up as stars. */}
        <p className="behind" id="behind">
          {names.map((name, i) => (
            <Fragment key={name}>
              {i > 0 && ', '}
              <span id={`n${i}`}>{nameIn(language, name)}</span>
            </Fragment>
          ))}
        </p>
      </div>
    </section>
  );
}
