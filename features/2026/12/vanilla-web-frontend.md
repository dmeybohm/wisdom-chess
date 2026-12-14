# A web frontend without React

## Motivation

The React frontend uses little of React. The engine owns the game state,
the view re-reads a snapshot after each change, and the only state the
view keeps is the selected square, the promotion dialog's square and
which dialog is open. `react-dnd` over the HTML5 backend cannot drag by
touch, so a finger has to tap two squares.

`pointer-drag-prototype.md` tried the part most likely to behave
differently, drag and drop, on pointer events with no framework, and it
worked by mouse and by touch. This branch builds the whole frontend that
way in `src/wisdom-chess/ui/web`, so that `src/wisdom-chess/ui/react` can
be deleted afterwards.

## Goals

- The same game as the React frontend: board, menu, status bar, the New
  Game, Settings, About and draw dialogs, pawn promotion, the service
  worker and the manifest.
- A piece drags by mouse, pen and touch.
- No runtime dependency. Vite, TypeScript, Vitest, jsdom and Prettier
  are the development dependencies.
- Nothing under `ui/web` reads a file under `ui/react`. The prototype's
  demo page borrows its stylesheets and piece images by relative path,
  and that ends here.
- When this branch merges, the deployed site is this frontend, and
  deleting `ui/react` is a change that only removes and renames.

Not goals: a new look, new features, or a change to the WebIDL
interface (`ui/wasm/wisdom-chess.idl`) or to `WebGame`.

## Design

### Package layout

```
ui/web/
  index.html                  icons, manifest, the loader script
  public/                     icons, manifest, _headers, robots.txt, sw.js
  scripts/generate-wasm-types.mjs
  src/
    main.ts                   the page's hooks for the loader, service worker
    app.ts                    the controller: state, engine calls, render
    reducer.ts                the view's state, as in the React frontend
    board.ts                  squares, pieces, the promotion dialog
    drag.ts                   from the prototype
    promotion_dialog.ts
    status_bar.ts
    top_menu.ts
    modal.ts                  the overlay and the frame of a dialog
    settings_modal.ts
    draw_dialog.ts
    about_modal.ts
    throttle.ts
    lib/wisdom_chess.ts       the module's types and the page's globals
    lib/wisdom-chess-module.d.ts    generated
    test/wasm-enum-values.ts        generated
    assets/                   piece images, the menu arrow
    *.css
```

The stylesheets, images and `public/` files are copied from `ui/react`
unchanged, apart from merging the prototype's `drag.css` into
`Board.css` and dropping the rules `index.css` repeats from it.

### State and rendering

- `reducer.ts` moves over as it is, with its tests. It is a pure
  function over `EngineSnapshot` plus the selection, and nothing in it
  is React's. `lastDroppedSquare` goes: it only existed to keep a
  dropped piece from sliding, which `drag.ts` now does itself.
- `app.ts` holds the state, the current `Game`, the board's flip and
  which dialogs are open. Every handler ends in one `render()`.
- `render()` updates the DOM in place; nothing is rebuilt from a
  template.
  - A piece's element is kept by the piece's id across renders, so a
    move is a change of its square class and the `top`/`left`
    transition slides it. A captured piece's element is removed. A
    promoted pawn changes its image.
  - Classes change through `classList`, never by assigning `className`,
    so `drag.ts`'s `dragging` class survives a render in the middle of a
    drag.
  - The status bar builds its text from nodes. The engine's
    `<strong>` markers are split out as the React frontend does, and no
    engine text reaches `innerHTML`.
- Each dialog is a function that builds its element once when it opens
  and is removed when it closes. The settings dialog keeps its own
  working copy of the settings until Apply. The draw dialog is derived
  from the state after each sync, as now, with the list of draws already
  answered in this game.
- The game pauses while New Game, Settings or About is open, and not for
  a draw dialog, as now.

### Board input

`drag.ts` is the prototype's, with two changes:

- A square carries `data-square` as a piece does, and a press takes its
  square from the element pressed, not from the board's rectangle. The
  rectangle is still what finds the square under a dragged piece. A
  click then needs no layout, which is what jsdom lacks.
