#include <algorithm>
#include <chrono>
#include <random>

#include "wisdom-chess/ui/uci/uci_interface.hpp"
#include "wisdom-chess/lib/logger.hpp"
#include "wisdom-chess/lib/str.hpp"
#include "wisdom-chess/engine/move.hpp"
#include "wisdom-chess/engine/coord.hpp"

namespace wisdom
{
    namespace
    {
        // Every line of the message as its own line with the prefix, so that
        // a message spanning lines keeps its UCI prefix on each. The last
        // line has no newline.
        [[nodiscard]] auto
        prefixLines (string_view prefix, string_view message)
            -> string
        {
            if (!message.empty() && message.back() == '\n')
                message.remove_suffix (1);

            string result;
            while (true)
            {
                auto line_end = message.find ('\n');
                result += prefix;
                result += message.substr (0, line_end);

                if (line_end == string_view::npos)
                    break;
                result += '\n';
                message.remove_prefix (line_end + 1);
            }
            return result;
        }

        // Writes every line of the message to standard output as its own
        // "info string", without allocating.
        void sendEmergencyLines (string_view message)
        {
            if (!message.empty() && message.back() == '\n')
                message.remove_suffix (1);

            while (true)
            {
                auto line_end = message.find ('\n');
                std::cout << "info string " << message.substr (0, line_end) << '\n';

                if (line_end == string_view::npos)
                    break;
                message.remove_prefix (line_end + 1);
            }
            std::cout.flush();
        }

        void sendEmergencyLinesNoexcept (string_view message) noexcept
        {
            // The process is ending; a stream that fails must not stop the
            // message reaching the other sinks.
            try
            {
                sendEmergencyLines (message);
            }
            catch (...)
            {
            }
        }

        // The GUI decides when a game is drawn, and does not say by what
        // rules. Most end it as soon as a draw can be claimed, so the search
        // counts a draw from there.
        auto
        withExternalArbiter (Game game)
            -> Game
        {
            game.setExternalDrawArbiter (Claimable_Draw_Limits);
            return game;
        }

        // For a search that ended before completing any depth.
        auto
        pickRandomLegalMove (const Game& game)
            -> optional<Move>
        {
            auto moves = game.getLegalMoves();
            if (moves.isEmpty())
                return nullopt;

            std::random_device random_device;
            std::mt19937 rng { random_device() };
            std::uniform_int_distribution<std::ptrdiff_t> pick { 0, moves.size() - 1 };

            return *(moves.begin() + pick (rng));
        }

        // Writes to standard output directly, for when no command loop runs
        // or the process is ending.
        class UciLogger : public Logger
        {
        public:
            explicit UciLogger (bool debug_enabled)
                : my_debug_enabled { debug_enabled }
            {
            }

            void debug (const string& output) noexcept override
            {
                if (my_debug_enabled)
                    write ("info string ", output);
            }

            void info (const string& output) noexcept override
            {
                write ("info ", output);
            }

            void emergency (string_view output) noexcept override
            {
                sendEmergencyLinesNoexcept (output);
            }

        private:
            static void write (string_view prefix, string_view output) noexcept
            {
                std::cout << prefixLines (prefix, output) << '\n';
                std::cout.flush();
            }

            bool my_debug_enabled;
        };

        // Sends the search's lines to the command loop, which writes them.
        class SearchLogger : public Logger
        {
        public:
            SearchLogger (bool debug_enabled, nonnull<Channel<UciEvent>> events)
                : my_debug_enabled { debug_enabled }
                , my_events { events }
            {
            }

            void debug (const string& output) noexcept override
            {
                if (my_debug_enabled)
                    my_events->send ({ UciEvent::Kind::Output, prefixLines ("info string ", output) });
            }

            void info (const string& output) noexcept override
            {
                my_events->send ({ UciEvent::Kind::Output, prefixLines ("info ", output) });
            }

            // The command loop may be what is stuck, so this does not wait
            // for it.
            void emergency (string_view output) noexcept override
            {
                sendEmergencyLinesNoexcept (output);
            }

        private:
            bool my_debug_enabled;
            nonnull<Channel<UciEvent>> my_events;
        };

        [[nodiscard]] auto
        isQuit (const string& line)
            -> bool
        {
            std::istringstream words { line };
            string first;
            words >> first;
            return first == "quit";
        }

        auto
        findTokenValue (const vector<string>& tokens, const string& name)
            -> optional<int>
        {
            auto it = std::find (tokens.begin(), tokens.end(), name);
            if (it != tokens.end() && (it + 1) != tokens.end())
            {
                try
                {
                    return std::stoi (*(it + 1));
                }
                catch (...)
                {
                    return nullopt;
                }
            }
            return nullopt;
        }

        auto
        hasToken (const vector<string>& tokens, const string& name)
            -> bool
        {
            return std::find (tokens.begin(), tokens.end(), name) != tokens.end();
        }

