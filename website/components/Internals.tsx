'use client';

/* Internals: content-addressing lab, LCS diff lab and the .chronofs anatomy. */
import { useState, type CSSProperties } from 'react';
import { sha256Hex } from '@/lib/sha256';
import { diffText } from '@/lib/engine';
import { Roll } from './Roll';

function HashLab() {
  const [value, setValue] = useState('hello, past self\n');
  const [prev, setPrev] = useState('');
  const hash = sha256Hex('blob\n' + value);
  const changed = prev ? [...hash].filter((c, i) => prev[i] !== c).length : 0;

  return (
    <div className="lab">
      <div className="lab-in reveal">
        <label className="field-k" htmlFor="hash-in">File contents</label>
        <textarea
          id="hash-in" rows={5} spellCheck={false} value={value}
          onChange={(e) => { setPrev(hash); setValue(e.target.value); }}
        />
        <div className="lab-steps">
          <div className="ls"><span className="ls-n">1</span><span>Prefix the bytes with the type header <code>blob\n</code></span></div>
          <div className="ls"><span className="ls-n">2</span><span>Run SHA-256 over the whole thing</span></div>
          <div className="ls"><span className="ls-n">3</span><span>Store it at <code>objects/&lt;hash&gt;</code>, only if it isn&apos;t there already</span></div>
        </div>
      </div>
      <div className="lab-out reveal">
        <div className="field-k">Object text</div>
        <pre className="obj-pre" id="hash-obj"><span className="hdr">blob\n</span>{value || <span className="mute">(empty file)</span>}</pre>
        <div className="field-k">SHA-256 <span className="mute small" id="hash-diffcount">{prev && prev !== hash ? `${changed} of 64 hex digits changed` : ''}</span></div>
        <div className="hash-grid" id="hash-out" aria-live="polite">
          {/* keyed by the hash so flipped digits replay their animation on every edit */}
          {[...hash].map((c, i) => (
            <span key={hash + i} className={`hx ${prev && prev[i] !== c ? 'is-flip' : ''}`} style={{ '--i': i } as CSSProperties}>{c}</span>
          ))}
        </div>
        <div className="field-k">Stored at</div>
        <code className="hash-path" id="hash-path">.chronofs/objects/{hash}</code>
      </div>
    </div>
  );
}

const trunc = (s: string) => (s.length > 10 ? s.slice(0, 9) + '…' : s) || '∅';

