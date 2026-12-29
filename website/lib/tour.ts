/* The guided tour. Notes are trusted static HTML; {C1} becomes the first commit. */
export const TOUR: { cmd: string; note: string }[] = [
  { cmd: 'chronofs init', note: 'Creates <code>.chronofs/</code> with an empty <code>objects/</code> store, <code>refs/heads/main</code> (an unborn branch) and <code>HEAD</code> pointing at it.' },
  { cmd: 'echo "# Field notes" > notes.md', note: 'Plain shell: write a file into the working tree. ChronoFS has not seen it yet.' },
  { cmd: 'echo "draft one" > src/plan.txt', note: 'Nested paths work too. Directories become <em>tree</em> objects when you commit.' },
  { cmd: 'chronofs status', note: 'Both files are <span class="st st-untracked">untracked</span>: on disk, but not in the index.' },
  { cmd: 'chronofs add .', note: 'Each file becomes a <em>blob</em>: <code>"blob\\n" + content</code>, named by its SHA-256. The index now maps path → blob hash.' },
  { cmd: 'chronofs status', note: '<span class="st st-staged">staged</span> means the index differs from HEAD, ready to be snapshotted.' },
  { cmd: 'chronofs commit -m "First snapshot" -a ada', note: 'The index is folded into trees (one per directory), then a <em>commit</em> object seals the root tree, author and time. <code>main</code> now points at it.' },
  { cmd: 'echo "draft two, revised" > src/plan.txt', note: 'Edit a tracked file. Its new content hashes to a different blob.' },
  { cmd: 'chronofs status', note: '<span class="st st-modified">modified</span>: the working file no longer matches the blob in the index.' },
  { cmd: 'chronofs diff HEAD WORKING', note: 'A line diff built on a longest-common-subsequence table. <span class="d-del">-</span> lines left, <span class="d-add">+</span> lines arrived.' },
  { cmd: 'chronofs checkout {C1}', note: 'Time travel is refused while work is uncommitted. ChronoFS would rather say no than lose your edit.' },
  { cmd: 'chronofs add src/plan.txt', note: 'Stage the revision…' },
  { cmd: 'chronofs commit -m "Revise the plan" -a ada', note: '…and commit. The new commit records the first one as its <em>parent</em>, forming a chain.' },
  { cmd: 'chronofs log', note: 'Walks the chain from HEAD back through every parent.' },
  { cmd: 'chronofs checkout {C1}', note: 'Clean tree, so this time it works. HEAD is <em>detached</em>: it holds a commit hash rather than a branch.' },
  { cmd: 'cat src/plan.txt', note: 'The file is back to how it was in the first snapshot, rebuilt from its blob.' },
  { cmd: 'chronofs checkout main', note: 'Return to the present. Nothing was lost; every version lives in the object store.' },
];

export const TOUR_INTRO =
  'A guided walk through a full lifecycle: init → add → commit → edit → diff → time travel and back. Press <strong>Next step</strong>, or type your own commands below.';