        auto
        toLower (string str)
            -> string
        {
            std::transform (str.begin(), str.end(), str.begin(),
                [] (char c) { return wisdom::toLower (c); });
            return str;
        }

        // A "position" command continues the current game when it starts from
        // the same place and its move list begins with the moves already
        // played. Anything else is a different game or an unrelated analysis
        // position, whose search must not see scores that a previous history
        // produced: a repetition draw is a property of the path, not of the
        // board, but the table is keyed by the board alone.
        [[nodiscard]] auto
        continuesPosition (const vector<string>& previous, const vector<string>& current)
            -> bool
        {
            auto previous_moves = std::find (previous.begin(), previous.end(), "moves");
            auto current_moves = std::find (current.begin(), current.end(), "moves");

            // The tokens before "moves" name the starting position.
            if (!std::equal (
                    previous.begin(), previous_moves,
                    current.begin(), current_moves
                ))
            {
                return false;
            }

            // The moves already played must be a prefix of the new move list.
            if (std::distance (previous_moves, previous.end())
                > std::distance (current_moves, current.end()))
            {
                return false;
            }

            return std::equal (previous_moves, previous.end(), current_moves);
        }
    }

    UciInterface::UciInterface (nonnull<std::istream> input, nonnull<std::ostream> output)
        : my_input { input }
        , my_output { output }
        , my_game { withExternalArbiter (Game::createStandardGame()) }
        , my_logger { makeNullLogger() }
        , my_transposition_table { TranspositionTable::fromMegabytes (my_settings.hash_size_mb) }
    {
    }

    UciInterface::~UciInterface()
    {
        waitForSearchThread();
    }

    void UciInterface::waitForSearchThread()
    {
        if (my_search_thread.joinable())
        {
            if (my_search_request.load() != SearchRequest::Stop)
                my_search_request.store (SearchRequest::Cancel);
            my_search_thread.join();
        }
    }

    void UciInterface::run()
    {
        // Every write flushes, so reading need not, and the reader thread
        // must not touch the output.
        my_input->tie (nullptr);
        std::thread reader { [this]() { readInput(); } };

        while (!my_quit_requested)
        {
            auto event = my_events.receive();
            switch (event.kind)
            {
                case UciEvent::Kind::Command:
                    processCommand (event.text);
                    break;
                case UciEvent::Kind::Output:
                    writeLine (event.text);
                    break;
                case UciEvent::Kind::EndOfInput:
                    handleQuit();
                    break;
            }
        }

        // The reader stops at "quit" or the end of the input, one of which
        // ended the loop.
        reader.join();

        // What the search sent before it was joined, such as the bestmove
        // that a "stop" before "quit" owes.
        while (auto event = my_events.tryReceive())
        {
            if (event->kind == UciEvent::Kind::Output)
                writeLine (event->text);
        }
    }

    void UciInterface::readInput()
    {
        string line;
        while (std::getline (*my_input, line))
        {
            bool quit = isQuit (line);
            my_events.send ({ UciEvent::Kind::Command, std::move (line) });
            if (quit)
                return;
        }
        my_events.send ({ UciEvent::Kind::EndOfInput, {} });
    }

    void UciInterface::writeLine (const string& line)
    {
        *my_output << line << '\n';
        my_output->flush();
    }

    void UciInterface::processCommand (const string& line)
    {
        auto tokens = tokenizeCommand (line);
        if (tokens.empty())
            return;

        const auto& command = tokens[0];

        if (command == "uci")
        {
            handleUci();
        }
        else if (command == "isready")
        {
            handleIsReady();
        }
        else if (command == "ucinewgame")
        {
            handleNewGame();
        }
        else if (command == "position")
        {
            handlePosition (tokens);
        }
        else if (command == "go")
        {
            handleGo (tokens);
        }
        else if (command == "stop")
        {
            handleStop();
        }
        else if (command == "quit")
        {
            handleQuit();
        }
        else if (command == "setoption")
        {
            handleSetOption (tokens);
        }
        else if (command == "debug")
        {
            if (tokens.size() > 1 && tokens[1] == "on")
                my_debug_mode = true;
            else if (tokens.size() > 1 && tokens[1] == "off")
                my_debug_mode = false;
        }
    }

    void UciInterface::handleUci()
    {
        writeLine ("id name Wisdom Chess");
        writeLine ("id author Dave Meybohm");
        sendEngineInfo();
        writeLine ("uciok");
    }

    void UciInterface::handleIsReady()
    {
        writeLine ("readyok");
    }

    void UciInterface::handleNewGame()
    {
        waitForSearchThread();
        my_transposition_table.clear();
        my_position_tokens.clear();
        my_game = withExternalArbiter (Game::createStandardGame());
    }