function DiffLab() {
  const [a, setA] = useState('gather notes\ndraft outline\nwrite intro\nship it');
  const [b, setB] = useState('gather notes\nwrite intro\nadd examples\nship it');
  const r = diffText(a.trim() ? a.replace(/\s+$/, '') + '\n' : '', b.trim() ? b.replace(/\s+$/, '') + '\n' : '');
  const same = r.lines.every((l) => l.tag === ' ');
  const { A, B, dp, path } = r;
  const onPath = new Set(path.map(([i, j]) => i + ',' + j));

  return (
    <div className="diff-lab reveal">
      <div className="diff-ins">
        <div>
          <label className="field-k" htmlFor="diff-a">Version A <span className="mute small">(a/plan.txt)</span></label>
          <textarea id="diff-a" rows={6} spellCheck={false} value={a} onChange={(e) => setA(e.target.value)} />
        </div>
        <div>
          <label className="field-k" htmlFor="diff-b">Version B <span className="mute small">(b/plan.txt)</span></label>
          <textarea id="diff-b" rows={6} spellCheck={false} value={b} onChange={(e) => setB(e.target.value)} />
        </div>
      </div>
      <div className="diff-outs">
        <div>
          <div className="field-k">chronofs diff output</div>
          <pre className="diff-pre" id="diff-out">
            {same ? <span className="dim">(no differences)</span> : (
              <>
                <span className="d-head">diff -- plan.txt</span>{'\n'}
                <span className="d-meta">--- a/plan.txt</span>{'\n'}
                <span className="d-meta">+++ b/plan.txt</span>
                {r.lines.map((l, i) => (
                  <span key={i}>{'\n'}<span className={l.tag === '+' ? 'd-add' : l.tag === '-' ? 'd-del' : 'd-ctx'}>{l.tag + l.text}</span></span>
                ))}
              </>
            )}
          </pre>
        </div>
        <div>
          <div className="field-k">LCS table <span className="mute small">(highlighted: the backtrace)</span></div>
          <div className="lcs-wrap">
            <table className="lcs" id="lcs">
              {A.length > 12 || B.length > 12 ? (
                <tbody><tr><td className="lcs-note">Table shown for up to 12 lines per side.</td></tr></tbody>
              ) : (
                <>
                  <thead>
                    <tr><th /><th className="lcs-c">·</th>{B.map((l, j) => <th key={j} title={l}>{trunc(l)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {dp.map((row, i) => (
                      <tr key={i}>
                        <th title={A[i - 1] || ''}>{i === 0 ? '·' : trunc(A[i - 1])}</th>
                        {row.map((v, j) => {
                          const p = onPath.has(i + ',' + j);
                          const match = i > 0 && j > 0 && A[i - 1] === B[j - 1] && p;
                          return <td key={j} className={`${p ? 'on' : ''} ${match ? 'match' : ''}`} style={{ '--d': `${(i + j) * 30}ms` } as CSSProperties}>{v}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </>
              )}
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

const ANAT: Record<string, { t: string; d: string; c: string }> = {
  root: { t: '.chronofs/', d: 'The whole repository. Delete it and the project is an ordinary folder again; your working files are untouched.', c: '$ chronofs init\nInitialized empty repository in .chronofs' },
  head: { t: 'HEAD', d: 'Which snapshot you are standing on. Usually a branch reference; after checking out a commit directly it holds the raw hash ("detached").', c: 'ref: refs/heads/main' },
  index: { t: 'index', d: 'The staging area. One line per tracked file: mode, path and the hash of the blob that will go into the next commit.', c: '100644 notes.md 3f1c…a9\n100644 src/plan.txt 51e0…7b' },
  objects: { t: 'objects/', d: 'The content-addressed store. Each file is named by the SHA-256 of its own text and is never modified after being written.', c: 'objects/\n├── 3f1c…a9\n├── 8d02…4e\n└── c7a5…10' },
  blob: { t: 'blob', d: "A file's contents, verbatim, behind a one-line type header. Same content, same hash, so it is stored exactly once.", c: 'blob\n# Field notes' },
  tree: { t: 'tree', d: 'A directory listing: mode, name and hash per entry. 100644 marks a file, 040000 a nested tree.', c: 'tree\n100644 notes.md 3f1c…a9\n040000 src 9a7e…c3' },
  commit: { t: 'commit', d: 'A sealed snapshot: the root tree, the parent commit, the author, a Unix timestamp and your message.', c: 'commit\ntree 8d02…4e\nparent 41b7…d2\nauthor ada\ntime 1767000000\nmessage\nFirst snapshot' },
  refs: { t: 'refs/heads/main', d: 'A branch is just a file holding the hash of its newest commit. Committing rewrites this one line.', c: 'c7a5…10' },
};

function Anatomy() {
  const [k, setK] = useState('root');
  const a = ANAT[k];
  // A plain render helper, not a component: an inner component type would be
  // recreated on each render and remount the buttons, dropping keyboard focus.
  const item = (id: string, label: string) => (
    <button
      key={id} type="button" className={`anat has-roll${k === id ? ' is-on' : ''}`} data-k={id}
      onMouseEnter={() => setK(id)} onFocus={() => setK(id)} onClick={() => setK(id)}
    >
      <Roll text={label} />
    </button>
  );
  return (
    <div className="anatomy reveal">
      <ul className="anat-tree" id="anat-tree">
        <li>{item('root', ".chronofs/")}
          <ul>
            <li>{item('head', "HEAD")}</li>
            <li>{item('index', "index")}</li>
            <li>{item('objects', "objects/")}
              <ul>
                <li>{item('blob', '3f1c…a9 \u00a0blob')}</li>
                <li>{item('tree', '8d02…4e \u00a0tree')}</li>
                <li>{item('commit', 'c7a5…10 \u00a0commit')}</li>
              </ul>
            </li>
            <li>{item('refs', "refs/heads/main")}</li>
          </ul>
        </li>
      </ul>
      <div className="anat-card" id="anat-card" aria-live="polite">
        <span className="anat-k">{a.t}</span><p>{a.d}</p><pre>{a.c}</pre>
      </div>
    </div>
  );
}

export function Internals() {
  return (
    <section className="section internals" id="internals">
      <div className="sec-head">
        <div className="sec-label"><span>04</span> Internals</div>
        <h2 className="h2 reveal">Content is the address.<br /><em>Change a byte, change the name.</em></h2>
      </div>

      <HashLab />

      <div className="sub-head reveal">
        <h3 className="h3">The diff engine</h3>
        <p className="lede">ChronoFS compares versions line by line with a longest-common-subsequence table, then walks back from the corner to decide what was kept, added or removed. Edit either side.</p>
      </div>
      <DiffLab />

      <div className="sub-head reveal">
        <h3 className="h3">Anatomy of <code>.chronofs/</code></h3>
        <p className="lede">Everything ChronoFS knows sits in one hidden folder of plain text files. Hover or tap an entry.</p>
      </div>
      <Anatomy />
    </section>
  );
}
