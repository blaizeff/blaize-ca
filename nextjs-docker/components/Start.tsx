import { textIn, type Language } from '@/content/site';
import { Wordmark } from './Wordmark';

export function Start({ language }: { language: Language }) {
  return (
    <section className="stop s-start asleep" id="start" aria-labelledby="h-start">
      <h1 className="sr" id="h-start" tabIndex={-1}>
        Blaize
      </h1>
      <Wordmark className="mark" viewBox="0 -1 159.42 54.34" />
      <p className="role" id="role">
        <span data-text="role">{textIn(language, 'role')}</span>{' '}
        <span className="at" data-text="at">
          {textIn(language, 'at')}
        </span>
      </p>
      <button type="button" className="fuse" id="fuse">
        <span className="mouse" data-text="goOnMouse">
          {textIn(language, 'goOnMouse')}
        </span>
        <span className="touch" data-text="goOnTouch">
          {textIn(language, 'goOnTouch')}
        </span>
      </button>
    </section>
  );
}
