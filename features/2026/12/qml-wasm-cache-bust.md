# Cache-bust the QML WASM file

## Problem

The QML page loads `WisdomChessQml.wasm` by its plain name, and Netlify
serves it with `max-age=86400`. A browser that has the old file keeps it
for up to a day after a deploy, so the "React Version" menu item was still
showing after the rename to "Web Version" went live.
`ProcessQmlWasmFiles.cmake` already computed `QML_WASM_HASH`, but the page
did not use it.

## Plan

Qt's `qtLoad()` chains a `locateFile` from its config, so the page passes
one that adds `?v=@QML_WASM_HASH@` to the WASM's name, as the two scripts
already have. The pthread workers get the compiled module from the main
thread, so they do not fetch the file again.

## Service worker cache header

The web frontend's `_headers` asked for `no-cache` on `sw.js`, but
Netlify served it, the loader and every other root JS file with a
one-year `immutable` header. Netlify does not take the dots in
`/*.*.js` literally, so the rule for hashed files matched them all.
The rules now name the hashed files by prefix: Vite's `/assets/*` and the
engine's `/wisdom-chess-web.*`.

## Implementation Progress

### Session #1

- `index.html.in` passes `locateFile` to `qtLoad()`.
- Checked against the deployed QML build served locally with the edited
  page: the WASM was requested as `WisdomChessQml.wasm?v=<hash>` and the
  app finished loading.
- `_headers` caches `/assets/*` and `/wisdom-chess-web.*` for a year in
  place of `/*.*.js` and `/*.*.wasm`.