- A press on a board descendant with no `data-square` is ignored. The
  promotion dialog is one: it is positioned as a piece and covers four
  squares.

What the callbacks do:

- `canDrag`: the piece is the side to move's and that side is a human.
- `onDrop`: make the move and return whether it was made. A drop that
  needs a promotion opens the dialog and returns false, so the pawn
  slides back until a piece is chosen.
- `onClick`: on a piece, select it, reselect, or capture, as
  `handlePieceClick` does now; on an empty square, move the selected
  piece there.
- `onDragOver`: outline the square under the piece.

### Loader and globals

`ui/wasm/wisdom-chess-load.js.in` calls `window.startReact()`. The new
page defines `window.startWisdomChess()`, and the loader calls whichever
exists until `ui/react` is gone. `receiveWorkerMessage` and
`setReceiveWorkerMessageCallback` keep their names, since the C++ side
calls them. `ReactWindow` becomes part of `WisdomWindow`.

### Tests

- `drag.test.ts` from the prototype, updated for the two changes above.
- `reducer.test.ts` moves over.
- `App.test.tsx`, `StatusBar.test.tsx` and `TopMenu.test.tsx` are ported
  case for case onto plain DOM queries and a small `press()` helper that
  sends the pointer and click events, without Testing Library.
- `Square.test.tsx` is not ported: its cases are about `react-dnd`, and
  `drag.test.ts` covers the same ground.
- New cases: a drag makes a move through the app, a drop that needs a
  promotion opens the dialog, a render during a drag keeps the
  `dragging` class, a press on the promotion dialog does not reach the
  board.

### Deployed-page smoke test

The Vitest suites run against test doubles of the module, and
`verify-deployment.sh` checks that files exist and how they are named.
Neither notices a page that stays blank because the module, the loader
or the start hook failed, and this branch changes the last two.

`ui/web/scripts/smoke-test.mjs <dir>` covers that:

- It serves the directory over HTTP on a free local port with the
  `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy`
  headers the WASM workers need. `_headers` is Netlify's format and no
  local server reads it.
- It opens the page in headless Chrome through `puppeteer-core`, a
  development dependency that drives the browser already on the machine
  (`CHROME_PATH`, else the usual locations) and downloads none.
- It waits for the board and its 32 pieces, moves e2 to e4 with real
  pointer input, and waits for the pawn on e4 and for the engine's
  reply, which shows the worker started too.
- A page error, a console error or a failed request fails it, as does a
  timeout.

`web.yml` runs it on the assembled `deploy` directory after
`verify-deployment.sh` and before the deploy steps. `npm run smoke`
runs it locally against `dist/` after `prepare-react-dist.sh`.

### Build, CI and deployment

- `ui/web/CMakeLists.txt` mirrors `ui/react`'s: `wisdom-chess-web-ui`,
  `wisdom-chess-web-ui-dev`, and a target that copies the loader, the
  hashed WASM files and `glue.js` into `ui/web/public`.
  `wisdom-chess-web` is already the WASM executable's name.
- Only one frontend installs to `share/wisdom-chess/web`, the one that
  is deployed. That is `ui/web`, so its `install()` rule is added and `ui/react`'s is removed in the same
  commit; two rules for one destination would mix the two `dist/`
  directories.
- Both frontends stay under `WISDOM_CHESS_REACT_UI` and
  `WISDOM_CHESS_REACT_BUILD_INTEGRATED` for now. Renaming the options
  touches the installer workflow and several scripts, and belongs with
  the removal.
- The deploy switches to `ui/web` in this branch, not with the removal,
  so `ui/react` is still in the tree to go back to.
- `web.yml` runs the type check, format check, tests and build for
  `ui/web`, and the deploy steps take `ui/web/dist`. The React steps
  stay until the directory is removed. `prepare-react-dist.sh` and
  `update-loader-version.sh` already take the directory as an argument.
- Dependabot watches `ui/web`.
- The QML menu's "React Version" item becomes "Web Version", with its
  test.
