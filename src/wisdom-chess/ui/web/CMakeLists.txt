# The web frontend: a Vite package with no runtime dependency.
if(WISDOM_CHESS_REACT_BUILD_INTEGRATED)
    find_program(NODE_EXECUTABLE NAMES node nodejs)
    find_program(NPM_EXECUTABLE NAMES npm)

    if(NOT NODE_EXECUTABLE)
        message(FATAL_ERROR "Node.js executable not found. Please install Node.js or set NODE_EXECUTABLE.")
    endif()

    if(NOT NPM_EXECUTABLE)
        message(FATAL_ERROR "npm executable not found. Please install npm or set NPM_EXECUTABLE.")
    endif()

    add_custom_target(
        wisdom-chess-web-ui-install
        COMMAND ${NPM_EXECUTABLE} install
        WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
        COMMENT "Installing web frontend dependencies"
    )

    add_custom_target(
        wisdom-chess-web-ui-build
        COMMAND ${NPM_EXECUTABLE} run build
        WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
        COMMENT "Building web frontend"
        DEPENDS wisdom-chess-web-ui-install wisdom-chess-web-ui-public-dev
    )

    add_custom_target(
        wisdom-chess-web-ui-dev
        COMMAND ${NPM_EXECUTABLE} run dev
        WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}
        COMMENT "Starting web frontend development server"
        DEPENDS wisdom-chess-web-ui-install wisdom-chess-web-ui-public-dev
    )

    add_custom_target(
        wisdom-chess-web-ui ALL
        DEPENDS wisdom-chess-web-ui-build
    )
else()
    add_custom_target(
        wisdom-chess-web-ui
        COMMAND ${CMAKE_COMMAND} -E echo "The web frontend's integrated build is disabled. Enable with -DWISDOM_CHESS_REACT_BUILD_INTEGRATED=ON"
    )
endif()

# Copy the WASM files into public/ for development. The marker file stands
# for them, since their names carry a hash.
add_custom_command(
    COMMENT "Updating files in web/public for development"
    DEPENDS wisdom-chess-web
    OUTPUT ${CMAKE_CURRENT_SOURCE_DIR}/public/.wasm-files-copied
    COMMAND ${CMAKE_COMMAND} -E copy
        ${CMAKE_CURRENT_BINARY_DIR}/../wasm/hashed/wisdom-chess-load.js
        ${CMAKE_CURRENT_SOURCE_DIR}/public/wisdom-chess-load.js
    COMMAND ${CMAKE_COMMAND}
        -DSOURCE_DIR=${CMAKE_CURRENT_BINARY_DIR}/../wasm/hashed
        -DDEST_DIR=${CMAKE_CURRENT_SOURCE_DIR}/public
        -P ${CMAKE_SOURCE_DIR}/cmake/CopyHashedFiles.cmake
    COMMAND ${CMAKE_COMMAND} -E copy
        ${CMAKE_CURRENT_BINARY_DIR}/../wasm/glue.js
        ${CMAKE_CURRENT_SOURCE_DIR}/public/glue.js
    COMMAND ${CMAKE_COMMAND} -E touch ${CMAKE_CURRENT_SOURCE_DIR}/public/.wasm-files-copied
)

add_custom_target(
    wisdom-chess-web-ui-public-dev
    ALL
    DEPENDS ${CMAKE_CURRENT_SOURCE_DIR}/public/.wasm-files-copied
)

# The deployed frontend is the only one installed to share/wisdom-chess/web.
if(WISDOM_CHESS_REACT_BUILD_INTEGRATED)
    install(DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}/dist/
        DESTINATION ${CMAKE_INSTALL_PREFIX}/share/wisdom-chess/web
        OPTIONAL  # Only install if dist directory exists
    )
endif()
