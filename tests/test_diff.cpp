#include "test_util.hpp"
#include "vcs/Diff.hpp"

static std::string render(const std::string &a, const std::string &b)
{
    std::string out;
    for (const auto &line : vcs::diffText(a, b))
        out += line.tag + line.text + "\n";
    return out;
}

TEST(diff_identical_text_has_no_changes)
{
    CHECK(render("a\nb\n", "a\nb\n") == " a\n b\n");
}

TEST(diff_shows_changed_and_added_lines)
{
    CHECK(render("a\nb\nc\n", "a\nB\nc\nd\n") == " a\n-b\n+B\n c\n+d\n");
}

TEST(diff_handles_empty_sides)
{
    CHECK(render("", "a\n") == "+a\n");
    CHECK(render("a\n", "") == "-a\n");
}
