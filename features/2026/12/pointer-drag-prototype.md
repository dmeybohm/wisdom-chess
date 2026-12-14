# Pointer-event drag prototype for a vanilla web frontend

## Motivation

The React frontend uses little of React: the engine owns the game state,
and the view re-reads a snapshot after each change. Before deciding
whether to replace it with a frontend that has no framework, this
prototypes the part most likely to behave differently, drag and drop.
`react-dnd` over the HTML5 backend cannot drag by touch, so the React
frontend turns a touch drag off and makes a finger tap two squares.

## Design

- `src/wisdom-chess/ui/web` is a separate package beside `ui/react`, with
  Vite, TypeScript and Vitest and no runtime dependency.
- `src/drag.ts` handles `pointerdown`, `pointermove`, `pointerup` and
  `pointercancel` on the board element, so mouse, pen and touch take one
  path. It reports through callbacks (`canDrag`, `onDrop`, `onClick`,
  `onDragOver`) and knows nothing of the game.
- The square under the pointer comes from the board's rectangle, not
  from `elementFromPoint()`: the dragged piece is itself under the
  pointer, and arithmetic also covers a flipped board and runs in jsdom.
- The piece follows the pointer through the CSS `translate` property,
  which leaves alone the `transform` a flipped board rotates its pieces
  with.
- A press becomes a drag after 4 px by mouse or 10 px by touch; a
  shorter one is a click, reported through `onClick`, so the board needs
  no `click` listeners.
- `onDrop` returns whether the move was made. A piece that moved lands
  without the slide its `top` and `left` transition would give it; one
  that did not slides back.
- `touch-action: none` on the pieces keeps a finger from scrolling the
  page; the empty squares still scroll.
- The demo page (`src/main.ts`) has no engine: the sides alternate and a
  piece may go to any square its own side does not occupy. It borrows
  the React frontend's stylesheets and piece images by relative path.

## Implementation Progress

### Session #1

- Added the package, `drag.ts` with 17 Vitest cases, and the demo page.
- Checked the demo in headless Chromium with real mouse and emulated
  touch input: a drag, a refused drop, a drop off the board, two clicks,
  and a drag on a flipped board.
- Not done: nothing in CMake or CI builds or tests the package, and it
  has not been tried on a phone.
