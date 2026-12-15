#pragma once

#include <atomic>
#include <iostream>
#include <sstream>
#include <thread>
#include <vector>

#include "wisdom-chess/engine/global.hpp"
#include "wisdom-chess/engine/game.hpp"
#include "wisdom-chess/engine/move.hpp"
#include "wisdom-chess/engine/move_timer.hpp"
#include "wisdom-chess/engine/transposition_table.hpp"
#include "wisdom-chess/lib/channel.hpp"

namespace wisdom
{
    class Logger;

    struct UciSettings
    {
        static constexpr int Default_Move_Overhead_Ms = 10;
        static constexpr int Max_Move_Overhead_Ms = 5000;

        int hash_size_mb = TranspositionTable::Default_Size_In_Megabytes;
        int default_depth = Default_Max_Depth;

        // Clock time kept back for everything outside the search: starting
        // it, answering, and the delay before the GUI reads the answer.
        int move_overhead_ms = Default_Move_Overhead_Ms;
    };

    /**
     * Something for the UCI command loop to act on: a line from the GUI, a
     * line the search wants written to the GUI, or the end of the input.
     */
    struct UciEvent
    {
        enum class Kind
        {
            Command,
            Output,
            EndOfInput,
        };

        Kind kind;
        string text;
    };

    class UciInterface
    {
    public:
        UciInterface (nonnull<std::istream> input, nonnull<std::ostream> output);
        ~UciInterface();

        UciInterface (const UciInterface&) = delete;
        auto operator= (const UciInterface&) -> UciInterface& = delete;

        void run();

    private:
        // The reader thread: sends each line of input to the command loop,
        // up to "quit" or the end of the input.
        void readInput();

        void processCommand (const string& line);
        void writeLine (const string& line);
        void handleUci();
        void handleIsReady();
        void handleNewGame();
        void handlePosition (const vector<string>& tokens);
        void handleGo (const vector<string>& tokens);
        void handleSetOption (const vector<string>& tokens);
        void handleStop();
        void handleQuit();

        auto parsePosition (const vector<string>& tokens) -> bool;
        [[nodiscard]] auto tokenizeCommand (const string& line) -> vector<string>;
        [[nodiscard]] auto parseUciMove (const Game& game, const string& uci_move) -> optional<Move>;

        // Play each move of a "position" command's list. On a move that
        // cannot be parsed or is not legal, report it and return false,
        // leaving the game as it was.
        auto applyMoves (
            nonnull<Game> game,
            vector<string>::const_iterator first,
            vector<string>::const_iterator last
        ) -> bool;
        [[nodiscard]] auto moveToUci (const Move& move) -> string;

        void sendEngineInfo();
        void sendBestMove (const optional<Move>& move);

        // The periodic function for the search thread, which acts on
        // my_search_request.
        [[nodiscard]] auto
        buildNotifier()
            -> MoveTimer::PeriodicFunction;

        // Join the search thread, cancelling its search unless "stop" was
        // sent, so that a stopped search still answers with its bestmove.
        void waitForSearchThread();

        // What the command loop asks of the running search. "stop" ends it
        // at the current depth and it still answers; a command that
        // supersedes it cancels it, and it answers nothing.
        enum class SearchRequest
        {
            Run,
            Stop,
            Cancel,
        };

        nonnull<std::istream> my_input;

        // Written only by the command loop.
        nonnull<std::ostream> my_output;

        // What the reader and search threads send to the command loop.
        Channel<UciEvent> my_events;

        // The search thread searches a copy; the main thread touches this
        // only after waitForSearchThread().
        Game my_game;

        // The last "position" command applied, so that the next one can be
        // recognized as continuing the same game or not.
        vector<string> my_position_tokens;

        shared_ptr<Logger> my_logger;
        bool my_debug_mode = false;
        bool my_quit_requested = false;

        std::atomic<SearchRequest> my_search_request { SearchRequest::Run };
        std::thread my_search_thread;

        UciSettings my_settings;

        // Declared after my_settings so that it can be sized from it. The
        // search thread owns it while it runs; the main thread touches it
        // only after waitForSearchThread().
        TranspositionTable my_transposition_table;
    };

    // A logger that writes UCI "info" lines to standard output.
    [[nodiscard]] auto
    makeUciLogger (bool debug_enabled)
        -> std::shared_ptr<Logger>;
}
