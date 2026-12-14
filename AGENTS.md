# Agent Instructions for Wisdom Chess

## Git

Work on a feature branch. If `main` is checked out, ask which feature
branch to switch to before starting.

Commit after each significant step, with a `Co-Authored-By` annotation.
Amending the previous commit is fine; to undo anything older, prefer a new
commit over a rebase.

Keep pull request descriptions short: the title, a summary of a sentence or
two, and optionally a bulleted list of the essential items, one line each.
Leave the details to the feature log and link to it.

## Feature log

Plans and design rationale live in `features/$year/$month/$branch.md`.
Record implementation status there too, under an "Implementation Progress"
heading with "Session #N" subsections, rather than in markdown files
elsewhere. There is no index to update. Consult `features/` when the code
does not make clear why something was done the way it was.

## Code style

The layout, naming and the style linter that enforces them are in
`docs/coding-style.md`. Run `cmake --build build --target lint` before
committing C++. The conventions below are about what the code does.

- Everything is in the `wisdom::` namespace.
- `[[nodiscard]]` on factory functions and getters.
- Conversions go through `lib/cast.hpp`. A conversion
  that can lose a value has two forms: a checked form that terminates,
  and a `_debug` form that terminates but checks only when `Debugging` is
  on, like `ASSERT`, so not in Release or RelWithDebInfo:
  - `narrow` and `narrow_debug` for a value that may not fit the target
    type.
  - `to_unsigned` and `to_unsigned_debug` for a nonnegative signed value, such as an array index, into an unsigned
    type at least as wide.
  - `widen` for a type that holds every value of the source, which
    cannot fail: a signed source needs a signed target, and the target
    may be the same width when the signedness matches, so `int32_t` to
    `int` works wherever `int` has 32 bits.
  - `truncate` discards an unsigned value's high bits on purpose.
  - `to_underlying` converts an enum to its underlying type, as C++23's
    `std::to_underlying` does.
  - `to_int` and `to_uint` convert an enum to a signed or unsigned type,
    `int` and `unsigned` by default, through `widen`. They also take a
    class with an explicit, `noexcept` conversion operator template, as
    `ColoredPiece` and `CastlingEligibility` have. A template for
    unsigned types also matches `bool`: give such a class its own
    `explicit operator bool`, or `if (x)` would use the template.
  - `to_enum` and `to_enum_debug` convert an integer to an enum, checking
    that it fits the enum's underlying type.
  - `to_double` converts a number to `double`, unchecked.
  - `to_bool` converts to `bool`, including through an explicit
    `operator bool`, which must be `noexcept`.
- Text from outside the program (a FEN string, a move, a coordinate) goes
  through a parser that returns `optional` or `expected<T, ParseError>`
  (`lib/expected.hpp`): `Game::tryCreateGameFromFen()`,
  `FenParser::parse()`, `parseMove()`, `parseCoord()`, `parseInt()`.
  The forms without one (`createGameFromFen()`, `toMove()`,
  `toCoord()`) are for strings the program wrote, such as literals,
  and treat a bad one as a precondition failure. Name a new pair the
  same way: `parseX()` for outside text, `toX()` for the program's own.
- `EXPECTS( cond )` / `ENSURES( cond )` (`lib/error.hpp`) check a
  function's contract and abort when it is broken, so they suit `noexcept`
  functions too. See `features/2026/10/exception-removal.md`.
  `PRECONDITION_FAILED( "a piece type" )` is the same report for a case
  that is never valid, such as an enum's `default:`.
  `ASSERT( cond )` replaces `assert()`: it aborts
  only when `Debugging` is on, and otherwise the condition is not
  evaluated. The macros quote the condition in the failure message, so
  the functions under them (`expects()`, ...) are not called directly.
