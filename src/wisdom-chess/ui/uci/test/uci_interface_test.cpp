#include <sstream>

#include <doctest/doctest.h>

#include "wisdom-chess/ui/uci/uci_interface.hpp"

using namespace wisdom;

namespace
{
    [[nodiscard]] auto
    runScript (const string& script)
        -> string
    {
        std::istringstream input { script };
        std::ostringstream output;
        {
            UciInterface uci { &input, &output };
            uci.run();
        }
        return output.str();
    }
}

TEST_CASE( "The UCI interface writes to the stream it was given" )
{
    auto output = runScript ("uci\nisready\nquit\n");

    CHECK( output.starts_with ("id name Wisdom Chess\n") );
    CHECK( output.ends_with ("uciok\nreadyok\n") );
}

TEST_CASE( "A search's info lines come before its bestmove" )
{
    auto output = runScript (
        "position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1\ngo depth 2\nstop\nquit\n"
    );

    CHECK( output.starts_with ("info ") );
    CHECK( output.ends_with ("bestmove a1a8\n") );
}

TEST_CASE( "A stopped search answers when the input ends without quit" )
{
    auto output = runScript ("position startpos\ngo infinite\nstop\n");

    CHECK( output.find ("bestmove ") != string::npos );
}

TEST_CASE( "Nothing after quit is answered" )
{
    auto output = runScript ("quit\nisready\n");

    CHECK( output.empty() );
}
