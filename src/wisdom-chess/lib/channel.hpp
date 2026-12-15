#pragma once

#include <condition_variable>
#include <deque>
#include <mutex>

#include "wisdom-chess/lib/optional.hpp"
#include "wisdom-chess/lib/types.hpp"

namespace wisdom
{
    /**
     * A queue that passes values from any number of sending threads to a
     * receiving thread, in the order they were sent.
     */
    template <typename T>
    class Channel
    {
    public:
        Channel() = default;

        Channel (const Channel&) = delete;
        auto operator= (const Channel&) -> Channel& = delete;

        void send (T value)
        {
            {
                std::lock_guard lock { my_mutex };
                my_values.push_back (std::move (value));
            }
            my_sent.notify_one();
        }

        // Waits for the next value.
        [[nodiscard]] auto
        receive()
            -> T
        {
            std::unique_lock lock { my_mutex };
            my_sent.wait (lock, [this]() { return !my_values.empty(); });
            return takeFront();
        }

        // The next value, or none when nothing is waiting.
        [[nodiscard]] auto
        tryReceive()
            -> optional<T>
        {
            std::lock_guard lock { my_mutex };
            if (my_values.empty())
                return nullopt;
            return takeFront();
        }

    private:
        [[nodiscard]] auto
        takeFront()
            -> T
        {
            T value = std::move (my_values.front());
            my_values.pop_front();
            return value;
        }

        std::mutex my_mutex;
        std::condition_variable my_sent;
        std::deque<T> my_values;
    };
}