    void UciInterface::handlePosition (const vector<string>& tokens)
    {
        if (tokens.size() < 2)
            return;

        waitForSearchThread();

        Game new_game = Game::createStandardGame();
        auto moves_it = std::find (tokens.begin(), tokens.end(), "moves");

        if (tokens[1] == "startpos")
        {
            // Already the standard game.
        }
        else if (tokens[1] == "fen")
        {
            // The FEN's fields run up to "moves" or the end of the line. The
            // two clocks may be left off, as some GUIs do.
            vector<string> fields { tokens.begin() + 2, moves_it };
            if (fields.size() < 4 || fields.size() > 6)
            {
                writeLine ("info string Invalid FEN: expected 4 to 6 fields");
                return;
            }
            if (fields.size() == 4)
                fields.emplace_back ("0");
            if (fields.size() == 5)
                fields.emplace_back ("1");

            string fen_string = join (fields, " ");
            auto fen_game = Game::tryCreateGameFromFen (fen_string);
            if (!fen_game.has_value())
            {
                writeLine ("info string Invalid FEN: " + fen_string + " (" + fen_game.error().message + ")");
                return;
            }
            new_game = std::move (*fen_game);
        }
        else
        {
            return;
        }

        if (moves_it != tokens.end() && !applyMoves (&new_game, moves_it + 1, tokens.end()))
            return;

        my_game = withExternalArbiter (std::move (new_game));

        if (!continuesPosition (my_position_tokens, tokens))
            my_transposition_table.clear();

        my_position_tokens = tokens;
    }

    void UciInterface::handleGo (const vector<string>& tokens)
    {
        waitForSearchThread();

        auto depth = findTokenValue (tokens, "depth");
        auto movetime = findTokenValue (tokens, "movetime");
        auto wtime = findTokenValue (tokens, "wtime");
        auto btime = findTokenValue (tokens, "btime");
        auto winc = findTokenValue (tokens, "winc");
        auto binc = findTokenValue (tokens, "binc");
        bool infinite = hasToken (tokens, "infinite");

        int search_depth = my_settings.default_depth;
        chrono::milliseconds search_time { 0 };

        if (depth.has_value())
        {
            search_depth = std::clamp (*depth, 1, Max_Search_Depth);
        }

        if (movetime.has_value())
        {
            search_time = chrono::milliseconds { *movetime };
        }
        else if (wtime.has_value() || btime.has_value())
        {
            Color current_turn = my_game.getCurrentTurn();

            int time_remaining = 0;
            int increment = 0;

            if (current_turn == Color::White)
            {
                time_remaining = wtime.value_or (0);
                increment = winc.value_or (0);
            }
            else
            {
                time_remaining = btime.value_or (0);
                increment = binc.value_or (0);
            }

            // Never more than half of what is left after the overhead, so a
            // short clock cannot run out. A budget of zero would mean no
            // limit, so the least is one millisecond.
            int available = std::max (time_remaining - my_settings.move_overhead_ms, 0);
            int time_for_move = (available / 30) + increment;
            time_for_move = std::max (time_for_move, 100);
            time_for_move = std::min (time_for_move, available / 2);
            search_time = chrono::milliseconds { std::max (time_for_move, 1) };
        }
        else if (infinite)
        {
            search_time = chrono::hours { 24 };
        }

        my_search_request.store (SearchRequest::Run);

        // The game is copied per search so that a later "position" cannot
        // disturb it, but the table is lent to the thread so that what one
        // search learns is available to the next.
        nonnull<TranspositionTable> table = &my_transposition_table;

        my_search_thread = std::thread (
            [this, game = my_game, table, search_depth, search_time,
             debug_mode = my_debug_mode]() mutable
            {
                game.setMaxDepth (search_depth);
                if (search_time.count() > 0)
                    game.setSearchTimeout (search_time);
                game.setPeriodicFunction (buildNotifier());

                auto logger = std::make_shared<SearchLogger> (debug_mode, &my_events);
                auto best_move = game.findBestMove (logger, table);

                // A cancelled search was superseded, so its answer is not wanted.
                if (my_search_request.load() != SearchRequest::Cancel)
                {
                    if (!best_move.has_value())
                        best_move = pickRandomLegalMove (game);

                    sendBestMove (best_move);
                }
            });
    }

