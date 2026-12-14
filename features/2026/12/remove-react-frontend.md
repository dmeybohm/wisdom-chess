# Removing the React frontend

## Motivation

`vanilla-web-frontend.md` replaced the React frontend with `ui/web`,
which the site now deploys, and left `ui/react` in the tree until the new
one had shipped. This branch is the follow-up that log lists.

## Design

- Delete `src/wisdom-chess/ui/react`, its CI steps, its Dependabot entry
  and its `.gitignore` lines.
- The loader calls `window.startWisdomChess()` only.
- Rename what still says React for the one web frontend:
  - `WISDOM_CHESS_REACT_UI` becomes `WISDOM_CHESS_WEB_UI`, and
    `WISDOM_CHESS_REACT_BUILD_INTEGRATED` becomes
    `WISDOM_CHESS_WEB_BUILD_INTEGRATED`. There is no alias for the old
    names: a cache that sets one gets CMake's warning that the variable
    was not used, and the default applies.
  - `scripts/build-react-wasm.sh` becomes `build-web-wasm.sh`, and
    `prepare-react-dist.sh` becomes `prepare-web-dist.sh`.
  - Comments and docs that say React.
- `scripts/run-engine-match.sh` builds old commits, which know only the
  old option name, so it passes both.
- Feature logs are history and keep the names they were written with.

## Implementation Progress

### Session #1

- Created the branch from `vanilla-web-frontend` at `80b2047d`.
- Removed `ui/react` and renamed the options, the two scripts and the
  wording, as designed. `prepare-web-dist.sh` now defaults to `ui/web`;
  it defaulted to `ui/react`.
- Checked: a fresh Emscripten build through `build-web-wasm.sh` with the
  new option names configures without warnings and builds `ui/web`;
  `prepare-web-dist.sh` with no directory argument prepares it; the smoke
  test passes on it; the 88 Vitest cases pass. A native configure still
  adds the `WebGame` tests under `WISDOM_CHESS_WEB_UI`, and their 16
  doctest cases and two fatal cases pass.
- Not React, but found on this branch's PR: the `android` job failed on
  429 Too Many Requests from Maven Central while Gradle fetched its
  dependencies. Both Android jobs now run `gradle/actions/setup-gradle`,
  which caches Gradle's home for every Gradle run in the job, Qt's
  wrapper included. It saves the cache from `main` only, so pull
  requests read it once `main` has run.
