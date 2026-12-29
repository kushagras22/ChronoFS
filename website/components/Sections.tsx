/* Static sections — rendered on the server, no client JavaScript of their own. */
import type { CSSProperties } from 'react';
import { Roll } from './Roll';
import { TourLink } from './Chrome';

const MARQUEE = ['chronofs init', 'chronofs add .', 'chronofs commit -m "snapshot"', 'chronofs status', 'chronofs log', 'chronofs diff HEAD WORKING', 'chronofs checkout main'];

export function Marquee() {
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].flatMap((copy) => MARQUEE.flatMap((c, i) => [<span key={`${copy}s${i}`}>{c}</span>, <i key={`${copy}i${i}`}>◆</i>]))}
      </div>
    </div>
  );
}

export function Guarantees() {
  return (
    <section className="section safety">
      <div className="sec-head">
        <div className="sec-label"><span>05</span> Guarantees</div>
        <h2 className="h2 reveal">Built to say <em>no</em><br />before it loses a line.</h2>
      </div>
      <div className="rules">
        <article className="rule reveal">
          <span className="rule-i">01</span>
          <h3>No checkout over uncommitted work</h3>
          <p>If any tracked file is staged, modified or deleted, checkout stops and names the file.</p>
          <pre className="mini"><span className="err">Checkout failed: uncommitted changes (modified: plan.txt); commit them first</span></pre>
        </article>
        <article className="rule reveal">
          <span className="rule-i">02</span>
          <h3>Untracked files are protected</h3>
          <p>An untracked file that the target commit would replace with different content blocks the checkout.</p>
          <pre className="mini"><span className="err">Checkout failed: untracked file would be overwritten: notes.md</span></pre>
        </article>
        <article className="rule reveal">
          <span className="rule-i">03</span>
          <h3>Paths stay inside the repo</h3>
          <p>Absolute paths, <code>..</code> escapes and anything under <code>.chronofs/</code> are rejected before a byte is read.</p>
          <pre className="mini"><span className="mute">$</span> chronofs add ../secrets.txt<br /><span className="err">Add failed</span></pre>
        </article>
        <article className="rule reveal">
          <span className="rule-i">04</span>
          <h3>Deduplicated by design</h3>
          <p>Identical content hashes to the same name, so storing it twice is a no-op. History grows only with real change.</p>
          <pre className="mini"><span className="mute">objects/</span>3f1c…a9 <span className="mute">← both copies of README</span></pre>
        </article>
      </div>
    </section>
  );
}

const LAYERS = [
  ['src/cli/', 'Command line', 'Parses arguments, routes to the repository, prints results with ANSI colour.', 'main.cpp'],
  ['src/vcs/', 'Version control', 'Repository, index, object store and the LCS diff. Snapshots, status, log and checkout live here.', 'Repository · Index · ObjectStore · Diff'],
  ['src/fs/', 'File system', 'Reads, writes, moves and removes paths; creates parent folders as needed.', 'FileOps'],
  ['src/util/', 'Utilities', 'A dependency-free SHA-256 implementation that names every object.', 'Sha256'],
];

export function Architecture() {
  return (
    <section className="section arch">
      <div className="sec-head">
        <div className="sec-label"><span>06</span> Architecture</div>
        <h2 className="h2 reveal">Four layers.<br /><em>Each one replaceable.</em></h2>
      </div>
      <div className="stack">
        {LAYERS.map(([dir, title, text, files], i) => (
          <div key={dir} className="layer reveal" style={{ '--d': i } as CSSProperties}>
            <code>{dir}</code><h3>{title}</h3><p>{text}</p><span className="layer-f">{files}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Cta() {
  return (
    <section className="cta">
      <p className="cta-k reveal">Your files already have a history.</p>
      <h2 className="cta-t reveal">Start <em>keeping</em> it.</h2>
      <div className="hero-cta reveal">
        <TourLink className="btn btn-solid has-roll"><Roll text="Open the playground" /><span className="arrow" aria-hidden="true">→</span></TourLink>
        <a className="btn btn-ghost has-roll" href="https://github.com/kushagras22/ChronoFS" target="_blank" rel="noopener"><Roll text="View the source" /></a>
      </div>
    </section>
  );
}
