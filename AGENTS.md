# Working on the portfolio

Start with [the site guide](README.md), [content sources](content/README.md) and the affected page. Keep the desktop, language switch, keyboard navigation and direct links usable in both languages. Preserve the author's voice and visible style. Check the original and the requested change on narrow and wide screens.

## Choose the source

- For the CV, edit `assets/data/resume-data.json` or the appropriate override in `assets/data/variants/`. Run `npm run cv:sync` after base changes. Compare the overview, affected profile and printable fallback. Keep public claims supported.
- `clean.html` repeats text from the CV data, `projects.html` and `index.html` in generated regions. Edit the source and run `npm run cv:sync`.
- For a program in `assets/js/programs/`, start with its section in [the site guide](README.md#programs-fetched-on-demand) and raise `version` in `assets/js/programs.js`.
- For games, check the client and the separate [score service](README.md#arcade-scores) together. Changing scoring can affect validation and older seasons. A Pages release cannot update the Worker.
- A visual preview is a reference. This repository owns the Pages version. Keep experimental work separate until accepted.

## Finish

Run `npm run validate`, `npm test` and `npm run test:browser` on the same revision. Try the changed flow and a neighboring one using [the local preview](README.md#preview-and-validate). Update the guide if the editing or release path changes.

Use a pull request to `main`. Verify that the Site checks workflow passed on the latest head. A merge publishes through GitHub Pages. Before an authorized release identify the last working revision. Verify the deployment and the affected route at [the public site](https://portfolio.moleni.se/). If recovery is needed, revert only the affected change through the same checks.
