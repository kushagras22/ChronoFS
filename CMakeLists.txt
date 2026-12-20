cmake_minimum_required(VERSION 3.10)

# Project details
project(chronofs VERSION 1.0 LANGUAGES CXX)

# Use modern C++ standard
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# Output directory for binaries
set(CMAKE_RUNTIME_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR})

# Gather all source files
file(GLOB_RECURSE SOURCES
    ${PROJECT_SOURCE_DIR}/src/*.cpp
)
file(GLOB_RECURSE HEADERS
    ${PROJECT_SOURCE_DIR}/src/*.hpp
)

# Create the executable
add_executable(chronofs ${SOURCES} ${HEADERS})

# Include directories for header files
target_include_directories(chronofs PRIVATE
    ${PROJECT_SOURCE_DIR}/src
)

# Extra compiler warnings (optional but useful)
if (MSVC)
    target_compile_options(chronofs PRIVATE /W4 /permissive-)
else()
    target_compile_options(chronofs PRIVATE -Wall -Wextra -pedantic)
endif()

if (MINGW)
    target_link_libraries(chronofs PRIVATE stdc++fs)
endif()

# Tests: build everything except the CLI entry point into a test runner
include(CTest)
if (BUILD_TESTING)
    set(LIB_SOURCES ${SOURCES})
    list(FILTER LIB_SOURCES EXCLUDE REGEX "src/cli/main\\.cpp$")
    file(GLOB TEST_SOURCES ${PROJECT_SOURCE_DIR}/tests/*.cpp)

    add_executable(chronofs_tests ${LIB_SOURCES} ${TEST_SOURCES})
    target_include_directories(chronofs_tests PRIVATE ${PROJECT_SOURCE_DIR}/src)
    if (MINGW)
        target_link_libraries(chronofs_tests PRIVATE stdc++fs)
    endif()

    add_test(NAME unit_tests COMMAND chronofs_tests)
    add_test(NAME cli_smoke_test COMMAND chronofs)
    add_test(NAME cli_unknown_command_fails COMMAND chronofs no-such-command)
    set_tests_properties(cli_unknown_command_fails PROPERTIES WILL_FAIL TRUE)
endif()
