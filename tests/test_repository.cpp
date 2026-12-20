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

static bool isClean(const Repository &repo)
{
    auto s = repo.status();
    return s.size() == 1 && s[0].state == "clean";
}

// Constructing a Repository used to create .chronofs, so every folder looked initialized.
TEST(repository_is_not_created_until_init)
{
    TempDir dir("noinit");
    Repository repo(dir.path());
    CHECK(!repo.isInitialized());
    repo.status();
    CHECK(!std::filesystem::exists(dir.path() / ".chronofs"));
    CHECK(repo.init());
    CHECK(repo.isInitialized());
}

// Status used to compare only with the index, so committed files stayed "staged".
TEST(status_compares_against_head)
{
    TempDir dir("statushead");
    Repository repo(dir.path());
    CHECK(repo.init());
    CHECK(isClean(repo));

    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    CHECK(repo.commit("first", "tester").has_value());
    CHECK(isClean(repo));

    dir.write("a.txt", "two\n");
    CHECK(stateOf(repo, "a.txt") == "modified");
    CHECK(repo.addPath("a.txt"));
    CHECK(stateOf(repo, "a.txt") == "staged");
    CHECK(repo.commit("second", "tester").has_value());
    CHECK(isClean(repo));
}

// Checkout used to delete everything in the folder, untracked files included.
TEST(checkout_keeps_untracked_files)
{
    TempDir dir("untracked");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    auto first = repo.commit("first", "tester");
    dir.write("docs/b.txt", "tracked\n");
    CHECK(repo.addPath("docs/b.txt"));
    CHECK(repo.commit("second", "tester").has_value());
    dir.write("notes.txt", "mine\n");
    dir.write("scratch/c.txt", "also mine\n");

    std::string why;
    CHECK(repo.checkout(*first, &why));
    CHECK(dir.read("notes.txt") == "mine\n");
    CHECK(dir.read("scratch/c.txt") == "also mine\n");
    CHECK(dir.read("a.txt") == "one\n");
    CHECK(!std::filesystem::exists(dir.path() / "docs/b.txt"));
    CHECK(!std::filesystem::exists(dir.path() / "docs")); // emptied folder is pruned
}

TEST(checkout_refuses_to_lose_work)
{
    TempDir dir("refuse");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    auto first = repo.commit("first", "tester");
    dir.write("b.txt", "committed\n");
    CHECK(repo.addPath("b.txt"));
    auto second = repo.commit("second", "tester");

    // Uncommitted change to a tracked file.
    dir.write("a.txt", "edited\n");
    std::string why;
    CHECK(!repo.checkout(*first, &why));
    CHECK(why.find("a.txt") != std::string::npos);
    CHECK(dir.read("a.txt") == "edited\n");
    CHECK(repo.resolveHEAD() == second);

    // Untracked file in the way of a file the target would write.
    dir.write("a.txt", "one\n");
    CHECK(repo.checkout(*first));
    dir.write("b.txt", "different\n");
    CHECK(!repo.checkout("main", &why));
    CHECK(why.find("b.txt") != std::string::npos);
    CHECK(dir.read("b.txt") == "different\n");
    CHECK(repo.resolveHEAD() == first);

    CHECK(!repo.checkout("not-a-commit", &why));
    CHECK(!repo.checkout("../HEAD", &why));
}

// Checkout used to leave HEAD and the index pointing at the old commit.
TEST(checkout_moves_head_and_index)
{
    TempDir dir("headindex");
    Repository repo(dir.path());
    CHECK(repo.init());

    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    auto first = repo.commit("first", "tester");
    dir.write("a.txt", "two\n");
    dir.write("b.txt", "new\n");
    CHECK(repo.addPath("a.txt"));
    CHECK(repo.addPath("b.txt"));
    auto second = repo.commit("second", "tester");

    CHECK(repo.checkout(*first));
    CHECK(repo.resolveHEAD() == first);
    CHECK(repo.currentHeadRef().empty()); // detached
    CHECK(isClean(repo));
    CHECK(repo.log().size() == 1);
    CHECK(repo.diff("HEAD", "INDEX") == "(no differences)\n");

    // Committing while detached advances HEAD, not the branch.
    dir.write("a.txt", "side\n");
    CHECK(repo.addPath("a.txt"));
    auto side = repo.commit("side", "tester");
    CHECK(repo.resolveHEAD() == side);
    CHECK(repo.readRef("refs/heads/main") == second);
    CHECK(repo.log().size() == 2);

    CHECK(repo.checkout("main"));
    CHECK(repo.currentHeadRef() == "refs/heads/main");
    CHECK(repo.resolveHEAD() == second);
    CHECK(dir.read("a.txt") == "two\n");
    CHECK(dir.read("b.txt") == "new\n");
    CHECK(isClean(repo));
}