- Report through `logEmergency()` (`lib/logger.hpp`) before
  terminating, never raw `std::cerr`. Every `Logger` function is
  `noexcept`, so any context can log; a logger that cannot deliver a
  message terminates the process. Every `Logger` implements
  `emergency()` without buffering, and every frontend's `main()` starts by
  calling `setEmergencyLogger()` and `installEmergencyTerminateHandler()`.
  See `features/2026/10/logger-noexcept.md`.
- Qt is not exception-safe, so no exception may enter it. Every
  function Qt calls in the QML frontend is `noexcept`: slots,
  `Q_INVOKABLE`s, property accessors, model overrides, singleton
  `create()` functions and lambdas given to `connect`, so an exception
  that escapes one ends the process through the emergency terminate
  handler instead. See `features/2026/09/qt-exception-safety.md` and
  `features/2026/10/remove-guarded.md`.
- Create a `Game` through its factory functions (`createStandardGame`,
  `createGameFromFen`, ...); its constructors are private. Other classes
  keep plain constructors.
- Frontends (console, QML, WASM/web) observe the game through
  `GameStatusUpdate`; a change to the `Game` API has to reach all of them.
  A frontend sees the engine only through `Game` and the value types: the
  linter's `engine-include` rule lists the engine headers it may include,
  and for anything else it asks the `Game` (`pieceAt()`, `isLegalMove()`,
  `getLegalMoves()`, `isInCheck()`, `getMoveHistory()`, `toFenString()`,
  `boardAsString()`). `getBoard()` and `getHistory()` are for the search
  and the tests. See `features/2026/10/engine-surface.md`.
- A `Game` decides its own draws (`DrawArbiter::GameEngine`) unless the
  caller does, as UCI's GUI does (`DrawArbiter::External`), and then the
  caller names the `DrawLimits`. The search knows neither arbiter:
  `Game::getDrawLimits()` gives it the limits to apply, and nothing
  defaults them. See `features/2026/10/draw-arbiter.md`.
- Raw pointers never own; ownership is `unique_ptr` or `shared_ptr`.
  Spell a non-owning pointer by its nullability (`lib/ptr.hpp`):
  `nonnull<Type>` or `nullable<Type>`, which cannot be dereferenced: test
  it, then take `value()` for a `nonnull`, which aborts when null. A
  `nonnull` checks for null when constructed, where a null aborts, and
  not when dereferenced; pass `get()` to an API that takes a raw pointer.
  See `features/2026/10/single-nonnull.md`. Prefer `nullable`.
  `optional<nonnull<Type>>` is pointer-sized too, but `*` and `->` check
  that it holds a value only when `Debugging` is on, so in Release an
  empty one gives a null pointer; use it only where `nullable`'s check on
  every `value()` costs too much, such as an iterator's board, and only
  where the code already knows it is not empty. See
  `features/2026/10/optional-nonnull.md`. A C string is `czstring` or
  `zstring`. `owning<Type>` is an owning raw pointer, only where
  something outside C++ arranges the deletion, such as Qt's
  `deleteLater()`. For an object handed to JavaScript, hold a
  `unique_ptr` and `release()` it in the `return`.
- The linter's `raw-pointer` rule enforces the pointer rules, and its
  `reference-member` rule the rule below on data members. Qt types and
  `auto*` locals are exempt from `raw-pointer`. For a pointer an API requires (`main`, QML's
  singleton `create()`, the WebIDL bindings, `EM_JS`), end the line with
  `// lint-allow(raw-pointer): <reason>`. `lint-allow(<rule>)` silences
  any rule on its line.
- Use `nonnull<Type>` in preference to a mutable `Type&` reference, for
  both parameters and member variables. `const Type&` is for a parameter
  or a local, whose binding ends with the call or the scope. A reference
  may not outlive the expression or call that bound it, so a data member
  that points at something it does not own is `nonnull<const Type>` or
  `nonnull<Type>`, never a reference, const or not: a reference member
  binds a temporary silently and deletes the type's assignment, where a
  `nonnull` needs an `&` at the construction site, which a temporary
  cannot supply. See `features/2026/10/no-reference-members.md`.
  A getter hands out a `const Type&`, as `getBoard()` and `getHistory()`
  do, and binds for one expression or a `const&` local; `Game` has no
  getter that gives write access to its state. What the engine must
  write to, such as the transposition table, comes in as a `nonnull`
  parameter.
