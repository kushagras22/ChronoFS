#include "vcs/Repository.hpp"
#include "fs/FileOps.hpp"
#include "vcs/Diff.hpp"
#include <algorithm>
#include <cctype>
#include <fstream>
#include <functional>
#include <sstream>
#include <chrono>
#include <ctime>
#include <map>
#include <set>

namespace vcs
{

    Repository::Repository(const fs::path &root)
        : root_(fs::absolute(root)), store_(root_), index_(root_) {}

    bool Repository::init()
    {
        if (isInitialized())
            return true;
        std::filesystem::create_directories(store_.objectsDir());
        std::filesystem::create_directories(refsHeadsDir());
        writeFile(headFile(), "ref: refs/heads/main\n");
        writeFile(refsHeadsDir() / "main", ""); // unborn branch
        index_.load();
        index_.save();
        return true;
    }

    bool Repository::isInitialized() const { return std::filesystem::exists(dotDir()); }

    std::string Repository::currentHeadRef() const
    {
        std::string s;
        if (!readFile(headFile(), s))
            return "";
        if (s.rfind("ref: ", 0) == 0)
        {
            std::string ref = s.substr(5);
            if (!ref.empty() && ref.back() == '\n')
                ref.pop_back();
            return ref;
        }
        return "";
    }

    bool Repository::setHeadRef(const std::string &refPath)
    {
        return writeFile(headFile(), "ref: " + refPath + "\n");
    }

    bool Repository::updateRef(const std::string &refPath, const std::string &commitHash)
    {
        return writeFile(dotDir() / refPath, commitHash + "\n");
    }

    std::optional<std::string> Repository::readRef(const std::string &refPath) const
    {
        std::string s;
        if (!readFile(dotDir() / refPath, s))
            return std::nullopt;
        if (!s.empty() && s.back() == '\n')
            s.pop_back();
        if (s.empty())
            return std::nullopt;
        return s;
    }

    std::optional<std::string> Repository::resolveHEAD() const
    {
        auto ref = currentHeadRef();
        if (!ref.empty())
            return readRef(ref);
        // Detached HEAD (after checking out a commit): HEAD holds the hash itself.
        std::string s;
        if (!readFile(headFile(), s))
            return std::nullopt;
        while (!s.empty() && (s.back() == '\n' || s.back() == '\r'))
            s.pop_back();
        if (s.empty())
            return std::nullopt;
        return s;
    }

    bool Repository::readFile(const fs::path &p, std::string &out)
    {
        return fsops::readFile(p, out);
    }
    bool Repository::writeFile(const fs::path &p, const std::string &data)
    {
        return fsops::writeFile(p, data);
    }

    // Stages a file, or every file under a directory ("." for the whole tree).
    // Tracked files under the path that are gone from disk are staged as deleted.
    bool Repository::addPath(const fs::path &relPath)
    {
        auto rel = relPath.lexically_normal();
        if (rel.empty() || rel.is_absolute() || *rel.begin() == ".." || *rel.begin() == ".chronofs")
            return false;
        std::string relStr = rel == "." ? "" : rel.generic_string();
        while (!relStr.empty() && relStr.back() == '/')
            relStr.pop_back();
        std::string prefix = relStr.empty() ? "" : relStr + "/";
        auto covers = [&](const std::string &f)
        { return relStr.empty() || f == relStr || f.compare(0, prefix.size(), prefix) == 0; };

        std::vector<std::string> files;
        auto working = workingFiles();
        for (const auto &f : working)
            if (covers(f))
                files.push_back(f);

        index_.load();
        std::vector<std::string> gone;
        for (const auto &kv : index_.entries())
            if (covers(kv.first) && !working.count(kv.first))
                gone.push_back(kv.first);

        if (files.empty() && gone.empty())
            return false; // nothing on disk or in the index at this path
        for (const auto &f : files)
        {
            std::string data;
            if (!fsops::readFile(root_ / f, data))
                return false;
            index_.add(f, "100644", store_.writeBlob(data));
        }
        for (const auto &f : gone)
            index_.remove(f);
        return index_.save();
    }

    static std::vector<std::pair<std::string, IndexEntry>> sortIndexEntries(const std::unordered_map<std::string, IndexEntry> &m)
    {
        std::vector<std::pair<std::string, IndexEntry>> v(m.begin(), m.end());
        std::sort(v.begin(), v.end(), [](auto &a, auto &b)
                  { return a.first < b.first; });
        return v;
    }

