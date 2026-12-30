import { textIn, type CopyKey, type Language } from '@/content/site';
import { Icon, type IconName } from './Icon';

/* Two icons in the corner. What a press does is their name, and a tooltip under them. They come with the scene. */
export function Tools({ language }: { language: Language }) {
  const tool = (id: string, label: CopyKey, icon: IconName, other: IconName) => (
    <button
      type="button"
      className="tb tool"
      id={id}
      data-label={label}
      data-tip={textIn(language, label)}
      aria-label={textIn(language, label)}
      hidden
    >
      <Icon name={icon} className="a" />
      <Icon name={other} className="b" />
    </button>
  );
  return (
    <header className="tools" id="tools">
      {tool('mode', 'textVersion', 'read-cv-logo', 'cube')}
      {tool('snd', 'mute', 'speaker-high', 'speaker-slash')}
    </header>
  );
}
