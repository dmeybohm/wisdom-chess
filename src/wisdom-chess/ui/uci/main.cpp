#include <iostream>

#include "wisdom-chess/ui/uci/uci_interface.hpp"
#include "wisdom-chess/lib/logger.hpp"

auto
main()
    -> int
{
    wisdom::setEmergencyLogger (wisdom::makeUciLogger (false));
    wisdom::installEmergencyTerminateHandler();

    wisdom::UciInterface uci { &std::cin, &std::cout };
    uci.run();
    return 0;
}
