'use client';

import type { MouseEvent } from 'react';
import { formatTime, type Repo } from '@/lib/engine';
import { Roll } from '@/components/Roll';
import { usePlayground } from './PlaygroundProvider';

const short = (h: string) => (h ? h.slice(0, 8) : '');

const CHIPS: [string, string][] = [
  ['chronofs status', 'status'],
  ['chronofs add .', 'add .'],
  ['chronofs commit -m "Checkpoint"', 'commit'],
  ['chronofs log', 'log'],
  ['chronofs diff HEAD WORKING', 'diff HEAD WORKING'],
  ['tree', 'tree'],
];

export function Playground() {
  const pg = usePlayground();
  const { repo, tour } = pg;

  const focusInput = (e: MouseEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (!t.closest('button, a') && !window.getSelection()?.toString()) pg.inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <section className="section play" id="playground">
      <div className="sec-head">
        <div className="sec-label"><span>03</span> Playground</div>
        <h2 className="h2 reveal">Drive the real CLI.<br /><em>Watch the internals react.</em></h2>
        <p className="lede reveal">An in-browser port of the ChronoFS core, with the same object formats, SHA-256 hashes, status and checkout rules as the C++ binary. Your disk is never touched.</p>
      </div>

      <div className="tour reveal">
        <div className="tour-top">
          <span className="tour-count" id="tour-count">{`${String(Math.min(tour.step, tour.total)).padStart(2, '0')} / ${tour.total}`}</span>
          <div className="tour-track"><span className="tour-bar" id="tour-bar" style={{ transform: `scaleX(${tour.step / tour.total})` }} /></div>
        </div>
        <p className="tour-note" id="tour-note" dangerouslySetInnerHTML={{ __html: tour.note }} />
        <div className="tour-ctrl">
          <button className="btn btn-solid btn-sm has-roll" id="tour-next" type="button" onClick={pg.nextStep}><Roll key={tour.nextLabel} text={tour.nextLabel} /></button>
          <button className="btn btn-ghost btn-sm has-roll" id="tour-auto" type="button" aria-pressed={tour.autoOn} onClick={pg.toggleAuto}><Roll key={String(tour.autoOn)} text={tour.autoOn ? 'Pause' : 'Autoplay'} /></button>
          <button className="btn btn-ghost btn-sm has-roll" id="tour-reset" type="button" onClick={pg.resetSandbox}><Roll text="Reset sandbox" /></button>
        </div>
      </div>

      <div className="pg">
        <div className="term">
          <div className="term-bar">
            <span className="dots"><i /><i /><i /></span>
            <span className="term-title">chronofs: ~/demo</span>
            <span className="term-refs" id="pg-refs"><Refs repo={repo} /></span>
          </div>
          <div className="term-screen" onClick={focusInput}>
            <div className="term-out" id="term-out" ref={pg.outRef} role="log" aria-live="polite">
              {pg.lines.map((l) => <div key={l.id} className={'ln ' + l.cls}>{l.node}</div>)}
            </div>
            <form className="term-form" id="term-form" autoComplete="off" onSubmit={pg.onSubmit}>
              <label htmlFor="term-in" className="prompt"><span className="p-user">you@chronofs</span><span className="p-sep">:</span><span className="p-path">~/demo</span><span className="p-sep">$</span></label>
              <input
                id="term-in" ref={pg.inputRef} type="text" spellCheck={false} autoCapitalize="off"
                placeholder="type a command, or try: help" aria-label="Terminal command"
                value={pg.input} onChange={(e) => pg.setInput(e.target.value)} onKeyDown={pg.onKeyDown}
              />
            </form>
          </div>
          <div className="chips" aria-label="Quick commands">
            {CHIPS.map(([cmd, label]) => (
              <button key={cmd} className="chip has-roll" type="button" onClick={() => pg.runCmd(cmd)}><Roll text={label} /></button>
            ))}
          </div>
        </div>

        <div className="panels">
          <section className="panel">
            <header><h3>Working tree</h3><span className="legend"><i className="st st-untracked">untracked</i><i className="st st-staged">staged</i><i className="st st-modified">modified</i><i className="st st-deleted">deleted</i></span></header>
            <div className="panel-b" id="pg-files"><Files repo={repo} /></div>
          </section>
          <section className="panel">
            <header><h3>Index</h3><span className="mute small">.chronofs/index</span></header>
            <div className="panel-b" id="pg-index"><IndexPanel repo={repo} /></div>
          </section>
          <section className="panel">
            <header><h3>Object store <span className="count" id="pg-obj-count">{repo.order.length}</span></h3><span className="legend"><i className="t-blob">blob</i><i className="t-tree">tree</i><i className="t-commit">commit</i></span></header>
            <Objects repo={repo} />
            <p className="panel-hint">Click any object to open its raw contents.</p>
          </section>
          <section className="panel">
            <header><h3>History</h3><span className="mute small">click a commit to load a checkout</span></header>
            <div className="panel-b" id="pg-history"><History repo={repo} /></div>
          </section>
        </div>
      </div>
    </section>
  );
}

