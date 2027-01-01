# Client-only wall (admin#406)

Off by default. Nothing changes unless `GN_WALL=1` is set when running `scripts/wall.mjs`.
The site is static HTML served by GitHub Pages from `main`, with no build step.

`scripts/wall.mjs` (only with `GN_WALL=1`): copies the 4 client files of `../wall` into `gn-wall/` and
rewrites `index.html`, `legal.html`, `privacy.html`: removes `gn-ads.js` and `gn-paywall.js` (and any
AdSense tag) and adds `/gn-wall/standalone.js` at the end of `<body>`, the wall requests ads only after the session is known. `legal`/`privacy` are exempt from the pop-up by `standalone.js`. `gn-analytics.js` is untouched.

## Activate

```sh
cd F:\dev\geeknite\worthit
node --test test/wall.test.mjs
GN_WALL=1 node scripts/wall.mjs
git add gn-wall index.html legal.html privacy.html
git commit -m "feat: enable client-only wall (admin#406)"
git push        # deploys: Pages serves main
```

## Revert

```sh
git revert <commit-that-activated>
git push
```

Test: `node --test test/wall.test.mjs` (runs on a temp copy; never touches the repo files).