- `optional` is `wisdom::optional` (`lib/optional.hpp`), not
  `std::optional`: a type that nests a public `NullRepresentation`
  (`Move`, `Coord`, `ColoredPiece`, `Piece`, `Color`), or an enum with a
  `nullRepresentation()` function, gets one without a flag, and pins it
  with `static_assert (sizeof (optional<T>) == sizeof (T))`.
  Spell it `wisdom::optional` outside the namespace. See
  `features/2026/10/compact-optional.md`.
- An empty square is an empty `optional<ColoredPiece>` from
  `Board::pieceAt()`; there is no "none" piece or color. `Color`,
  `Piece` and `ColoredPiece` are classes that cannot be built from an
  integer: use their constants and `ColoredPiece::make()`. A template
  parameter takes `Piece::Value`, since a class with private members
  cannot be one. See `features/2026/10/optional-colored-piece.md`,
  `optional-color.md` and `encapsulated-piece.md`.

## Building and testing

A configure that does not find Qt 6 disables the QML frontend and its
tests without failing. To build them, pass `-DWISDOM_CHESS_QML_UI=ON`
and `-DWISDOM_CHESS_QT_DIR=<Qt>/gcc_64`.

Build recipes for every frontend and the table of CMake options are in
`docs/building.md`; the options themselves are defined in the top-level
`CMakeLists.txt`. Document a new option in both. `README.md` is written
for players and points at `docs/building.md`. For development, configure
a Release build with the slow tests on and run everything through
`ctest`:

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DWISDOM_CHESS_SLOW_TESTS=On
cmake --build build -j8
ctest --test-dir build -j 4          # -L fast / -L medium / -L slow to pick one
```

CI runs the full suite on every platform, so run it locally only for a
large functional change, such as one to the search, move generation or
a frontend's game flow, and not for a small or mechanical one, such as a
rename. Otherwise run the tests that cover the change (`-tc` for a
doctest case, `ctest -R` for a named test), then commit and open the
PR. When CI or a review reports a failing test, reproduce and fix it
with that test alone where possible.

Run new engine tests in a Debug build as well. `Board::withMove()` and
`generateLegalMoves()` take a color that must be the side to move, and
Debug builds assert it; `isCheckmated()`, `isStalemated()` and
`hasLegalMove()` read it from the board instead.

The `UCI: ...` and `Console: ...` tests (`cmake/CliTests.cmake`) script the
binaries' standard input. A UCI script that starts a search must send
`stop` before `quit`, or no `bestmove` is printed.

The `Fatal: ...` tests cover what doctest cannot catch because it ends
the process: a failed `EXPECTS` or `ASSERT`, a null `nonnull`, an
uncaught exception. Add one with `FATAL_CASE( name, expected [, listed] )`
(`lib/test/fatal_test.hpp`) in the `fatal_*_test.cpp` file for its
area, and list a new file in the program's
`wisdom_chess_add_fatal_tests()` call (`cmake/FatalTests.cmake`); the
build asks the program for the list. The library's cases are in
`wisdom-chess-lib-fatal-tests`, the engine's in
`wisdom-chess-fatal-tests`, the view model's in
`wisdom-chess-viewmodel-fatal-tests`, and the web frontend's in
`wisdom-chess-web-fatal-tests`. Case names must be unique across
the programs.

The `QML: ...` tests (`src/wisdom-chess/ui/qml/test`) use Qt Test, styled like doctest:
`QCOMPARE( a, b )`. Add one with `wisdom_chess_add_qml_test()` or, for a
test that loads the real QML, `wisdom_chess_add_qml_ui_test()` on
`application_fixture.hpp`. Things to know:

- Any QML warning fails the test.
- Click through the fixture's `clickItem()`, which waits for layout first.
- `GameModel` holds an engine move back for `animationDelay` milliseconds;
  a test that would race it calls `setAnimationDelay()`.
- An enum QML compares against must be in the `wisdom::ui` meta-object
  (`src/wisdom-chess/ui/qml/main/ui_types.hpp`), or it is silently `undefined`.
- Pin a known, unfixed defect with `QEXPECT_FAIL` so fixing it fails the
  test.
- When run by hand, set `QT_QPA_PLATFORM=offscreen` and
  `QT_QUICK_BACKEND=software` (plus `QT_QUICK_CONTROLS_STYLE=Fusion` on
  macOS) as `ctest` does. CI uses Qt 6.9; `./scripts/install-ci-qt.sh`
  installs a matching one for reproducing a CI-only failure.
- `cmake --build build --target all_qmllint` runs Qt's `qmllint` over the
  QML module; CI runs it on Linux and it fails on any warning
  (`src/wisdom-chess/ui/qml/.qmllint.ini`).

An Android build runs its tests on the connected device or emulator,
through `adb` (`cmake/AndroidTests.cmake`). Test discovery does too, so
without a device the build itself fails unless the tests are off. A test
there cannot use a path from the build directory. CI runs them on an
emulator, through `scripts/android-tests.sh`, which works locally too and
gives a failed test a second try.

The `QML: ...` tests run there too, each as a package that Qt's
`androidtestrunner` installs and runs. They draw on the device's display,
in the Material style, and the ones that load the application load the
mobile layout (`Platform_Main_Qml_File`). That style animates its popups,
so compare a popup's position with `QTRY_COMPARE`.

### Sanitizers

CI runs AddressSanitizer and UndefinedBehaviorSanitizer with Clang over the
QML UI and both test suites. To reproduce locally:

```bash
CC=clang-18 CXX=clang++-18 cmake -S . -B build-asan -DCMAKE_BUILD_TYPE=RelWithDebInfo \
  -DWISDOM_CHESS_QML_UI=On -DWISDOM_CHESS_SLOW_TESTS=On -DWISDOM_CHESS_ASAN=On
