'use client';

/* Motive (scroll-lit manifesto) and How it works (flow diagram with live lines). */
import { useEffect, useRef } from 'react';

const MANIFESTO =
  'Every file has a past. ChronoFS keeps it: sealed by a hash, chained to the version before, and one command away from coming back. It was written from first principles to prove that version control is not magic: it is files, fingerprints and pointers, arranged with care.';

export function Motive() {
  const mani = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = mani.current;
    if (!el) return;
    const words = [...el.querySelectorAll<HTMLSpanElement>('.mw')];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      words.forEach((w) => w.classList.add('is-lit'));
      return;
    }
    const paint = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
      const lit = Math.floor(p * words.length * 1.05);
      words.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
    };
    window.addEventListener('scroll', paint, { passive: true });
    paint();
    return () => window.removeEventListener('scroll', paint);
  }, []);

  const words = MANIFESTO.split(/\s+/);
  return (
    <section className="section motive" id="motive">
      <div className="sec-label"><span>01</span> Motive</div>
      <p className="manifesto" id="manifesto" ref={mani}>
        {words.map((w, i) => <span key={i}>{i > 0 && ' '}<span className="mw">{w}</span></span>)}
      </p>

      <div className="pillars">
        <article className="pillar reveal">
          <span className="pillar-n">i.</span>
          <h3>Nothing is overwritten</h3>
          <p>Objects are named by the hash of their content. A new version is a new object; the old one stays exactly where it was.</p>
        </article>
        <article className="pillar reveal">
          <span className="pillar-n">ii.</span>
          <h3>Understandable end to end</h3>
          <p>Plain-text objects, a one-line-per-file index and a HEAD file you can open in any editor. No hidden database.</p>
        </article>
        <article className="pillar reveal">
          <span className="pillar-n">iii.</span>
          <h3>Safe by default</h3>
          <p>Checkout refuses to run over uncommitted work or untracked files. Losing data takes effort, not a typo.</p>
        </article>
      </div>

      <div className="stats">
        <div className="stat reveal"><span className="stat-n" data-count="11">0</span><span className="stat-k">CLI commands</span></div>
        <div className="stat reveal"><span className="stat-n" data-count="3">0</span><span className="stat-k">object types</span></div>
        <div className="stat reveal"><span className="stat-n" data-count="256">0</span><span className="stat-k">bit content addresses</span></div>
        <div className="stat reveal"><span className="stat-n" data-count="0">0</span><span className="stat-k">external VCS libraries</span></div>
      </div>
    </section>
  );
}

export function HowItWorks() {
  const flow = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    // Layout offsets (not getBoundingClientRect) so the slide-in transform of
    // not-yet-revealed cards doesn't shift the line.
    const draw = () => {
      const f = flow.current, s = svg.current;
      if (!f || !s) return;
      const stages = [...f.querySelectorAll<HTMLElement>('.stage')];
      const verbs = [...f.querySelectorAll<HTMLElement>('.verb')];
      const w = f.offsetWidth, h = f.offsetHeight;
      s.setAttribute('viewBox', `0 0 ${w} ${h}`);
      s.setAttribute('width', String(w));
      s.setAttribute('height', String(h));
      let d = '';
      const horizontal = window.innerWidth > 1080;
      for (let i = 0; i < stages.length - 1; i++) {
        const a = stages[i], b = stages[i + 1];
        if (horizontal) {
          // Run the line through the middle of the gap between the command
          // pill and its caption, so it never touches either.
          const verb = verbs[i];
          const pill = verb?.querySelector<HTMLElement>('code');
          const cap = verb?.querySelector<HTMLElement>('span');
          const y = verb && pill && cap
            ? verb.offsetTop + (pill.offsetTop + pill.offsetHeight + cap.offsetTop) / 2
            : a.offsetTop + 44;
          d += `M${a.offsetLeft + a.offsetWidth} ${y} L${b.offsetLeft} ${y} `;
        } else {
          const x = 28;
          d += `M${x} ${a.offsetTop + a.offsetHeight} L${x} ${b.offsetTop} `;
        }
      }
      s.innerHTML = `<path class="fl-base" d="${d}"/><path class="fl-run" d="${d}"/>`;
    };
    draw();
    const ro = new ResizeObserver(draw); // also catches font loading and reflow
    if (flow.current) ro.observe(flow.current);
    window.addEventListener('resize', draw);
    return () => { ro.disconnect(); window.removeEventListener('resize', draw); };
  }, []);

  return (
    <section className="section how" id="how">
      <div className="sec-head">
        <div className="sec-label"><span>02</span> How it works</div>
        <h2 className="h2 reveal">Four places your data lives.<br /><em>Two commands move it forward.</em></h2>
      </div>

      <div className="flow" id="flow" ref={flow}>
        <svg className="flow-lines" id="flow-lines" aria-hidden="true" ref={svg} />
        <article className="stage reveal" data-stage="0">
          <span className="stage-n">A</span>
          <h3>Working tree</h3>
          <code className="stage-p">./your-project</code>
          <p>The files you edit. ChronoFS hashes them on demand to spot changes, but never writes here unless you check out.</p>
        </article>
        <div className="verb reveal"><code>add</code><span>hash → blob</span></div>
        <article className="stage reveal" data-stage="1">
          <span className="stage-n">B</span>
          <h3>Index</h3>
          <code className="stage-p">.chronofs/index</code>
          <p>The staging area: one line per file: <code>mode path hash</code>. It is the draft of your next snapshot.</p>
        </article>
        <div className="verb reveal"><code>commit</code><span>index → trees → commit</span></div>
        <article className="stage reveal" data-stage="2">
          <span className="stage-n">C</span>
          <h3>Object store</h3>
          <code className="stage-p">.chronofs/objects/&lt;sha256&gt;</code>
          <p>Immutable blobs, trees and commits, each stored under the SHA-256 of its own text. Duplicates collapse to one.</p>
        </article>
        <div className="verb reveal"><code>update ref</code><span>branch → newest commit</span></div>
        <article className="stage reveal" data-stage="3">
          <span className="stage-n">D</span>
          <h3>Refs &amp; HEAD</h3>
          <code className="stage-p">.chronofs/HEAD · refs/heads/main</code>
          <p>Tiny text pointers. HEAD names a branch (or a commit, when detached); the branch names its latest commit.</p>
        </article>
      </div>

      <div className="chain reveal" aria-label="Commit chain diagram">
        <div className="chain-k">Each commit remembers its parent, and that chain <em>is</em> the history.</div>
        <div className="chain-row" id="chain-row">
          <div className="cnode"><span className="cnode-h">a41f9c02</span><span className="cnode-m">First snapshot</span></div>
          <span className="clink" />
          <div className="cnode"><span className="cnode-h">7be0d513</span><span className="cnode-m">Revise the plan</span></div>
          <span className="clink" />
          <div className="cnode is-tip"><span className="cnode-h">e2c86a7f</span><span className="cnode-m">Add chapter two</span><span className="cnode-tags"><b>main</b><b className="h">HEAD</b></span></div>
        </div>
      </div>
    </section>
  );
}