function Refs({ repo }: { repo: Repo }) {
  if (!repo.inited) return <span className="mute">.chronofs/HEAD not created yet</span>;
  const raw = repo.headRaw.trim();
  const detached = !raw.startsWith('ref: ');
  return (
    <>
      <span className="mute">HEAD →</span> <code>{detached ? short(raw) + '…' : raw}</code>{' '}
      {detached && <span className="tag tag-warn">detached</span>}
    </>
  );
}

function Files({ repo }: { repo: Repo }) {
  const st = new Map<string, string>();
  if (repo.inited) for (const e of repo.status()) if (e.path) st.set(e.path, e.state);
  const lines = repo.treeLines();
  const deleted = [...st].filter(([p, s]) => s === 'deleted' && !repo.files.has(p));
  if (!lines.length && !deleted.length)
    return <p className="empty">Empty folder. Try <code>echo &quot;hello&quot; &gt; a.txt</code></p>;
  return (
    <>
      {repo.inited && <div className="tr-row tr-sys"><span className="tr-pre" /><span>.chronofs/</span><span className="tag">repo</span></div>}
      {lines.map((l) => {
        const s = l.file ? st.get(l.path) : undefined;
        return (
          <div key={l.path} className={`tr-row ${l.file ? 'is-file' : 'is-dir'}`} data-file={l.file ? l.path : undefined}>
            <span className="tr-pre">{l.prefix}</span><span>{l.name}</span>{s && <span className={'st st-' + s}>{s}</span>}
          </div>
        );
      })}
      {deleted.map(([p]) => (
        <div key={'gone:' + p} className="tr-row is-gone"><span className="tr-pre">✕ </span><span>{p}</span><span className="st st-deleted">deleted</span></div>
      ))}
    </>
  );
}

function IndexPanel({ repo }: { repo: Repo }) {
  if (!repo.inited) return <p className="empty">No repository yet. Run <code>chronofs init</code></p>;
  const rows = [...repo.index].sort((a, b) => a[0].localeCompare(b[0]));
  if (!rows.length) return <p className="empty">Index is empty. <code>chronofs add .</code> stages files.</p>;
  return (
    <>
      <div className="ix-head"><span>mode</span><span>path</span><span>blob</span></div>
      {rows.map(([p, h]) => (
        <div key={p} className="ix-row">
          <span className="mute">100644</span><span>{p}</span>
          <button className="hash-chip has-roll" data-hash={h} type="button"><Roll text={short(h)} /></button>
        </div>
      ))}
    </>
  );
}

function Objects({ repo }: { repo: Repo }) {
  if (!repo.order.length)
    return <div className="panel-b objs" id="pg-objects"><p className="empty">No objects. Blobs appear on <code>add</code>; trees and commits on <code>commit</code>.</p></div>;
  return (
    <div className="panel-b objs" id="pg-objects">
      {[...repo.order].reverse().map((h) => {
        const t = repo.typeOf(h);
        return (
          <button key={h} type="button" className={`obj obj-${t} ${repo.fresh.has(h) ? 'is-new' : ''} has-roll`} data-hash={h}>
            <span className="obj-t">{t}</span><Roll className="obj-h" text={short(h)} />
          </button>
        );
      })}
    </div>
  );
}

function History({ repo }: { repo: Repo }) {
  const commits = repo.order.filter((h) => repo.typeOf(h) === 'commit').map((h) => ({ hash: h, ...repo.readCommit(h)! }));
  if (!commits.length) return <p className="empty">No commits yet.</p>;
  const head = repo.resolveHEAD();
  const onHead = new Set(repo.log().map((c) => c.hash));
  return (
    <ol className="hist">
      {commits.slice().reverse().map((c) => {
        const isHead = c.hash === head;
        return (
          <li key={c.hash} className={`hist-i ${isHead ? 'is-head' : ''} ${onHead.has(c.hash) ? '' : 'is-off'}`}>
            <button type="button" className="hist-btn has-roll" data-checkout={c.hash} title={`Load: chronofs checkout ${c.hash}`}>
              <span className="dot" />
              <span className="hist-meta">
                <span className="hist-h">{short(c.hash)}</span>
                {isHead && <span className="tag tag-head">HEAD</span>}
                {repo.branchOf(c.hash).map((b) => <span key={b} className="tag tag-br">{b}</span>)}
              </span>
              <Roll className="hist-msg" text={c.message} />
              <span className="hist-a">{c.author} · {formatTime(c.time).slice(4, 19)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