    void Repository::writeTreeRecursive(const std::vector<std::pair<std::string, IndexEntry>> &items,
                                        size_t start, size_t end, const std::string &dirPrefix,
                                        std::string &treeHash) const
    {
        std::map<std::string, std::vector<std::pair<std::string, IndexEntry>>> children;
        std::vector<TreeEntry> entries;
        for (size_t i = start; i < end; i++)
        {
            auto rel = items[i].first;
            if (rel.compare(0, dirPrefix.size(), dirPrefix) != 0)
                continue;
            auto rest = rel.substr(dirPrefix.size());
            auto pos = rest.find('/');
            if (pos == std::string::npos)
            {
                entries.push_back(TreeEntry{"100644", rest, items[i].second.hash});
            }
            else
            {
                std::string child = rest.substr(0, pos);
                children[child].push_back(items[i]);
            }
        }
        for (auto &kv : children)
        {
            std::string childDir = dirPrefix + kv.first + "/";
            std::string subHash;
            writeTreeRecursive(items, start, end, childDir, subHash);
            entries.push_back(TreeEntry{"040000", kv.first, subHash});
        }
        treeHash = store_.writeTree(entries);
    }

    std::string Repository::buildTreeFromIndex() const
    {
        auto items = sortIndexEntries(index_.entries());
        std::string rootHash;
        writeTreeRecursive(items, 0, items.size(), "", rootHash);
        return rootHash;
    }

    std::optional<std::string> Repository::blobHashOfCommitPath(const std::string &commitHash, const std::string &relPath) const
    {
        std::string treeHash, parent, author, msg;
        long long ts = 0;
        if (!store_.readCommit(commitHash, treeHash, parent, author, ts, msg))
            return std::nullopt;
        std::string currentTree = treeHash;
        std::istringstream pathSS(relPath);
        std::string segment;
        std::vector<std::string> parts;
        while (std::getline(pathSS, segment, '/'))
            if (!segment.empty())
                parts.push_back(segment);
        for (size_t i = 0; i < parts.size(); i++)
        {
            std::vector<TreeEntry> entries;
            if (!store_.readTree(currentTree, entries))
                return std::nullopt;
            bool found = false;
            for (auto &e : entries)
            {
                if (e.name == parts[i])
                {
                    if (i + 1 == parts.size())
                    {
                        if (e.mode == "100644")
                            return e.hash;
                        else
                            return std::nullopt;
                    }
                    else
                    {
                        if (e.mode == "040000")
                        {
                            currentTree = e.hash;
                            found = true;
                            break;
                        }
                        else
                            return std::nullopt;
                    }
                }
            }
            if (!found && i + 1 < parts.size())
                return std::nullopt;
        }
        return std::nullopt;
    }

    std::optional<std::string> Repository::workingBlobHash(const fs::path &relPath) const
    {
        auto abs = root_ / relPath;
        if (!std::filesystem::exists(abs) || std::filesystem::is_directory(abs))
            return std::nullopt;
        std::string data;
        if (!fsops::readFile(abs, data))
            return std::nullopt;
        return store_.hashBlob(data);
    }

    std::optional<std::string> Repository::commit(const std::string &message, const std::string &author)
    {
        index_.load();
        auto treeHash = buildTreeFromIndex();
        auto parent = headCommit().value_or("");
        long long ts = std::chrono::duration_cast<std::chrono::seconds>(
                           std::chrono::system_clock::now().time_since_epoch())
                           .count();
        auto commitHash = store_.writeCommit(treeHash, parent, author, ts, message);
        auto ref = currentHeadRef();
        std::string headRaw;
        if (ref.empty() && !readFile(headFile(), headRaw))
        {
            ref = "refs/heads/main";
            setHeadRef(ref);
        }
        if (ref.empty())
            writeFile(headFile(), commitHash + "\n"); // detached: advance HEAD itself
        else
            updateRef(ref, commitHash);
        return commitHash;
    }

    std::optional<std::map<std::string, std::string>> Repository::commitFiles(const std::string &commitHash) const
    {
        std::string tree, parent, author, msg;
        long long ts = 0;
        if (!store_.readCommit(commitHash, tree, parent, author, ts, msg))
            return std::nullopt;
        std::map<std::string, std::string> files;
        std::function<void(const std::string &, const std::string &)> walk = [&](const std::string &th, const std::string &prefix)
        {
            std::vector<TreeEntry> entries;
            if (!store_.readTree(th, entries))
                return;
            for (auto &e : entries)
            {
                if (e.mode == "040000")
                    walk(e.hash, prefix + e.name + "/");
                else
                    files[prefix + e.name] = e.hash;
            }
        };
        walk(tree, "");
        return files;
    }