cmake --build build-asan -j $(nproc)
ASAN_OPTIONS=detect_leaks=1:strict_string_checks=1:check_initialization_order=1 \
UBSAN_OPTIONS=print_stacktrace=1 ctest --test-dir build-asan -j 4 --output-on-failure
```

ThreadSanitizer needs a Qt built with it, which `./scripts/build-tsan.sh`
takes care of; its header explains the options. A sanitizer report
entirely inside third-party code goes in `scripts/sanitizers/*.supp`,
never one that touches our own code.

### WASM types

The web frontend's TypeScript types are generated from
`src/wisdom-chess/ui/wasm/wisdom-chess.idl`. After changing the IDL, run
`npm run generate:wasm-types` in `src/wisdom-chess/ui/web`, and in
`src/wisdom-chess/ui/react` until it is removed, and commit the result; CI
fails if either is stale. Use enum types in the IDL, not `long`.

## Transposition table

The table is search state, not game state: `Game::findBestMove()` borrows
the caller's, and whoever runs searches (`UciInterface`, `ConsoleGame`,
`worker::GameState`, `ChessEngine`) owns one, keeps it across moves and
clears it on a new game. `TranspositionTable` is move-only, and a frontend
that hands it to a search thread must not touch it until that thread is
done.

The table and `History` both key on `Board::getBoardCode()`, which leaves
out an en passant target that no legal capture can use.
`getUnnormalizedBoardCode()` keeps the target as FEN records it. See
`features/2026/09/en-passant-normalization-cost.md`.

Repetition and fifty-move draw scores belong to the path, not the board,
so `search()` does not store a node whose subtree hit the draw check. The
halfmove clock is not part of the hash; `game_test.cpp` pins the cases.
See `features/2026/09/transposition-table-ownership.md` and
`path-dependent-draw-scores.md` for the reasoning.
