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

## Implementation Progress

### Session #1

- `index.html.in` passes `locateFile` to `qtLoad()`.
- Checked against the deployed QML build served locally with the edited
  page: the WASM was requested as `WisdomChessQml.wasm?v=<hash>` and the
  app finished loading.
