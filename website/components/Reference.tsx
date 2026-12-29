'use client';

/* Command reference (filter + "Try" into the playground), build steps with copy
   buttons, and the footer. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Roll } from './Roll';
import { goPlay } from './Chrome';
import { nowStamp } from './Hero';
import { usePlayground } from './playground/PlaygroundProvider';

type Group = 'vcs' | 'fs';
const COMMANDS: { group: Group; sig: string; desc: ReactNode; tryCmd: string }[] = [
  { group: 'vcs', sig: 'init', desc: <>Create <code>.chronofs/</code> in the current directory.</>, tryCmd: 'chronofs init' },
  { group: 'vcs', sig: 'add <path>…', desc: <>Stage files, or every file under a directory (<code>.</code> for all). Missing tracked files are staged as deleted.</>, tryCmd: 'chronofs add .' },
  { group: 'vcs', sig: 'commit -m "<msg>" [-a author]', desc: 'Seal the index as a snapshot and advance the current branch.', tryCmd: 'chronofs commit -m "Snapshot"' },
  { group: 'vcs', sig: 'checkout <hash | branch>', desc: 'Restore a commit or branch into the working tree, refused if work would be lost.', tryCmd: 'chronofs checkout main' },
  { group: 'vcs', sig: 'status', desc: 'One state per path: untracked, deleted, modified or staged, or simply clean.', tryCmd: 'chronofs status' },
  { group: 'vcs', sig: 'log', desc: 'Walk the parent chain from HEAD: hash, author, date and message.', tryCmd: 'chronofs log' },
  { group: 'vcs', sig: 'diff <LEFT> <RIGHT>', desc: <>Compare any two of <code>WORKING</code>, <code>INDEX</code>, <code>HEAD</code> or a commit hash.</>, tryCmd: 'chronofs diff HEAD WORKING' },
  { group: 'fs', sig: 'fs-mkdir <dir>', desc: 'Create a directory, including parents.', tryCmd: 'chronofs fs-mkdir docs/drafts' },
  { group: 'fs', sig: 'fs-touch <file>', desc: 'Create an empty file if it does not exist.', tryCmd: 'chronofs fs-touch docs/todo.md' },
  { group: 'fs', sig: 'fs-rm <path>', desc: 'Remove a file or a whole directory.', tryCmd: 'chronofs fs-rm docs' },
  { group: 'fs', sig: 'fs-mv <from> <to>', desc: 'Move or rename a path.', tryCmd: 'chronofs fs-mv notes.md journal.md' },
];

const FILTERS: [string, string][] = [['all', 'All'], ['vcs', 'Version control'], ['fs', 'File helpers']];

export function Commands() {
  const { runCmd } = usePlayground();
  const [filter, setFilter] = useState('all');
  const tryIt = (cmd: string) => {
    goPlay();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => runCmd(cmd), reduce ? 0 : 650);
  };

  return (
    <section className="section cmds" id="commands">
      <div className="sec-head">
        <div className="sec-label"><span>07</span> Commands</div>
        <h2 className="h2 reveal">The whole vocabulary<br /><em>fits on one screen.</em></h2>
      </div>
      <div className="cmd-filter reveal" role="group" aria-label="Filter commands">
        {FILTERS.map(([id, label]) => (
          <button key={id} type="button" className={`chip has-roll${filter === id ? ' is-on' : ''}`} data-filter={id} onClick={() => setFilter(id)}>
            <Roll text={label} />
          </button>
        ))}
      </div>
      <div className="cmd-list" id="cmd-list">
        {COMMANDS.map((c) => (
          <div key={c.sig} className="cmd reveal" data-group={c.group} hidden={filter !== 'all' && c.group !== filter}>
            <code>{c.sig}</code>
            <p>{c.desc}</p>
            <button type="button" className="try has-roll" data-try={c.tryCmd} onClick={() => tryIt(c.tryCmd)}><Roll text="Try" /></button>
          </div>
        ))}
      </div>
    </section>
  );
}

function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button" className="btn btn-ghost btn-sm copy has-roll"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setLabel('Copied'); }
        catch { setLabel('Select & copy'); }
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setLabel('Copy'), 1600);
      }}
    >
      <Roll key={label} text={label} />
    </button>
  );
}

const STEPS: [string, string][] = [
  ['Clone', 'git clone https://github.com/kushagras22/ChronoFS.git\ncd ChronoFS'],
  ['Configure & build', 'cmake -S . -B build\ncmake --build build'],
  ['Snapshot something', './build/chronofs init\n./build/chronofs add .\n./build/chronofs commit -m "First snapshot"'],
];

export function Build() {
  return (
    <section className="section build" id="build">
      <div className="sec-head">
        <div className="sec-label"><span>08</span> Build</div>
        <h2 className="h2 reveal">From clone to first commit<br /><em>in under a minute.</em></h2>
        <p className="lede reveal">Needs a C++17 compiler (GCC 9+, Clang 9+ or MSVC 2019+) and CMake 3.10+.</p>
      </div>
      <ol className="steps">
        {STEPS.map(([title, code], i) => (
          <li key={title} className="step reveal">
            <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
            <div className="step-c"><span className="step-k">{title}</span><pre><code>{code}</code></pre></div>
            <CopyButton text={code} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Footer() {
  const clock = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const tick = () => {
      const { ts, hash } = nowStamp();
      if (clock.current) clock.current.textContent = `now · ${ts} · ${hash}`;
    };
    tick();
    const iv = window.setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, []);

  return (
    <footer className="foot">
      <div className="foot-word" aria-hidden="true">ChronoFS</div>
      <div className="foot-row">
        <span>Open source · C++17 · contributions welcome</span>
        <span className="mono" id="foot-clock" ref={clock}>now</span>
        <button
          type="button" className="btn btn-ghost btn-sm has-roll" id="to-top"
          onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
        >
          <Roll text="Back to top" />
        </button>
      </div>
    </footer>
  );
}
