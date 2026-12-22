# Joakim Moléni — Portfolio

[Open the portfolio](https://portfolio.moleni.se/?lang=en) · [På svenska](https://portfolio.moleni.se/) · Plain CV [in English](https://portfolio.moleni.se/resume-en.html) and [Swedish](https://portfolio.moleni.se/resume-sv.html) · [Interactive CV](https://portfolio.moleni.se/resume.html?lang=en)

Prefer an ordinary page? [View as web page](https://portfolio.moleni.se/clean.html?lang=en) · [Visa som webbsida](https://portfolio.moleni.se/clean.html)

Selected work: [SEB developer platform](https://portfolio.moleni.se/projects.html?lang=en#seb), [Fragsheet](https://portfolio.moleni.se/projects.html?lang=en#fragsheet) and [Cell Solar](https://portfolio.moleni.se/projects.html?lang=en#cell-solar).

The site is a personal Windows 2000-style desktop built in plain HTML, CSS and JavaScript. For an optional look at the code, see the [arcade replay](arcade/leaderboard.mjs) or the [CV request-order regression](scripts/test-resume.mjs).

## Programs

- `index.html`: a compact Windows 2000 desktop with a short introduction and four clear routes into the portfolio.
- `clean.html`: the same content as one ordinary page, for anyone who would rather skip the desktop. Send this link to a recruiter. It is generated in part, so run `npm run cv:sync` after editing the CV data, `projects.html` or the introduction in `index.html`.
- `resume.html`: a mainframe-inspired CV with three perspectives on the same career, Swedish/English, clickable terminal panels and ordinary print/PDF output.
- `resume-en.html` and `resume-sv.html`: shareable, script-free, printable CVs generated from the same public JSON.
- `about.html`: a reading journal with four illustrated chapters and a hidden loose page.
- `projects.html`: selected work and a separate personal arcade entry. The legacy fragments `#flytten` and `#kodsparet` link straight to fictional notes in the technical archive.
- `contact.html`: a Lunarstorm-inspired profile, using the personal nickname `exposure_` and three pixel skies.
- Start → Program: a completely silent Winamp toy, a local mIRC bot and a temporary editable Notepad. They do not connect to chat servers or load music.

Winamp has a scrollable 16-track nostalgia playlist spanning dance, nu metal and classic rock, starting with Freestyler, Wait and Bleed, Detroit Rock City, 9 PM and Black Dog. Titles and a visual playback clock are the whole demo; there are no audio files. Selecting a playlist track starts its clock; Play/Pause, Stop, seeking and compact mode share the same playback state. Try `/whois exposure_` for the local nickname entry. There are also a few Easter eggs: `/join #exposure_` opens a hidden local channel (return with `/join #lobby`); slapping the bot three times costs you the trout for the current chat session; and `how much is the fish?` selects Scooter in Winamp. `/np` reports that selection, and `/winamp` opens the player. The hidden channel's delayed greeting is cancelled when leaving, minimizing or closing it. Track 7 appears as `Track07.mp3`; selecting it reveals a Spårinformation disclosure with Unknown artist/album, Other genre and a comment pointing to the hidden channel.

All five main programs share the same desktop shortcuts, Start menu, taskbar, theme control, language switch and system dialog. Theme and extras live in Start. The CV toolbar has the print control. Each main program has its own URL. Ordinary links and browser history keep navigation predictable; closing a program returns to the desktop. The original homepage anchor IDs and resume variant URLs remain valid. The home overview and personal pages remain readable without JavaScript.

The light/dark preference applies to reading surfaces, controls and open mIRC/Notepad windows, and syncs between open tabs. The Start menu keeps a stable label with a visible checkmark for dark mode. Winamp retains its own skin.

Start opens with a short slide; its Programs submenu opens to the side when the screen has room, and inline on smaller screens. Program windows remain non-modal, with a distinct active titlebar. mIRC can be minimized to the taskbar without losing its draft or chat history. Opening animations respect reduced-motion preferences.

The portfolio opens in Swedish for new visitors. The SV / EN control beside the clock changes the current page in place. A shared link with `?lang=en` opens in English, including when local storage is unavailable. Personal copy is translated where it is authored, with the Swedish HTML as the no-script version. Keep both versions in sync and check that the English reads naturally aloud. Its command line stays visible below the panel title; using it is optional, and all sections also have ordinary clickable controls. F1 opens help beside the field, and the function-key row sits below the panel content. CV shortcuts remain available when mIRC is minimized or focus has returned from an extra window to the CV; they stay inactive inside extra windows and while a modal system dialog is open.

The full profile opens first; mainframe and web/backend views adjust emphasis while retaining earlier experience. Existing focus URLs remain valid.

The overview uses `assets/data/resume-data.json` directly. Two specialist profiles override selected fields and jobs. Project links open the matching employer in the CV. Run `npm run cv:sync` after changing base data to refresh the printable bilingual HTML fallback. Validation checks that it is current. Public copy describes general bank responsibilities, not internal assignments, environments or unverified project/adoption figures. Earlier career entries cover sales, business development, customer websites, production and logistics. The personal narrative is deliberately selective: employers remain in CV and project headings, while private anecdotes and explanations of the interface references stay out of the page copy.

Spökvarvet opens from its illustrated sleeve on the desktop. Steering works with the arrow keys, A/D and the two touch buttons. Releasing the steering on asphalt for 0.6 seconds starts a smooth speed increase to 115% over the next 0.9 seconds. Small corrections spend only part of that bonus. Eight blue pads on the inside of bends add a fading boost of up to 28% for a dead-centre hit. Gravel cancels both bonuses. Running wide gradually bleeds speed. Going deeper into gravel costs more, with no time added at the finish. The last completed lap is recorded locally and becomes the ghost on the next run. Minimizing the window or leaving the tab pauses the race. After finishing, the player can use the frame as the portfolio desktop wallpaper and restore the original in Start.

Periapsis is a horizontal pixel shooter. Fly through four sectors of eight formations and intercept the flagship. In Crossfire and the Shipyard, move out of the marked lane before it lights up. The flagship switches to a wider spread at half health. Cells unlock twin lasers, prism fire, guided missiles and a paired salvo at 3, 6, 10 and 15 pickups. Collecting a cell while it still has a gold rim adds a distance bonus. Early interceptions, unbroken kill chains and a fast, clean boss fight reward repeat runs. It supports arrow keys, WASD and relative dragging. Both games and the desktop programs have taskbar buttons and are listed in Start under Öppna fönster while open or minimized. Closing a game ends that run.


## Shortcuts and secrets

- Minimise or maximise the main window from the title bar. Restore it from the taskbar. Click the Stockholm clock to browse the calendar. The city follows the local season in Stockholm, with an optional season picker and illustrated weather. No weather service or visitor location is used.
- Open tools follow you between the five pages in the same tab. Session storage carries window positions, Winamp playback, an open mIRC conversation and draft, and the Notepad text. Games stay on their own page.
- Try the red bookmark in the journal. Pick up the disk and type or tap `MOUNT` in the CV to debug a fictional COBOL counter. Try the Recycle Bin for a simulated crash. The status bar on each page links to an implementation note and source.
- Personal bests and discoveries are local to the browser. Five discoveries unlock a reversible Midnight wallpaper. With storage blocked, progress may reset on navigation. The journal link can still carry the disk to the CV.

- Click Stockholm to switch the whole desktop between day and night. Three switches summon a visitor from Periapsis. Try its hint in Winamp.
- Start → Run (Alt+K) filters the existing pages and programs. Arrow keys move through the results. Enter opens the first match or the focused button. Run only invokes local controls, never arbitrary URLs, files or shell commands.
- On a desktop, drag auxiliary windows by their title bars. Double-click the title bar to reset the position. The journal and project browser also have next and previous links below the text.
- The computer in the contact profile and Winamp's seventh track both point to the same mIRC channel. Follow its clue to the CV and try `SUBMIT`, then use `starfield.scr` in Run. Click or press Escape to return. Reduced motion keeps the star field stationary.
- The CV accepts `=1` through `=5`, `=X`, and `TSO TIME`. Up and down in the command field recall the last 20 commands for that page only.

## Programs fetched on demand

`assets/js/programs.js` lists the newer programs and fetches each one the first time it is opened. `assets/js/programs/<id>.js` calls `PortfolioPrograms.define('<id>', setup)`, and its style sheet is `assets/css/programs/<id>.css`. Raise `version` in `programs.js` when a program changes, or returning visitors keep the old file. Any `<button data-program="<id>" hidden>` in a page opens the program.

- **Assemblerbänken** assembles a subset of System/370 assembler to real object code and executes the bytes one instruction at a time. The first program ends in S0C7. [How it works and how to add an instruction](content/assembler-bench.md).
- **Kommandotolken** is a command prompt with a small file system in memory, `vim`, EBCDIC in code pages 1143 and 037, and a trail that begins in the page source.
- **Minsvep** is mine clearing in the archipelago. A solver has checked every chart, so none needs a guess.
- **Julia** is a screen saver in hand-written WebAssembly with SIMD. It can race the same picture in JavaScript. [How to change and rebuild it](content/julia-wasm.md).

`assets/js/desktop-play.js` holds the behaviour of the desktop itself: selection, the right-click menu (long press on touch), display properties and Shut down. The parts that are rarely used are fetched when needed. `assets/js/console.js` greets whoever opens the developer tools.

The record book has sixteen discoveries, defined with their hints in `assets/js/discoveries.js`. A program reports one with `PortfolioPrograms.found(key)`. All can be reached by touch. Five unlock Midnight, and the last one starts an ending.

## Arcade scores

Both games have a shared top ten. Periapsis ranks points and Spökvarvet ranks lap ticks. A player enters three initials after finishing. The server filters initials and reproduces the game from its controls before ranking a score. It keeps just the ranked entries. The local preview uses Node 24+ and stores the two boards in `.local/arcade.sqlite`. Set `ARCADE_SCORE_DB=:memory:` for a disposable preview.

Production uses the Cloudflare Worker `moleni-arkad.jcrooge.workers.dev` with the D1 database `moleni-arkad-scores` bound as `DB`. Season 2 uses `/api/scores/v2/space` and `/api/scores/v2/rally`. Each has its own top ten, separate from the original `/api/scores/space` and `/api/scores/rally` boards. The Worker accepts old tabs with the original engines. Local preview serves the old boards read-only. Ghosts and local bests also use season-specific keys. The initial deployment bundle and schema are on the `arkad-deploy` branch under `cloudflare-deploy/`. When the game rules change, rebuild the server with the matching engines and deploy the Worker alongside the client.

Build the single Worker module from the project root using the original season's pinned engines. Deploy it with the existing DB binding before publishing the new client. No schema change is needed.

```sh
legacy=$(mktemp -d)
for engine in rally-engine.js periapsis-engine.js; do
  git show "3f4e4bdb542107372852aa7503a39810c5b940ef:assets/js/$engine" > "$legacy/$engine"
done
node scripts/build-arcade-worker.mjs "$legacy" > "$legacy/worker.mjs"
node --check "$legacy/worker.mjs"
```

## Preview and validate

```sh
npm run dev
npm run validate
npm test
```

Preview: `http://127.0.0.1:4173`. Validation covers local links/assets, duplicate IDs and fragment targets (including links between pages), canonical URLs, shared desktop structure and navigation, JavaScript syntax, resume data and the silent-player requirement. The native Node regression tests cover CV loading failures, retries, competing requests, language changes, history, focus restoration, terminal keyboard behaviour, printing during loading, theme changes between tabs, project/journal history through taskbar anchors, and restoring the latest local note. Controllable-clock tests also cover Winamp playback, pause/resume, seeking, playlist selection, stopping and compact mode, plus Stockholm minute boundaries and page restoration. They test state through UI events; real browser checks cover layout and focus. All tooling uses Node's standard library only.

GitHub Actions runs validation and tests on Node.js 24 for pushes and pull requests. No dependency installation is needed. The workflow reports check results; it does not deploy the site or configure branch protection.

Production is GitHub Pages from `main`, at `https://portfolio.moleni.se/`. No hosting or DNS change is required.

## Visual references

Keep interface changes tied to the task and the identity of each program. Give colour a consistent meaning and keep labels, type and icons readable. Use effects for meaningful feedback. Check rendered spacing, keyboard focus, touch targets and empty or unavailable states at both mobile and desktop widths.

The interface artwork is drawn in HTML, CSS and SVG. About uses a journal with chapters; Projects uses a compact FPS-style selector with a flow preview for each project. Contact has a persistent profile, content tabs and a separate mIRC launcher. Their page-specific styles live in `about-world.css`, `projects-world.css` and `contact-world.css`. All three use ordinary fragment links enhanced into panels; the content remains readable without JavaScript.

These references record the original desktop and game-specific direction; their images are not bundled:

- [Windows 2000 Professional, GUIdebook](https://guidebookgallery.org/screenshots/win2000pro/)
- [Original Counter-Strike WON menus by version](https://steamcommunity.com/sharedfiles/filedetails/?id=3359467114)
- [World of Warcraft's original quest log, 2004 screenshot](https://www.mobygames.com/game/15620/world-of-warcraft/screenshots/windows/91220/)
- [Lunarstorm, Internetmuseum](https://internetmuseum.se/utstallningar/sociala-medier/lunarstorm/)

The [feel review](content/portfolio-feel-review.md) records the later reference comparison, refinements and browser checks, including Winamp, mIRC and ISPF. The [polish review](content/portfolio-polish-review.md) records the subsequent content, navigation and responsive-layout pass.

## Link preview image

The desktop pages share `assets/images/og-desktop-20261222.png` and the web view uses `assets/images/og-web-20261222.png` (both 1200 × 630). They are screenshots of `index.html` and the opening of `clean.html` at that window size. Give a replacement a new filename and update its page references to avoid stale previews. The older `og-card-*.png` files stay for links that were shared before.