static size_t objectCount(const TempDir &dir)
{
    size_t n = 0;
    for (const auto &e : std::filesystem::directory_iterator(dir.path() / ".chronofs" / "objects"))
        n += e.is_regular_file() ? 1 : 0;
    return n;
}

// Adding a directory used to fail outright.
TEST(add_stages_directories)
{
    TempDir dir("adddir");
    Repository repo(dir.path());
    CHECK(repo.init());
    dir.write("docs/a.txt", "a\n");
    dir.write("docs/sub/b.txt", "b\n");
    dir.write("top.txt", "top\n");

    CHECK(repo.addPath("docs"));
    CHECK(stateOf(repo, "docs/a.txt") == "staged");
    CHECK(stateOf(repo, "docs/sub/b.txt") == "staged");
    CHECK(stateOf(repo, "top.txt") == "untracked");

    CHECK(repo.addPath("."));
    CHECK(stateOf(repo, "top.txt") == "staged");

    CHECK(!repo.addPath(".."));
    CHECK(!repo.addPath(".chronofs"));
    CHECK(!repo.addPath("docs/missing"));
}

// Status and diff used to write a blob for every working file they looked at.
TEST(status_and_diff_store_nothing)
{
    TempDir dir("readonly");
    Repository repo(dir.path());
    CHECK(repo.init());
    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    CHECK(repo.commit("first", "tester").has_value());

    dir.write("a.txt", "two\n");
    dir.write("new.txt", "hello\n");
    auto before = objectCount(dir);
    CHECK(stateOf(repo, "a.txt") == "modified");
    auto changes = repo.diff("HEAD", "WORKING");
    CHECK(objectCount(dir) == before);

    // WORKING content now comes from disk, so the diff must still show it.
    CHECK(changes.find("-one\n+two\n") != std::string::npos);
    CHECK(changes.find("+hello\n") != std::string::npos);
    CHECK(repo.diff("WORKING", "HEAD").find("-hello\n") != std::string::npos);
    CHECK(repo.diff("nope", "WORKING") == "Left side not found\n");
}

// Log used to print the raw epoch seconds.
TEST(log_shows_readable_date)
{
    TempDir dir("logdate");
    Repository repo(dir.path());
    CHECK(repo.init());
    dir.write("a.txt", "one\n");
    CHECK(repo.addPath("a.txt"));
    CHECK(repo.commit("first", "tester").has_value());

    auto entry = repo.log()[0];
    auto at = entry.find("Date:   ");
    CHECK(at != std::string::npos);
    auto date = entry.substr(at + 8, entry.find('\n', at) - at - 8);
    CHECK(date.find(':') != std::string::npos);
    CHECK(date.find_first_not_of("0123456789") != std::string::npos);
}

// Adding a path used to ignore tracked files that had been deleted or moved away.
TEST(add_stages_deletions)
{
    TempDir dir("adddelete");
    Repository repo(dir.path());
    CHECK(repo.init());
    dir.write("docs/sub/a.txt", "a\n");
    dir.write("docs/keep.txt", "keep\n");
    dir.write("gone.txt", "bye\n");
    CHECK(repo.addPath("."));
    CHECK(repo.commit("first", "tester").has_value());

    // Moved file: the directory add records both sides of the move.
    CHECK(repo.fsMove("docs/sub/a.txt", "docs/b.txt"));
    CHECK(repo.addPath("docs"));
    CHECK(stateOf(repo, "docs/b.txt") == "staged");
    CHECK(stateOf(repo, "docs/sub/a.txt") == "deleted");
    CHECK(stateOf(repo, "docs/keep.txt") == "");
    CHECK(repo.commit("move", "tester").has_value());
    CHECK(isClean(repo));

    // A deleted file can be staged by its own name.
    CHECK(repo.fsRemove("gone.txt"));
    CHECK(repo.addPath("gone.txt"));
    CHECK(repo.commit("remove", "tester").has_value());
    CHECK(isClean(repo));
    CHECK(!repo.addPath("gone.txt")); // no longer on disk or in the index
}
