if (WISDOM_CHESS_CONSOLE_UI)
    add_executable(wisdom-chess-uci
        main.cpp
        uci_interface.cpp
    )

    target_link_libraries(wisdom-chess-uci
        wisdom-chess-engine
    )
    wisdom_chess_enable_warnings(wisdom-chess-uci)

    if (WISDOM_CHESS_PCH_ENABLED)
        target_precompile_headers(wisdom-chess-uci PRIVATE ../../engine/global.hpp)
    endif()
endif()

if (WISDOM_CHESS_CONSOLE_UI AND WISDOM_CHESS_FAST_TESTS AND TARGET doctest::doctest)
    add_executable(wisdom-chess-uci-tests
        test/uci_interface_test.cpp
        test/uci_logger_test.cpp
        test/test_main.cpp
        uci_interface.cpp
    )
    target_link_libraries(wisdom-chess-uci-tests PRIVATE wisdom::chess doctest::doctest)
    wisdom_chess_enable_warnings(wisdom-chess-uci-tests)
    if(MSVC)
        # doctest 2.4.12 specializes std::tuple, which MSVC 14.51 warns about
        # with C5285 even though the specialization is in a dependency header.
        target_compile_options(wisdom-chess-uci-tests PRIVATE /wd5285)
    endif()

    doctest_discover_tests(wisdom-chess-uci-tests PROPERTIES LABELS fast)

    if (WISDOM_CHESS_FILC_COMPAT)
        target_compile_definitions(wisdom-chess-uci-tests PRIVATE DOCTEST_CONFIG_NO_POSIX_SIGNALS)
    endif()
endif()