    void UciInterface::handleSetOption (const vector<string>& tokens)
    {
        auto name_it = std::find (tokens.begin(), tokens.end(), "name");
        auto value_it = std::find (tokens.begin(), tokens.end(), "value");

        if (name_it == tokens.end() || name_it + 1 == tokens.end())
            return;

        string option_name;
        auto it = name_it + 1;
        while (it != tokens.end() && it != value_it)
        {
            if (!option_name.empty())
                option_name += " ";
            option_name += *it;
            ++it;
        }

        option_name = toLower (option_name);

        optional<int> value;
        if (value_it != tokens.end() && value_it + 1 != tokens.end())
        {
            try
            {
                value = std::stoi (*(value_it + 1));
            }
            catch (...)
            {
            }
        }

        if (option_name == "hash" && value.has_value())
        {
            my_settings.hash_size_mb = std::clamp (*value, 1, 1024);

            // The running search holds the table, so it has to finish first.
            waitForSearchThread();
            my_transposition_table = TranspositionTable::fromMegabytes (my_settings.hash_size_mb);
        }
        else if (option_name == "depth" && value.has_value())
        {
            my_settings.default_depth = std::clamp (*value, 1, Max_Search_Depth);
        }
        else if (option_name == "move overhead" && value.has_value())
        {
            my_settings.move_overhead_ms =
                std::clamp (*value, 0, UciSettings::Max_Move_Overhead_Ms);
        }
    }

    void UciInterface::handleStop()
    {
        my_search_request.store (SearchRequest::Stop);
    }

    void UciInterface::handleQuit()
    {
        waitForSearchThread();
        my_quit_requested = true;
    }

    auto
    UciInterface::tokenizeCommand (const string& line)
        -> vector<string>
    {
        std::istringstream iss (line);
        vector<string> tokens;
        string token;

        while (iss >> token)
        {
            tokens.push_back (token);
        }

        return tokens;
    }

    void UciInterface::sendEngineInfo()
    {
        writeLine ("option name Hash type spin default 16 min 1 max 1024");
        writeLine ("option name Depth type spin default " + std::to_string (Default_Max_Depth)
                  + " min 1 max " + std::to_string (Max_Search_Depth));
        writeLine ("option name Move Overhead type spin default "
                  + std::to_string (UciSettings::Default_Move_Overhead_Ms)
                  + " min 0 max " + std::to_string (UciSettings::Max_Move_Overhead_Ms));
    }

    auto
    UciInterface::applyMoves (
        nonnull<Game> game,
        vector<string>::const_iterator first,
        vector<string>::const_iterator last
    ) -> bool
    {
        for (auto it = first; it != last; ++it)
        {
            auto move = parseUciMove (*game, *it);
            if (!move.has_value())
            {
                writeLine ("info string Unparseable move in position: " + *it);
                return false;
            }

            auto legal_moves = game->getLegalMoves();
            if (std::find (legal_moves.begin(), legal_moves.end(), *move) == legal_moves.end())
            {
                writeLine ("info string Illegal move in position: " + *it);
                return false;
            }

            game->move (*move);
        }

        return true;
    }

    auto
    UciInterface::parseUciMove (const Game& game, const string& uci_move)
        -> optional<Move>
    {
        if (uci_move.length() < 4)
            return nullopt;

        auto src_coord = parseCoord (uci_move.substr (0, 2));
        auto dst_coord = parseCoord (uci_move.substr (2, 2));
        if (!src_coord.has_value() || !dst_coord.has_value())
            return nullopt;

        optional<Piece> promoted_piece = nullopt;
        if (uci_move.length() == 5)
        {
            char promotion_char = uci_move[4];
            switch (wisdom::toLower (promotion_char))
            {
                case 'q': promoted_piece = Piece::Queen; break;
                case 'r': promoted_piece = Piece::Rook; break;
                case 'b': promoted_piece = Piece::Bishop; break;
                case 'n': promoted_piece = Piece::Knight; break;
                default: return nullopt;
            }
        }

        return game.mapCoordinatesToMove (
            *src_coord,
            *dst_coord,
            promoted_piece
        );
    }

    auto
    UciInterface::moveToUci (const Move& move)
        -> string
    {
        string result;
        result += asString (move.getSrc());
        result += asString (move.getDst());

        if (move.isPromoting())
        {
            char piece_char = wisdom::toLower (pieceToChar (move.getPromotedPiece()));
            result += piece_char;
        }

        return result;
    }

    void UciInterface::sendBestMove (const optional<Move>& move)
    {
        my_events.send ({
            UciEvent::Kind::Output,
            "bestmove " + (move ? moveToUci (*move) : string { "0000" })
        });
    }

    auto
    UciInterface::buildNotifier()
        -> MoveTimer::PeriodicFunction
    {
        return [this] (nonnull<MoveTimer> timer)
        {
            auto request = my_search_request.load();
            if (request == SearchRequest::Cancel)
            {
                timer->setCancelled (true);
            }
            else if (request == SearchRequest::Stop)
            {
                // "stop" means the time is up: the search ends through its
                // normal timeout and keeps the last completed depth.
                timer->setTimeLimit (chrono::milliseconds { 0 });
            }
        };
    }

    auto
    makeUciLogger (bool debug_enabled)
        -> std::shared_ptr<Logger>
    {
        return std::make_shared<UciLogger> (debug_enabled);
    }
}
