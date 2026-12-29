'use client';

import { useEffect, useRef } from 'react';
import { sha256Hex } from '@/lib/sha256';
import { Roll } from './Roll';
import { SectionLink, TourLink } from './Chrome';

const CX = 200, CY = 200;
const pad = (n: number) => String(n).padStart(2, '0');
const GLYPHS = sha256Hex('chronofs');
const BEADS = 7;

/* The "time" a footer or dial shows: the current second, hashed like a commit. */
export function nowStamp() {
  const d = new Date();
  const ts = Math.floor(d.getTime() / 1000);
  return { d, ts, hash: sha256Hex('commit\ntime ' + ts).slice(0, 8) };
}

function Dial() {
  const hm = useRef<SVGLineElement>(null);
  const hs = useRef<SVGLineElement>(null);
  const dh = useRef<HTMLSpanElement>(null);
  const dt = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tickClock = () => {
      const d = new Date();
      const s = d.getSeconds() + d.getMilliseconds() / 1000;
      const m = d.getMinutes() + s / 60;
      hs.current?.setAttribute('transform', `rotate(${s * 6} ${CX} ${CY})`);
      hm.current?.setAttribute('transform', `rotate(${m * 6} ${CX} ${CY})`);
    };
    const tickHash = () => {
      const { d, hash } = nowStamp();
      if (dh.current) dh.current.textContent = hash;
      if (dt.current) dt.current.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    };
    tickHash();
    const iv = window.setInterval(tickHash, 1000);
    let raf = 0;
    if (!reduce) { const loop = () => { tickClock(); raf = requestAnimationFrame(loop); }; loop(); }
    else tickClock();
    return () => { clearInterval(iv); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="hero-dial reveal" aria-hidden="true">
      <svg id="dial" viewBox="0 0 400 400">
        {/* Outer tick ring: 60 ticks, every 5th long */}
        <g className="d-ticks">
          {Array.from({ length: 60 }, (_, i) => {
            const a = (i / 60) * Math.PI * 2;
            const r1 = 188, r2 = i % 5 === 0 ? 172 : 180;
            return (
              <line key={i} x1={CX + Math.sin(a) * r1} y1={CY - Math.cos(a) * r1} x2={CX + Math.sin(a) * r2} y2={CY - Math.cos(a) * r2}
                className={i % 5 === 0 ? 'tk tk-l' : 'tk'} />
            );
          })}
        </g>
        {/* Rotating rings; commit beads on the outer one */}
        <g className="d-ring d-ring-a">
          <circle cx={CX} cy={CY} r={150} className="ring" />
          {Array.from({ length: BEADS }, (_, i) => {
            const a = (i / BEADS) * Math.PI * 2 - Math.PI / 2;
            const head = i === BEADS - 1;
            return <circle key={i} cx={CX + Math.cos(a) * 150} cy={CY + Math.sin(a) * 150} r={head ? 7 : 4.5} className={head ? 'bead bead-head' : 'bead'} />;
          })}
        </g>
        <g className="d-ring d-ring-b">
          <circle cx={CX} cy={CY} r={118} className="ring ring-dash" />
          {Array.from({ length: 32 }, (_, i) => (
            <text key={i} x={CX} y={CY - 124} className="glyph" transform={`rotate(${(i / 32) * 360} ${CX} ${CY})`}>{GLYPHS[i]}</text>
          ))}
        </g>
        <g className="d-ring d-ring-c">
          <circle cx={CX} cy={CY} r={86} className="ring" />
        </g>
        {/* Hands */}
        <line ref={hm} x1={CX} y1={CY} x2={CX} y2={CY - 110} className="hand hand-m" />
        <line ref={hs} x1={CX} y1={CY + 18} x2={CX} y2={CY - 160} className="hand hand-s" />
        <circle cx={CX} cy={CY} r={4} className="hub" />
      </svg>
      <div className="dial-core">
        <span className="dial-k">HEAD</span>
        <span className="dial-h" ref={dh}>········</span>
        <span className="dial-t" ref={dt}>--:--:--</span>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="hero" id="top">
      <div className="hero-grid">
        <div className="hero-copy">
          <p className="eyebrow reveal"><span className="pulse" /> Version control · written from scratch in C++17</p>
          <h1 className="hero-title">
            <span className="line"><span className="w">Time travel</span></span>
            <span className="line"><span className="w">for your</span> <em className="w">files.</em></span>
          </h1>
          <p className="hero-sub reveal">ChronoFS snapshots your working directory into a content-addressed object store, so every version of every file can be inspected, compared and restored, with no Git underneath.</p>
          <div className="hero-cta reveal">
            <TourLink className="btn btn-solid has-roll"><Roll text="Run the live demo" /><span className="arrow" aria-hidden="true">→</span></TourLink>
            <SectionLink to="how" className="btn btn-ghost has-roll"><Roll text="See how it works" /></SectionLink>
          </div>
        </div>
        <Dial />
      </div>

      <dl className="hero-meta reveal">
        <div><dt>Language</dt><dd>C++17</dd></div>
        <div><dt>Addressing</dt><dd>SHA-256</dd></div>
        <div><dt>Objects</dt><dd>blob · tree · commit</dd></div>
        <div><dt>Dependencies</dt><dd>none</dd></div>
      </dl>
    </section>
  );
}