# Each script ends with "stop" before "quit". Both "quit" and the end of input
# supersede a running search, which then prints nothing. After "stop" the
# search owes its "bestmove" and "quit" waits for it.
if (WISDOM_CHESS_CONSOLE_UI AND WISDOM_CHESS_FAST_TESTS)
    wisdom_chess_add_cli_test("UCI: handshake" wisdom-chess-uci
        INPUT "uci" "isready" "quit"
        EXPECTED
            "id name Wisdom Chess"
            "option name Hash type spin default 16 min 1 max 1024"
            "option name Depth type spin"
            "option name Move Overhead type spin default 10 min 0 max 5000"
            "uciok.*readyok"
        FORBIDDEN "bestmove")

    wisdom_chess_add_cli_test("UCI: unknown commands and blank lines are ignored" wisdom-chess-uci
        INPUT "" "xyzzy 1 2 3" "   " "isready" "quit"
        EXPECTED "^readyok")

    wisdom_chess_add_cli_test("UCI: input can end without quit" wisdom-chess-uci
        INPUT "isready"
        EXPECTED "readyok")

    wisdom_chess_add_cli_test("UCI: finds a mate in one" wisdom-chess-uci
        INPUT "position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1" "go depth 2" "stop" "quit"
        EXPECTED "bestmove a1a8")

    wisdom_chess_add_cli_test("UCI: the moves after startpos are played" wisdom-chess-uci
        INPUT "position startpos moves f2f3 e7e5 g2g4" "go depth 2" "stop" "quit"
        EXPECTED "bestmove d8h4")

    wisdom_chess_add_cli_test("UCI: no move in a checkmated position" wisdom-chess-uci
        INPUT "position startpos moves f2f3 e7e5 g2g4 d8h4" "go depth 2" "stop" "quit"
        EXPECTED "bestmove 0000")

    # The black king would win the pawn if White waited, so White promotes
    # now. With the king out of reach a shallow search may wait, since
    # quiescence still sees the promotion.
    wisdom_chess_add_cli_test("UCI: a promotion is written in lower case" wisdom-chess-uci
        INPUT "position fen 8/P1k5/8/8/8/8/8/K7 w - - 0 1" "go depth 2" "stop" "quit"
        EXPECTED "bestmove a7a8q")

    # Promoting to a rook is checkmate here. Promoting to a knight leaves
    # Black one legal move.
    wisdom_chess_add_cli_test("UCI: a rook promotion in the move list" wisdom-chess-uci
        INPUT "position fen 7k/P7/6K1/8/8/8/8/8 w - - 0 1 moves a7a8r" "go depth 2" "stop" "quit"
        EXPECTED "bestmove 0000")

    wisdom_chess_add_cli_test("UCI: a knight promotion in the move list" wisdom-chess-uci
        INPUT "position fen 7k/P7/6K1/8/8/8/8/8 w - - 0 1 moves a7a8n" "go depth 2" "stop" "quit"
        EXPECTED "bestmove h8g8")

    # The mating rook move starts from the square castling put the rook on.
    wisdom_chess_add_cli_test("UCI: kingside castling in the move list" wisdom-chess-uci
        INPUT "position fen 7k/p5pp/8/8/8/8/8/4K2R w K - 0 1 moves e1g1 a7a6" "go depth 2" "stop" "quit"
        EXPECTED "bestmove f1f8")

    wisdom_chess_add_cli_test("UCI: queenside castling in the move list" wisdom-chess-uci
        INPUT "position fen 7k/p5pp/8/8/8/8/8/R3K3 w Q - 0 1 moves e1c1 a7a6" "go depth 2" "stop" "quit"
        EXPECTED "bestmove d1d8")

    # The position before the bad command is kept, so the mate is still there.
    wisdom_chess_add_cli_test("UCI: an illegal move in the move list is reported and rejected" wisdom-chess-uci
        INPUT "position startpos moves f2f3 e7e5 g2g4" "position startpos moves e2e5" "go depth 2" "stop" "quit"
        EXPECTED "info string Illegal move in position: e2e5" "bestmove d8h4")

    wisdom_chess_add_cli_test("UCI: a move into check in the move list is rejected" wisdom-chess-uci
        INPUT "position fen 6k1/8/8/8/8/8/8/4KR2 b - - 0 1 moves g8f8" "isready" "quit"
        EXPECTED "info string Illegal move in position: g8f8" "readyok")

    wisdom_chess_add_cli_test("UCI: an unparseable move in the move list is reported and rejected" wisdom-chess-uci
        INPUT "position startpos moves f2f3 e7e5 g2g4" "position startpos moves e2e4 zz99 e7e5" "go depth 2" "stop" "quit"
        EXPECTED "info string Unparseable move in position: zz99" "bestmove d8h4")

    wisdom_chess_add_cli_test("UCI: a FEN without clocks is accepted" wisdom-chess-uci
        INPUT "position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - -" "go depth 2" "stop" "quit"
        EXPECTED "bestmove a1a8")

    wisdom_chess_add_cli_test("UCI: a FEN without clocks is accepted before a move list" wisdom-chess-uci
        INPUT "position fen 7k/P7/6K1/8/8/8/8/8 w - - moves a7a8n" "go depth 2" "stop" "quit"
        EXPECTED "bestmove h8g8")

    wisdom_chess_add_cli_test("UCI: stop answers an infinite search with a move" wisdom-chess-uci
        INPUT "position startpos" "go infinite" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8]"
        FORBIDDEN "bestmove.*bestmove")

    wisdom_chess_add_cli_test("UCI: a superseded search stays silent" wisdom-chess-uci
        INPUT "position startpos" "go infinite" "position startpos moves e2e4" "go depth 1" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8]"
        FORBIDDEN "bestmove.*bestmove")

    wisdom_chess_add_cli_test("UCI: the Depth option limits the search" wisdom-chess-uci
        INPUT "setoption name Depth value 1" "position startpos" "go" "stop" "quit"
        EXPECTED "info Searching depth 1" "bestmove [a-h][1-8][a-h][1-8]"
        FORBIDDEN "Searching depth 2")

    # The transposition table belongs to the interface, not to the game, so it
    # survives the "position" command and the per-"go" copy of the game.
    wisdom_chess_add_cli_test("UCI: consecutive positions each answer" wisdom-chess-uci
        INPUT "position startpos" "go depth 2" "stop"
              "position startpos moves e2e4 e7e5" "go depth 2" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8].*bestmove [a-h][1-8][a-h][1-8]")

    # The second search probes a table the first one filled on this position.
    wisdom_chess_add_cli_test("UCI: a warm table still finds a mate in one" wisdom-chess-uci
        INPUT "position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1" "go depth 2" "stop"
              "position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1" "go depth 2" "stop" "quit"
        EXPECTED "bestmove a1a8.*bestmove a1a8")

    # A repetition draw is a property of the path, not of the board, so the
    # scores the first line produces must not survive into an unrelated
    # position. The fresh starting position is worth 90 here, not the 0 that
    # the repetition line stored under the same board hashes.
    wisdom_chess_add_cli_test("UCI: an unrelated position does not inherit draw scores" wisdom-chess-uci
        INPUT "position startpos moves g1f3 g8f6 f3g1 f6g8" "go depth 4" "stop"
              "position startpos" "go depth 3" "stop" "quit"
        EXPECTED "score: 90 \\][ \t\r\n]*bestmove b1c3")

    # UCI cannot claim a draw, so a position where one could be claimed is
    # searched like any other. Only the capture resets the move count.
    wisdom_chess_add_cli_test("UCI: a position past fifty moves without progress is searched" wisdom-chess-uci
        INPUT "position fen 6k1/5pp1/7p/8/8/8/8/Rn2K3 w - - 120 90" "go depth 2" "stop" "quit"
        EXPECTED "bestmove a1b1")

    wisdom_chess_add_cli_test("UCI: the third occurrence of a position is searched" wisdom-chess-uci
        INPUT "position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1 moves e1e2 g8h8 e2e1 h8g8 e1e2 g8h8 e2e1 h8g8"
              "go depth 2" "stop" "quit"
        EXPECTED "bestmove a1a8")

    # With the whole clock kept back as overhead, the search gets the least
    # budget there is and still answers with a legal move.
    wisdom_chess_add_cli_test("UCI: a clock inside the Move Overhead still answers" wisdom-chess-uci
        INPUT "setoption name Move Overhead value 1000" "position startpos"
              "go wtime 500 btime 500" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8]")

    wisdom_chess_add_cli_test("UCI: a search answers after the Hash option" wisdom-chess-uci
        INPUT "setoption name Hash value 1" "position startpos" "go depth 2" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8]")

    # Resizing discards the warm table; the search that follows still answers.
    wisdom_chess_add_cli_test("UCI: the Hash option resizes between searches" wisdom-chess-uci
        INPUT "position startpos" "go depth 2" "stop" "setoption name Hash value 1"
              "position startpos moves d2d4" "go depth 2" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8].*bestmove [a-h][1-8][a-h][1-8]")

    wisdom_chess_add_cli_test("UCI: ucinewgame between searches" wisdom-chess-uci
        INPUT "position startpos" "go depth 2" "stop" "ucinewgame"
              "position startpos moves d2d4" "go depth 2" "stop" "quit"
        EXPECTED "bestmove [a-h][1-8][a-h][1-8].*bestmove [a-h][1-8][a-h][1-8]")

    wisdom_chess_add_cli_test("UCI: an invalid FEN is reported in debug mode" wisdom-chess-uci
        INPUT "debug on" "position fen not a fen at all ok" "isready" "quit"
        EXPECTED "info string Invalid FEN: not a fen at all ok" "readyok")

    # The search logs the position it was asked about as a FEN on one line,
    # so every line of debug output keeps its "info" prefix.
    wisdom_chess_add_cli_test("UCI: debug mode logs the searched position as a FEN" wisdom-chess-uci
        INPUT "debug on" "position startpos" "go depth 1" "stop" "quit"
        EXPECTED "info string Searching position rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        FORBIDDEN "\n[^ib\n]")

    wisdom_chess_add_cli_test("UCI: an invalid FEN is reported without debug mode too" wisdom-chess-uci
        INPUT "position fen not a fen at all ok" "isready" "quit"
        EXPECTED "info string Invalid FEN: not a fen at all ok" "readyok")

    wisdom_chess_add_cli_test("UCI: a FEN without a king is reported" wisdom-chess-uci
        INPUT "position fen 8/8/8/8/8/8/8/4K3 w - - 0 1" "isready" "quit"
        EXPECTED "info string Invalid FEN: .*\\(Each side needs a king!\\)" "readyok")
endif()
