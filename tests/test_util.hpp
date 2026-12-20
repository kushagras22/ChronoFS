#pragma once
// Minimal test helpers, so the project keeps zero third-party dependencies.
#include <filesystem>
#include <fstream>
#include <functional>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace test
{
    using Case = std::pair<std::string, std::function<void()>>;

    inline std::vector<Case> &cases()
    {
        static std::vector<Case> all;
        return all;
    }

    struct Register
    {
        Register(const std::string &name, std::function<void()> fn) { cases().push_back({name, std::move(fn)}); }
    };

    // A temporary folder that is removed when the test ends.
    class TempDir
    {
    public:
        explicit TempDir(const std::string &name)
            : path_(std::filesystem::temp_directory_path() / ("chronofs_test_" + name))
        {
            std::filesystem::remove_all(path_);
            std::filesystem::create_directories(path_);
        }
        ~TempDir()
        {
            std::error_code ec;
            std::filesystem::remove_all(path_, ec);
        }
        const std::filesystem::path &path() const { return path_; }

        void write(const std::string &rel, const std::string &data) const
        {
            std::filesystem::create_directories((path_ / rel).parent_path());
            std::ofstream(path_ / rel, std::ios::binary) << data;
        }
        std::string read(const std::string &rel) const
        {
            std::ifstream f(path_ / rel, std::ios::binary);
            std::ostringstream out;
            out << f.rdbuf();
            return out.str();
        }

    private:
        std::filesystem::path path_;
    };
}

#define TEST(name)                                        \
    static void name();                                   \
    static const test::Register register_##name(#name, name); \
    static void name()

#define CHECK(condition)                                                                        \
    do                                                                                          \
    {                                                                                           \
        if (!(condition))                                                                       \
            throw std::runtime_error(std::string(__FILE__) + ":" + std::to_string(__LINE__) +   \
                                     ": check failed: " #condition);                            \
    } while (false)
