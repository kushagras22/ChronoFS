#include "test_util.hpp"
#include "vcs/Repository.hpp"

using test::TempDir;
using vcs::Repository;

static std::string stateOf(const Repository &repo, const std::string &path)
{
    for (const auto &entry : repo.status())
        if (entry.path == path)
            return entry.state;
    return "";
}

TEST(status_tracks_file_lifecycle)
{
    TempDir dir("status");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    CHECK(stateOf(repo, "a.txt") == "untracked");
    CHECK(repo.addPath("a.txt"));
    CHECK(stateOf(repo, "a.txt") == "staged");
    dir.write("a.txt", "two\n");
    CHECK(stateOf(repo, "a.txt") == "modified");
    CHECK(repo.fsRemove("a.txt"));
    CHECK(stateOf(repo, "a.txt") == "deleted");
}

TEST(add_rejects_missing_file)
{
    TempDir dir("missing");
    Repository repo(dir.path());
    CHECK(repo.init());
    CHECK(!repo.addPath("nope.txt"));
}

// The second commit used to crash, because it is the first one with a parent.
TEST(log_lists_commits_newest_first)
{
    TempDir dir("log");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    auto first = repo.commit("first", "tester");
    dir.write("a.txt", "two\n");
    CHECK(repo.addPath("a.txt"));
    auto second = repo.commit("second", "tester");
    CHECK(first && second && *first != *second);
    CHECK(repo.resolveHEAD() == second);

    auto log = repo.log();
    CHECK(log.size() == 2);
    CHECK(log[0].find("second") != std::string::npos);
    CHECK(log[1].find("first") != std::string::npos);
}

TEST(checkout_restores_nested_files)
{
    TempDir dir("checkout");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    dir.write("docs/guide/b.txt", "nested\n");
    CHECK(repo.addPath("a.txt"));
    CHECK(repo.addPath("docs/guide/b.txt"));
    auto first = repo.commit("first", "tester");
    dir.write("a.txt", "two\n");
    dir.write("docs/guide/b.txt", "changed\n");
    CHECK(repo.addPath("a.txt"));
    CHECK(repo.addPath("docs/guide/b.txt"));
    CHECK(repo.commit("second", "tester").has_value());

    CHECK(repo.checkout(*first));
    CHECK(dir.read("a.txt") == "one\n");
    CHECK(dir.read("docs/guide/b.txt") == "nested\n");
    CHECK(!repo.checkout("not-a-commit"));
}

TEST(diff_compares_working_index_and_commits)
{
    TempDir dir("diff");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    auto first = repo.commit("first", "tester");
    CHECK(first.has_value());
    CHECK(repo.diff("HEAD", "INDEX") == "(no differences)\n");

    dir.write("a.txt", "two\n");
    auto changes = repo.diff("INDEX", "WORKING");
    CHECK(changes.find("-one\n+two\n") != std::string::npos);
    CHECK(repo.diff(*first, "WORKING") == changes);
}

TEST(file_helpers_create_move_and_remove)
{
    TempDir dir("helpers");
    Repository repo(dir.path());
    CHECK(repo.fsMkdirs("x/y"));
    CHECK(repo.fsTouch("x/y/a.txt"));
    CHECK(repo.fsMove("x/y/a.txt", "z/b.txt"));
    CHECK(!std::filesystem::exists(dir.path() / "x/y/a.txt"));
    CHECK(std::filesystem::exists(dir.path() / "z/b.txt"));
    CHECK(repo.fsRemove("z/b.txt"));
    CHECK(!std::filesystem::exists(dir.path() / "z/b.txt"));
}
