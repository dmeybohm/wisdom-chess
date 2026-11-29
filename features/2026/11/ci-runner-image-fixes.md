# CI fixes for the November 2026 runner images

## Motivation

GitHub moved `ubuntu-latest` to Ubuntu 26.04 and `windows-latest` to
`windows-2025-vs2026`, and two jobs started failing on every branch:

- `sanitizers` (Clang): GCC 15's libstdc++ makes `<ciso646>` emit a
  `#warning` in C++20, and doctest 2.4.12 includes it under Clang, so
  `-Werror` fails every test file.
- The Windows build: MSVC 14.52 adds C4864 ("expected 'template' keyword
  before dependent template name"), which fires in the code Qt 6.9.3
  generates for the QML cache, and `/WX` makes it an error.

## Design

- doctest goes to v2.5.3. Since v2.5.0 it includes `<version>` instead
  of `<ciso646>` for C++17 and later.
- `WisdomChessQml` disables C4864 next to C4702, which it already
  disables for the same generated code. Pinning `windows-2022` would
  only postpone it.
- doctest 2.5.3 suppresses C5285 itself, so the `/wd5285` workarounds in
  the test targets are likely redundant; they are left for a separate
  change.

## Implementation Progress

### Session #1

- Bumped doctest and disabled C4864. All targets build with
  `WISDOM_CHESS_WERROR` under GCC 13 and Clang 18, and the fast tests
  pass. The 26.04 and MSVC 14.52 failures cannot be reproduced locally,
  so CI confirms them.
