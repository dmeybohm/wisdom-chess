# One writer for the UCI engine's standard output

## Motivation

The UCI command loop and the search thread both wrote to standard
output: the loop its answers (`uciok`, `readyok`, errors in a
`position`), the search its `info` lines and `bestmove`. A global
`std::timed_mutex` kept their lines whole. The mutex was held across the
write and the flush, so a GUI slow to read the pipe stalled the search
behind the lock, and the lock was shared state that no object owned.

## Design

- The protocol has only standard input and output, so the search's lines
  have to reach standard output. Instead of writing them itself, the
  search sends them to the command loop, which is the only thread that
  writes.
- The loop cannot wait on standard input and on the search at once with
  `std::getline`, so a reader thread reads standard input and sends each
  line to the same place. The loop takes the next event, whichever thread
  sent it: a command, a line of output, or the end of input.
- The place is a `Channel<T>` (`lib/channel.hpp`): `send()` from any
  thread, `receive()` that waits for the next value, and `tryReceive()`
  that does not. Its mutex and condition variable are held only to move a
  value in or out, never across a write, so a slow GUI blocks only the
  loop. The standard library has no such queue, and a library that has
  one (Boost.Fiber, Asio) is not worth the dependency.
- `UciInterface` takes the input and output streams, so it owns its
  output, and a test can run it on string streams.
- The reader stops after `quit` or the end of input, so the loop, which
  stops after either, can always join it. The end of input is handled as
  `quit`.
- On `quit` the loop joins the search, as before, and then writes what
  the search sent before it ended: after `stop`, that includes the
  `bestmove`.
- The emergency logger still writes standard output directly, since the
  loop may be the thread that is stuck. Without the lock its message can
  split a line the loop is writing at the same moment; the old lock gave
  up after 250 ms and wrote anyway, so the message was never guaranteed
  to arrive whole.
- The reader thread no longer flushes the output by reading the input:
  the input is untied from the output, and every write flushes.

## Implementation Progress

### Session #1

- Created the branch from `origin/main` at `b5db8b9b`.
- Added `Channel<T>` with its tests, and moved the UCI loop onto it as
  designed. The search thread's logger is a `SearchLogger` that sends to
  the channel; `makeUciLogger()` still writes standard output directly,
  for `main()`'s emergency logger. The global `output_mutex` is gone.
- Added `uci_interface_test.cpp`, which runs the interface on string
  streams, including a `stop` followed by the end of input, which must
  still write the `bestmove`.
- Checked: the UCI CLI tests, the UCI unit tests and the channel tests
  pass in a Debug build, and the last two under ThreadSanitizer with no
  report.
