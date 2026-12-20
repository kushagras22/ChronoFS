#include "test_util.hpp"

int main()
{
    int failed = 0;
    for (const auto &c : test::cases())
    {
        try
        {
            c.second();
            std::cout << "[PASS] " << c.first << "\n";
        }
        catch (const std::exception &e)
        {
            ++failed;
            std::cout << "[FAIL] " << c.first << "\n       " << e.what() << "\n";
        }
    }
    std::cout << test::cases().size() - failed << "/" << test::cases().size() << " tests passed\n";
    return failed == 0 ? 0 : 1;
}
