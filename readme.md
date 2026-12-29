# ChronoFS

**Time travel for your files.** ChronoFS is a lightweight version control system written from scratch in C++17. It snapshots your working directory into a content-addressed object store, so every version of every file can be inspected, compared and restored, with no Git and no third-party libraries underneath.

## Features

- **Snapshots:** stage files with `add`, seal them with `commit`; each commit records its parent, author, time and message.
- **Content addressing:** every object is named by the SHA-256 of its contents, so identical content is stored once.
- **History:** `log` walks the commit chain from `HEAD`.
- **Diffs:** compare the working tree, the index, `HEAD` or any commit, line by line (LCS based).
- **Status:** each path is reported as `untracked`, `staged`, `modified`, `deleted`, or the tree is `clean`.
- **Safe checkout:** restore a branch or any commit; ChronoFS refuses rather than overwrite uncommitted work or untracked files.
- **File helpers:** create, touch, remove and move paths from the same CLI.
- **Zero dependencies:** only the C++17 standard library, including a built-in SHA-256.

## Prerequisites

- A C++17 compiler: GCC 9+, Clang 9+ or MSVC 2019+ (MinGW-w64 / MSYS2 on Windows)
- CMake 3.10+

## Build

```bash
git clone https://github.com/kushagras22/ChronoFS.git
cd ChronoFS
cmake -S . -B build
cmake --build build
```

This produces `build/chronofs` (the CLI) and `build/chronofs_tests` (the test runner).

## Usage

Run `chronofs` inside the folder you want to track. Running it with no arguments prints the usage.

| Command | Description |
|---------|-------------|
| `init` | Create a `.chronofs/` repository in the current directory |
| `add <path>...` | Stage files, or every file under a directory (`.` for all). Tracked files missing from disk are staged as deleted |
| `commit -m "<message>" [-a author]` | Snapshot the index and advance the current branch (author defaults to `user`) |
| `checkout <commit-hash \| branch>` | Restore a branch or a full commit hash into the working tree. A commit hash gives a detached `HEAD` |
| `status` | Show the state of every changed path, or `clean` |
| `log` | Show the commit history from `HEAD` |
| `diff <LEFT> <RIGHT>` | Compare two sides; each is `WORKING`, `INDEX`, `HEAD` or a commit hash |
| `fs-mkdir <dir>` | Create a directory, including parents |
| `fs-touch <file>` | Create an empty file if it does not exist |
| `fs-rm <path>` | Remove a file or a directory |
| `fs-mv <from> <to>` | Move or rename a path |

### Example

```text
$ chronofs init
Initialized empty repository in .chronofs

$ chronofs status
untracked	notes.md
untracked	src/plan.txt

$ chronofs add .
Added

$ chronofs commit -m "First snapshot" -a ada
Committed 64e1baae4c3a9f0377045c0c2f2e8449f2317e6b0ef51826616135ae64ca706b

# edit src/plan.txt ...

$ chronofs diff HEAD WORKING
diff -- src/plan.txt
--- a/src/plan.txt
+++ b/src/plan.txt
-draft one
+draft two

$ chronofs checkout 64e1baae4c3a9f0377045c0c2f2e8449f2317e6b0ef51826616135ae64ca706b
Checkout failed: uncommitted changes (modified: src/plan.txt); commit them first

$ chronofs log
commit 64e1baae4c3a9f0377045c0c2f2e8449f2317e6b0ef51826616135ae64ca706b
Author: ada
Date:   Tue Dec 29 13:06:04 2026

    First snapshot
```

## How it works

Everything ChronoFS knows lives in plain text files inside `.chronofs/`:

```text
.chronofs/
├── HEAD              # "ref: refs/heads/main", or a commit hash when detached
├── index             # staging area: one "mode path blob-hash" line per file
├── objects/<sha256>  # immutable blobs, trees and commits
└── refs/heads/main   # hash of the branch's newest commit
```

Each object is a short type header followed by its content, stored under the SHA-256 of that text:

- **blob:** `blob\n` + the file's exact bytes
- **tree:** `tree\n` + one `mode name hash` line per entry (`100644` file, `040000` subdirectory)
- **commit:** `commit\n` + `tree`, optional `parent`, `author`, `time` (Unix seconds) and `message`

`add` writes blobs and updates the index. `commit` folds the index into trees, writes a commit pointing at the root tree and the previous commit, then moves the branch ref. `checkout` rebuilds the working tree from a commit's trees, but only after checking that no tracked file has uncommitted changes and that no untracked file would be overwritten.

## Project structure

```text
.
├── src/
│   ├── cli/main.cpp           # argument parsing and command dispatch
│   ├── vcs/
│   │   ├── Repository.*       # init, add, commit, checkout, status, log, diff
│   │   ├── ObjectStore.*      # blob / tree / commit storage
│   │   ├── Index.*            # the staging area
│   │   └── Diff.*             # LCS line diff
│   ├── fs/FileOps.*           # file and directory operations
│   └── util/Sha256.*          # dependency-free SHA-256
├── tests/                     # unit tests (minimal built-in test harness)
├── website/                   # project website with an interactive CLI playground
├── .github/workflows/ci.yml   # CI: build and test on every push and pull request
└── CMakeLists.txt
```

## Testing

```bash
ctest --test-dir build --output-on-failure
```

CTest runs the 22 unit tests (SHA-256 test vectors, the diff engine, and repository behaviour: staging files, directories and deletions, commits, log, status, diff, checkout safety and the file helpers) plus two CLI checks: the usage screen runs, and an unknown command fails. CI runs the same on Ubuntu with GCC (AddressSanitizer and UndefinedBehaviorSanitizer enabled) and Clang.

## Website

`website/` contains the project site, built with Next.js and TypeScript and exported as a static site. Its playground runs a TypeScript port of the ChronoFS core in the browser, producing the same object hashes as the C++ binary.

```bash
cd website
npm install
npm run dev     # http://localhost:3000
npm run build   # static site in website/out/
```

See [website/README.md](website/README.md) for details.

## Contributing

Contributions are welcome!

1. Fork the repository on GitHub.
2. Clone your fork: `git clone https://github.com/<your-username>/ChronoFS.git`
3. Create a feature branch: `git checkout -b feature-name`
4. Make sure the build and `ctest` pass.
5. Commit your changes: `git commit -m "Description of changes"`
6. Push to your fork: `git push origin feature-name`
7. Open a pull request.

## Roadmap

- Compression for stored objects
- Networking support for remote repositories
- File tagging and search
- Cross-platform GUI frontend

## Acknowledgments

Built in C++17 to show how version control concepts can be implemented from scratch, without Git.
