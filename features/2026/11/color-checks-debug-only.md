# Debug-only color checks in colorIndex(), ColoredPiece::make() and pawnDirection()

## Motivation

`colorIndex()`, `ColoredPiece::make()` and `pawnDirection()` checked
with `EXPECTS` that their `Color` was White or Black, so Release builds
kept a branch in three functions the search calls constantly. Since `Color::None` was removed
(`features/2026/10/optional-color.md`), a `Color` can only be built from
its two constants; the empty value exists only inside an empty
`optional<Color>`, which `value()` already checks. Only corrupt memory, or
`*` on an empty optional in Release, can reach these functions with
anything else.

## Design

- The checks become `ASSERT`, which checks only when `Debugging` is on.
- The `color-index-without-color`, `colored-piece-without-color` and
  `pawn-direction-without-color` Fatal tests now expect the assertion
  message and are listed only when `Debugging` is on, as
  `assert-failure` is.
- The `switch` statements over `Piece` that end in `PRECONDITION_FAILED`
  stay as they are: a debug-only form would need `std::unreachable`,
  which makes a corrupt value undefined behavior instead of an abort.

## Implementation Progress

### Session #1

- Converted both checks and the two Fatal tests. The Fatal tests pass
  in a Debug build and are not listed in Release; lint is clean.

### Session #2

- Converted `pawnDirection()` and its Fatal test the same way.
