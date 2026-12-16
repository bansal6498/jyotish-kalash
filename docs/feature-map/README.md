# Jyotish Kalash — Complete Feature Map

A shareable map of every feature in the product, with its build status. It stands apart from the
app: nothing here is imported by the mobile app, admin panel or API.

| File                                     | What it is                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `index.html`                             | Interactive map: overview, feature tree, search, status filters, collapse / expand. Works on desktop and phone. |
| `features.js`                            | The feature inventory (one entry per functionality, each with its own status). Edit this to update the map.     |
| `exports/jyotish-kalash-feature-map.png` | High-resolution poster (4800 px wide).                                                                          |
| `exports/jyotish-kalash-feature-map.pdf` | Multi-page A4 landscape PDF: cover, overview, one page per main feature, notes.                                 |
| `export.mjs`                             | Rebuilds the PNG and PDF with the local Google Chrome (no packages needed).                                     |
| `assets/`                                | Logo emblem and fonts (Tiro Devanagari Hindi, Noto Sans) copied from the mobile app.                            |

## Statuses

- **Completed** — built, merged to `develop` and working.
- **In progress** — partly built, or built but not yet live / switched on.
- **Coming soon** — planned in `docs/build/` (sub-phases 1.7 – 1.12) or project notes, not built.
- **To be verified** — built, but not yet checked on a device or in the target language.

## View

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 5199 --directory docs/feature-map
```

## Update the exports

After editing `features.js` (also update `generated` and `basis` at its top):

```bash
node docs/feature-map/export.mjs
```

Set `CHROME_PATH` if Chrome is not at the default macOS location.
