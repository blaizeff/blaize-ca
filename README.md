# blaize.ca

One contact page, in English and French. A name in stone with a flame on its i: scroll, and the camera flies through the flame, past the stars, to the contact form.

Under the flight lies a plain page. It is written out by the build, complete with all its text, links and the form, and it works without JavaScript, without WebGL and with reduced motion. The scene is loaded after it.

## Run it

Node 22.19 or later.

```sh
cd nextjs-docker
npm install
npm run dev
```

| Command                | What it does                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `npm run build`        | the production build                                                                                                |
| `npm start`            | runs it the way Cloudflare does, with the form                                                                      |
| `npm test`             | Playwright against that build, in Chrome, WebKit and Firefox (once before: `npx playwright install webkit firefox`) |
| `npm run lint`         | ESLint                                                                                                              |
| `npm run type-check`   | TypeScript                                                                                                          |
| `npm run share-images` | takes the pictures that other sites show with a link, again from that build                                         |

The first `dev` or `build` fetches the typeface Clash Grotesk from Fontshare. Its licence allows this site to use it but not to pass it on, so it isn't in the repository.

## Configure it

The form sends its messages as emails through [Resend](https://resend.com). `nextjs-docker/.env.example` lists the variables. As long as they aren't set nothing is sent, and the page says so and offers the visitor's own mail program with the message in it. To send through another service, change `worker/email.ts`.

On Cloudflare they belong to the Worker `blaize-ca`: Settings, Variables and Secrets, all three as secrets, because every deployment removes plain text variables that are not in `wrangler.jsonc`.

### The sounds

There are two versions of the sounds. The free one is in the repository, in `nextjs-docker/sound/free`, and a build uses it by itself. The one that was chosen for the site has a few sounds that may be heard here but not passed on. So it isn't in this public repository, and the build has to be told where it is:

1. Take the three files of that version: `ember.json` and the two `.m4a` files it names. Put them side by side in one folder on a web server, under an https address that nobody can guess.
2. On Cloudflare open the Worker `blaize-ca`, Settings, Build, Build variables and secrets, and add a secret with the name `SOUND_SOURCE`. Its value is the address of `ember.json`.
3. Push to `main`, or run the last build again.

The build log then says "Sounds: the ones SOUND_SOURCE leads to". If the address is wrong or a file is damaged the build stops, and the site that is online stays as it is. Without the secret the site has the free sounds.

On your own machine put `SOUND_SOURCE` in `nextjs-docker/.env.local`. There it can also be the path of `ember.json`.

## How it is laid out

Everything is in `nextjs-docker`.

| Folder       | What is in it                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `app`        | the two pages (`/` and `/fr`), metadata files                                                     |
| `components` | the markup, server components all but one                                                         |
| `content`    | every word and fact, in both languages                                                            |
| `page`       | what the page does in the browser with or without the scene: languages, form, copying the address |
| `scene`      | the flight, plain JavaScript modules on three.js, loaded on its own                               |
| `sound`      | the free version of the sounds                                                                    |
| `styles`     | style sheets, imported in order by `index.css`                                                    |
| `worker`     | the Cloudflare Worker that takes what the form sends: checking, limiting and sending messages     |

In `scene`, `drawing` is what there is to see, `journey` moves the camera and the pages, `stops` are the middle page and the form, `fire` is the ember and its sparks, `sound` is on unless someone has turned it off. Browsers only let it be heard after the first press, so what comes before that stays silent, and the files are fetched when everything else has come.

A few rules keep it together:

- **React renders the markup once and never touches it again.** The scene moves that same markup sixty times a second, and there is one owner of it.
- **`page/effects.ts` is the border** between page and scene. The page calls it at certain moments; without a scene the plain versions answer.
- **A shared value is written by the module that declares it.** Values that several parts write live in small objects: `page/state.ts`, `scene/runtime.js`, `scene/journey/view.js`.
- **All durations are in `page/timing.ts`,** also those of the style sheets. How scrolling answers the hand is in `scene/journey/hand.js`.
- **The marble of the name is one table,** `scene/drawing/marble/marble.json`. `scripts/draw-marble.py` draws its two pictures out of it and says what every value means.
- **The stone letters are cut beforehand,** by `scripts/cut-letters.mjs`, and the page only unpacks them. It says when to run it again and what it needs. `scripts/draw-title.py` draws the outlines for the job title.
- **What is heard when is one table,** `scene/sound/moments.js`, with the rush of the camera as well. The two files with the recordings have their fingerprints in their names, so browsers keep them for good and still get new ones at once.

## Deploy it

The site is exported as plain files. Cloudflare Workers serves them, and `worker` answers the form. Cloudflare builds and deploys every push to the `main` branch, and gives every other branch a preview address, with these settings:

- **Root directory**: `nextjs-docker`
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`

`nextjs-docker/wrangler.jsonc` describes the Worker. What it sends along with the files is in `public/_headers`, the addresses of the previous site are in `public/_redirects`, and `scripts/write-policies.mjs` gives every page its Content-Security-Policy.

## Credits

| What                                                                                                                                                | By                                                | Licence                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| [Clash Grotesk](https://www.fontshare.com/fonts/clash-grotesk)                                                                                      | Indian Type Foundry                               | ITF Free Font License, not in this repository          |
| [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk)                                                                              | The Familjen Grotesk Project Authors              | [OFL 1.1](nextjs-docker/licenses/familjen-grotesk.txt) |
| [IBM Plex Mono](https://github.com/IBM/plex)                                                                                                        | IBM                                               | [OFL 1.1](nextjs-docker/licenses/ibm-plex-mono.txt)    |
| [Phosphor Icons](https://phosphoricons.com)                                                                                                         | Phosphor Icons                                    | [MIT](nextjs-docker/licenses/phosphor-icons.txt)       |
| 18 recordings from [Freesound](https://freesound.org) and two notes from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | [their authors](nextjs-docker/licenses/sounds.md) | CC0 1.0                                                |
| [three.js](https://threejs.org)                                                                                                                     | three.js authors                                  | MIT                                                    |

The code is under the MIT licence.