- `docs/building.md` and the WASM types section of `AGENTS.md` describe
  `ui/web`. The types are generated into both packages until the
  removal, and CI checks both.

## Follow-up: removing `ui/react`

Not in this branch:

- Delete `src/wisdom-chess/ui/react` and its CI steps, Dependabot entry
  and `.gitignore` lines.
- Rename `WISDOM_CHESS_REACT_UI` and
  `WISDOM_CHESS_REACT_BUILD_INTEGRATED`, `build-react-wasm.sh` and
  `prepare-react-dist.sh`.
- Drop `startReact` from the loader.

## Open questions

- Whether a drop that needs a promotion should leave the pawn on the
  promotion square under the dialog, not slide it back.

## Implementation Progress

### Session #1

- Read the prototype and the React frontend, and wrote this plan.
- Review of the plan added the single install destination and the
  deployed-page smoke test.
- Decided: the deploy switches in this branch.
- Created the branch from `pointer-drag-prototype` with `main` merged
  in. No code yet.

### Session #2

- Built `ui/web` as planned: `app.ts` keeps the state and renders in
  place, `board.ts` keeps a piece's element by its id, and each dialog
  is a function that returns its close function. Two files the layout
  above does not list: `dom.ts`, which builds elements, and
  `test/press.ts`. `lib/Pieces.ts`
  folded into `lib/wisdom_chess.ts`, whose `pieceIcon()` the promotion
  dialog shares.
- `drag.ts` takes a press's square from the element pressed and ignores
  a board descendant without one. The ported click cases and the
  promotion-dialog case fail against the prototype's press logic.
- 73 Vitest cases: the React suites ported case for case, plus the new
  board-input cases, a cancelled settings dialog, no pause for a draw
  dialog, engine text not read as markup, and the menu's document
  listener removed on `destroy()`.
- `scripts/smoke-test.mjs` passes against `dist/` in about 3 s, and
  fails within a second on a loader that calls a missing start hook.
  A touch drag and a tap-tap move on a phone-sized viewport also work.
- CMake, the loader, the install rule, `web.yml` (deploying `ui/web`,
  smoke test after verification), Dependabot, the QML "Web Version"
  item and the docs are done.
- The loader is filled in by a post-build step of `wisdom-chess-web`,
  so editing `wisdom-chess-load.js.in` did not regenerate it until the
  engine relinked. The template and `ProcessWasmFiles.cmake` are now in
  the target's `LINK_DEPENDS`, as `glue.js` already was, so an edit to
  either relinks it and the post-build step runs again.
- Not run: the QML test for the renamed menu item and the C++ linter
  (no native build in this worktree; the change is one string).


### Session #3

- A review found that a drop during the board's 850 ms flip could land on
  the wrong square: `squareAt()` divides the board's bounding rectangle,
  which is the box around the turning board. `drag.ts` now watches the
  board's own `transform` transition and, while it runs, lets a press
  click but not drag. The alternative, `document.elementsFromPoint()`,
  is right at any angle but does not exist in jsdom. Covered by unit
  tests, not a browser case: one would have to start a drag part way
  through a CSS transition.
- A second review finding: a mouse press without pointer capture (on an
  empty square, or on a piece before it drags) released off the board
  left the press stored, and `drag.ts` then ignored every later press. The
  first fix cancelled a stored press on a new press from the same
  pointer, but the next press can be a touch with another id, and ids
  are not reused reliably. Now `pointerup` and `pointercancel` are heard
  on the window, so a release anywhere ends the press, and any new
  primary press ends a stored one whose release was never reported. A
  second finger is not primary and is still ignored. Without the window
  listeners, a stored press on a movable piece started a drag on a later
  hover with no button down.
- `dom.ts`'s `h('div', props, ...children)` became one function per tag,
  `div(props, ...children)`, whose properties are optional: a first
  argument that is a string or a node is a child. It reads close to JSX
  without a compiler setting, and each function returns its element's
  own type. Only the tags in use are exported.

