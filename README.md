# asvarga.com

View here: https://asvarga.com

The site is plain HTML, CSS and a little JS in `docs/`. There is no build step
and no framework: what's committed is what's served.

- Preview: `main` (serves `docs/` at http://127.0.0.1:8000, and fast-forwards
  to GitHub every 2 seconds while it runs; `MAIN_PULL_EVERY=0 main` to stop that)
- Check: `check` (broken links, headers/footers that drifted apart, stale
  feed, sitemap or search index, missing share cards; runs before every publish and on pull requests)
- Feed, sitemap and search index: `feeds` regenerates `docs/blog/feed.xml`,
  `docs/sitemap.xml` and `docs/search.json` after adding, renaming or editing
  pages. `search.json` lets other sites search this one: every post, project
  and note with its text, plus the projects that have no page here
- Share cards: `cards` gives every project and post the title, summary and
  picture that chat apps and social sites show for its link (`og:` tags), using
  its picture from the home page's grid or the blog index. `check` fails if one
  is missing
- Dependencies: Dependabot opens weekly PRs for the GitHub Actions; the weekly
  "Update dependencies" workflow opens PRs for the cdnjs libraries the pages
  load (`bump-cdn`, also runnable by hand) and for `nix/flake.lock`
- Publish: automatic on every push to `main` (the Publish workflow pushes
  `docs/` plus the latest SatSight demo to the `gh-pages` branch). `deploy`
  re-runs it on demand, e.g. to pick up a newer SatSight build.

## Layout

| Path | What |
| --- | --- |
| `docs/index.html` | Home page |
| `docs/blog/` | Blog index; posts live at `blog/YYYY/MM/DD/<slug>/index.html` |
| `docs/<project>/` | Each project's own folder (once `docs/site/<project>/`, which now redirects) |
| `fulltilt/` | Full Tilt's level generator (`node tools/generate.mjs` writes `docs/fulltilt/levels.js`), its survey and tests (`node --test`), run from `fulltilt/` |
| `docs/site/` | Redirects from the old `/site/…` addresses; `404.html` forwards the rest |
| `docs/me/` | Redirect to `/wiki/Me/` |
| `docs/wiki/` | Notes |
| `docs/assets/style.css` | The one stylesheet (colour and font tokens, light and dark) |
| `docs/assets/site.js` | Theme toggle, heading anchors, blog tag filter |
| `docs/files/` | Images and other files linked from posts |
| `docs/404.html` | Not-found page; also forwards old MkDocs URLs |

## Writing a post

1. Copy an existing post's folder to `docs/blog/YYYY/MM/DD/<slug>/` and edit
   the title, `<meta>` description, date, tags and the `.prose` body.
2. Add it to the top of `docs/blog/index.html` (under its year) and to the
   "Recent writing" list on `docs/index.html` (keep five).
3. Give its blog-index entry a thumbnail: a ~640px-wide 3:2 image in
   `docs/files/thumbs/<slug>.jpg`.
4. Point the neighbouring posts' Older/Newer links at it.
5. Run `cards` (adds the share card, from the thumbnail) and `feeds` (updates
   the feed, sitemap and search index), then `check`. A copied post brings its
   old `og:` tags along, so delete those first.

## Adding a project

Put its page in `docs/<project>/` and a card in the grid on `docs/index.html`,
with a 640×400 picture in `docs/files/projects/`. Then run `cards`, `feeds` and
`check`. Share cards can't use SVG: if a picture is one, put a `.png` of the
same name beside it.

The playable projects share `art/arcade.css` (an identical copy in each, so don't
edit one), and each has a look of its own in its `style.css`: colour tokens on
`:root`, a display font, and a background. Rainbow Lists is a sky after rain,
Transfinite Zippers denim and brass, Transfinite Lists mountains at dusk,
Plotting on Ordinals graph paper and a boxwood ruler, Fair Chess a chess club,
Sliding Circles a Bauhaus poster, Collision Trees neon, Full Tilt Christmas.

Links that leave the site get `target="_blank" rel="noopener"`.

Div Jumper (the footer's 🐸) stands on divs up to 800px wide, images, buttons
and the footer. Add a `data-platform` attribute to make anything else a
platform, as the project cards do.

Image galleries: put `data-lightbox` on a container and clicking any image in
it opens a large popup with previous/next (see Collision Trees and 3D
Fireworks). Give an image `data-full="…"` to show a bigger file than the one
on the page.

Fonts come from Google Fonts via the `<link>` in each page's `<head>`:
Bricolage Grotesque for the big headings (`--display`), Geist for text
(`--sans`) and Geist Mono for dates, tags and code (`--mono`).

Posts that use math load KaTeX in their `<head>` (see
`blog/2026/05/02/function-with-4-fold-symmetry/`) and write `\( … \)` or
`\[ … \]`. Tags link to `/blog/#tag=<tag>`, which the blog index filters on.