    std::map<std::string, std::string> Repository::headFiles() const
    {
        auto head = headCommit();
        if (!head)
            return {};
        return commitFiles(*head).value_or(std::map<std::string, std::string>{});
    }

    std::set<std::string> Repository::workingFiles() const
    {
        std::set<std::string> working;
        for (auto it = std::filesystem::recursive_directory_iterator(root_);
             it != std::filesystem::recursive_directory_iterator(); ++it)
        {
            const auto &p = *it;
            if (p.is_directory())
            {
                if (p.path().filename() == ".chronofs")
                    it.disable_recursion_pending();
                continue;
            }
            working.insert(std::filesystem::relative(p.path(), root_).generic_string());
        }
        return working;
    }

    bool Repository::checkout(const std::string &target, std::string *error)
    {
        auto fail = [&](const std::string &why)
        {
            if (error)
                *error = why;
            return false;
        };

        // Only plain names: a hash or branch name is used as a path inside .chronofs.
        bool plainName = !target.empty() && std::all_of(target.begin(), target.end(), [](unsigned char c)
                                                        { return std::isalnum(c) || c == '-' || c == '_'; });
        if (!plainName)
            return fail("unknown commit or branch: " + target);

        std::string commitHash = target, branchRef;
        if (auto branchTip = readRef("refs/heads/" + target))
        {
            commitHash = *branchTip;
            branchRef = "refs/heads/" + target;
        }
        auto targetFiles = commitFiles(commitHash);
        if (!targetFiles)
            return fail("unknown commit or branch: " + target);

        // Refuse rather than lose work: every tracked file must match HEAD, and no
        // untracked file may be overwritten with different content.
        for (const auto &e : status())
        {
            if (e.state == "clean")
                break;
            if (e.state != "untracked")
                return fail("uncommitted changes (" + e.state + ": " + e.path + "); commit them first");
            auto it = targetFiles->find(e.path);
            if (it != targetFiles->end() && workingBlobHash(e.path) != it->second)
                return fail("untracked file would be overwritten: " + e.path);
        }

        // The working tree matches HEAD, so only HEAD's files need touching;
        // untracked files are left alone.
        auto current = headFiles();
        for (const auto &kv : current)
        {
            if (targetFiles->count(kv.first))
                continue;
            fsops::removePath(root_ / kv.first);
            std::error_code ec;
            for (auto d = (root_ / kv.first).parent_path();
                 d != root_ && d.native().size() > root_.native().size() &&
                 std::filesystem::is_directory(d, ec) && std::filesystem::is_empty(d, ec);
                 d = d.parent_path())
                std::filesystem::remove(d, ec);
        }
        for (const auto &kv : *targetFiles)
        {
            auto it = current.find(kv.first);
            if (it != current.end() && it->second == kv.second)
                continue;
            std::string data;
            if (!store_.readBlob(kv.second, data))
                return fail("missing object for " + kv.first);
            if (!fsops::writeFile(root_ / kv.first, data))
                return fail("could not write " + kv.first);
        }

        index_.clear();
        for (const auto &kv : *targetFiles)
            index_.add(kv.first, "100644", kv.second);
        if (!index_.save())
            return fail("could not write the index");

        if (!branchRef.empty())
            setHeadRef(branchRef);
        else
            writeFile(headFile(), commitHash + "\n");
        return true;
    }

    // One entry per path, by priority: untracked, deleted, modified (working tree
    // differs from the index), staged (index differs from HEAD). Paths that match
    // HEAD everywhere are left out; if none remain, a single "clean" entry.
    std::vector<Repository::StatusEntry> Repository::status() const
    {
        std::vector<StatusEntry> out;
        index_.load();
        const auto &index = index_.entries();
        auto head = headFiles();
        auto working = workingFiles();

        std::set<std::string> all(working.begin(), working.end());
        for (const auto &kv : index)
            all.insert(kv.first);
        for (const auto &kv : head)
            all.insert(kv.first);

        for (const auto &rel : all)
        {
            bool inWorking = working.count(rel) > 0;
            auto inIndex = index.find(rel);
            auto inHead = head.find(rel);
            if (inIndex == index.end())
            {
                out.push_back({rel, inWorking ? "untracked" : "deleted"});
                continue;
            }
            if (!inWorking)
                out.push_back({rel, "deleted"});
            else if (workingBlobHash(rel).value_or("") != inIndex->second.hash)
                out.push_back({rel, "modified"});
            else if (inHead == head.end() || inHead->second != inIndex->second.hash)
                out.push_back({rel, "staged"});
        }
        if (out.empty())
            out.push_back({"", "clean"});
        return out;
    }

