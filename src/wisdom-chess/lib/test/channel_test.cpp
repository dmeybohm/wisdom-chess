#include <thread>

#include "wisdom-chess/lib/channel.hpp"

#include "wisdom-chess-tests.hpp"

using namespace wisdom;

TEST_CASE( "A channel receives values in the order they were sent" )
{
    Channel<string> channel;
    channel.send ("first");
    channel.send ("second");

    CHECK( channel.receive() == "first" );
    CHECK( channel.receive() == "second" );
}

TEST_CASE( "tryReceive on an empty channel returns nothing" )
{
    Channel<int> channel;
    CHECK( !channel.tryReceive().has_value() );

    channel.send (3);
    auto value = channel.tryReceive();
    REQUIRE( value.has_value() );
    CHECK( *value == 3 );
    CHECK( !channel.tryReceive().has_value() );
}

TEST_CASE( "A channel passes values from several threads" )
{
    Channel<int> channel;
    constexpr int Per_Thread = 1000;

    auto send_all = [&channel] (int first)
    {
        for (int i = 0; i < Per_Thread; i++)
            channel.send (first + i);
    };
    std::thread low_sender { send_all, 0 };
    std::thread high_sender { send_all, Per_Thread };

    // Each sender's values arrive in its own order.
    int next_from_first = 0;
    int next_from_second = Per_Thread;
    for (int received = 0; received < 2 * Per_Thread; received++)
    {
        int value = channel.receive();
        if (value < Per_Thread)
            CHECK( value == next_from_first++ );
        else
            CHECK( value == next_from_second++ );
    }

    low_sender.join();
    high_sender.join();
    CHECK( !channel.tryReceive().has_value() );
}