    static std::string formatTime(long long ts)
    {
        std::time_t t = static_cast<std::time_t>(ts);
        std::tm tm{};
#ifdef _WIN32
        if (localtime_s(&tm, &t) != 0)
            return std::to_string(ts);
#else
        if (!localtime_r(&t, &tm))
            return std::to_string(ts);
#endif
        char buf[64];
        if (!std::strftime(buf, sizeof buf, "%a %b %d %H:%M:%S %Y", &tm))
            return std::to_string(ts);
        return buf;
    }

    std::vector<std::string> Repository::log() const
    {
        std::vector<std::string> lines;
        auto head = headCommit();
        std::string cur = head.value_or("");
        while (!cur.empty())
        {
            std::string tree, parent, author, msg;
            long long ts = 0;
            if (!store_.readCommit(cur, tree, parent, author, ts, msg))
                break;
            std::ostringstream oss;
            oss << "commit " << cur << "\n"
                << "Author: " << author << "\n"
                << "Date:   " << formatTime(ts) << "\n\n"
                << "    " << msg << "\n";
            lines.push_back(oss.str());
            cur = parent;
        }
        if (lines.empty())
            lines.push_back("(no commits yet)\n");
        return lines;
    }

    std::string Repository::diff(const std::string &a, const std::string &b) const
    {
        // path -> blob hash for one side. WORKING files are hashed, not stored, so
        // their content is read from disk below.
        auto load = [&](const std::string &side, std::map<std::string, std::string> &files) -> bool
        {
            if (side == "WORKING")
            {
                for (const auto &rel : workingFiles())
                    if (auto h = workingBlobHash(rel))
                        files[rel] = *h;
                return true;
            }
            if (side == "INDEX")
            {
                index_.load();
                for (const auto &kv : index_.entries())
                    files[kv.first] = kv.second.hash;
                return true;
            }
            auto commit = side == "HEAD" ? headCommit() : std::optional<std::string>(side);
            if (!commit)
                return false;
            auto tree = commitFiles(*commit);
            if (!tree)
                return false;
            files = std::move(*tree);
            return true;
        };
        auto contentOf = [&](const std::string &side, const std::string &path, const std::string &hash)
        {
            std::string data;
            if (side == "WORKING")
                fsops::readFile(root_ / path, data);
            else
                store_.readBlob(hash, data);
            return data;
        };

        std::map<std::string, std::string> left, right;
        if (!load(a, left))
            return "Left side not found\n";
        if (!load(b, right))
            return "Right side not found\n";

        std::set<std::string> all;
        for (auto &kv : left)
            all.insert(kv.first);
        for (auto &kv : right)
            all.insert(kv.first);

        std::ostringstream out;
        for (auto &path : all)
        {
            auto itL = left.find(path), itR = right.find(path);
            if (itL != left.end() && itR != right.end() && itL->second == itR->second)
                continue;
            out << "diff -- " << path << "\n";
            out << "--- a/" << path << "\n";
            out << "+++ b/" << path << "\n";
            auto lb = itL == left.end() ? std::string() : contentOf(a, path, itL->second);
            auto rb = itR == right.end() ? std::string() : contentOf(b, path, itR->second);
            for (auto &l : diffText(lb, rb))
                out << l.tag << l.text << "\n";
        }
        std::string s = out.str();
        if (s.empty())
            s = "(no differences)\n";
        return s;
    }

    bool Repository::fsTouch(const fs::path &p) const { return fsops::touch(root_ / p); }
    bool Repository::fsMkdirs(const fs::path &p) const { return fsops::mkdirs(root_ / p); }
    bool Repository::fsRemove(const fs::path &p) const { return fsops::removePath(root_ / p); }
    bool Repository::fsMove(const fs::path &from, const fs::path &to) const { return fsops::movePath(root_ / from, root_ / to); }

} 
