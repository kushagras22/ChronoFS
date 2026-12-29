'use client';

/* Site chrome: intro loader, navigation, tour links and the page-wide scroll
   effects (reveals, counters). */
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { sha256Hex } from '@/lib/sha256';
import { pathOf, sectionOfPath, SECTIONS, type SectionId } from '@/lib/routes';
import { Roll } from './Roll';
import { usePlayground } from './playground/PlaygroundProvider';

const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- routing ----------
   Sections live at real paths (/playground, /how-it-works…). Going to one
   scrolls to it and updates the URL with pushState, so the page never reloads
   and the playground keeps its state. `null` means the top, at "/". */
function scrollToSection(id: SectionId | null, smooth: boolean) {
  const behavior: ScrollBehavior = smooth && !prefersReduced() ? 'smooth' : 'auto';
  if (id === null) window.scrollTo({ top: 0, behavior });
  else document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
}

export function goTo(id: SectionId | null) {
  document.body.classList.remove('nav-open'); // the mobile menu locks scrolling
  scrollToSection(id, true);
  const path = id === null ? '/' : pathOf(id);
  if (window.location.pathname !== path) window.history.pushState(null, '', path);
}

export function goPlay() { goTo('playground'); }

/* Let modified clicks (new tab, new window) follow the real href. */
const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export function SectionLink({ to, className, children, ...rest }: {
  to: SectionId | null; className?: string; children: ReactNode; 'aria-label'?: string;
}) {
  return (
    <a
      {...rest} className={className} href={to === null ? '/' : pathOf(to)}
      onClick={(e) => { if (!isPlainClick(e)) return; e.preventDefault(); goTo(to); }}
    >
      {children}
    </a>
  );
}

/* Scrolls to the section named by the URL on first load and on back/forward. */
export function SectionRouter() {
  useEffect(() => {
    const id = sectionOfPath(window.location.pathname);
    if (id) requestAnimationFrame(() => scrollToSection(id, false));
    const onPop = () => scrollToSection(sectionOfPath(window.location.pathname), true);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return null;
}

/* Keyboard skip link: moves focus to the main content without touching the URL. */
export function SkipLink() {
  return (
    <a
      className="skip" href="/"
      onClick={(e) => {
        e.preventDefault();
        const main = document.getElementById('main');
        if (!main) return;
        main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: 'start' });
      }}
    >
      Skip to content
    </a>
  );
}

/* ---------- loader ---------- */
export function Loader() {
  const [state, setState] = useState<'run' | 'done' | 'gone'>('run');
  const n = useRef<HTMLSpanElement>(null);
  const h = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const timers: number[] = [];
    const finish = () => {
      document.documentElement.classList.add('is-ready');
      setState('done');
      timers.push(window.setTimeout(() => setState('gone'), 900));
    };
    if (prefersReduced()) { finish(); return () => timers.forEach(clearTimeout); }
    const t0 = performance.now(), dur = 1100;
    const frame = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      if (n.current) n.current.textContent = String(Math.round(eased * 100)).padStart(3, '0');
      if (h.current) h.current.textContent = sha256Hex('snapshot' + Math.floor(t / 40)).slice(0, 16);
      if (p < 1) raf = requestAnimationFrame(frame); else timers.push(window.setTimeout(finish, 150));
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }, []);

  if (state === 'gone') return null;
  return (
    <div className={`loader${state === 'done' ? ' is-done' : ''}`} id="loader" aria-hidden="true">
      <div className="loader-in">
        <span className="loader-k">restoring snapshot</span>
        <span className="loader-n" ref={n}>000</span>
        <span className="loader-h" ref={h}>0000000000000000</span>
      </div>
    </div>
  );
}

/* ---------- links that open the playground and start the tour ---------- */
export function TourLink({ className, children }: { className: string; children: ReactNode }) {
  const { startTour } = usePlayground();
  return (
    <a
      className={className} href={pathOf('playground')}
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        e.preventDefault();
        goPlay();
        setTimeout(startTour, prefersReduced() ? 0 : 700);
      }}
    >
      {children}
    </a>
  );
}

/* ---------- navigation ---------- */
const NAV_LABELS: Record<SectionId, string> = {
  motive: 'Motive',
  how: 'How it works',
  playground: 'Playground',
  internals: 'Internals',
  commands: 'Commands',
};

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    SECTIONS.forEach(({ id }) => { const s = document.getElementById(id); if (s) obs.observe(s); });
    return () => { window.removeEventListener('scroll', onScroll); obs.disconnect(); };
  }, []);

  useEffect(() => { document.body.classList.toggle('nav-open', open); }, [open]);

  return (
    <header className={`nav${scrolled ? ' is-scrolled' : ''}`} id="nav">
      <SectionLink to={null} className="brand" aria-label="ChronoFS home">
        <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" /><path d="M16 8v8l5 4" /></svg>
        <span>Chrono<em>FS</em></span>
      </SectionLink>
      <nav className="nav-links" id="nav-links" aria-label="Primary" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpen(false); }}>
        {SECTIONS.map(({ id }) => (
          <SectionLink key={id} to={id} className={active === id ? 'is-on' : undefined}>{NAV_LABELS[id]}</SectionLink>
        ))}
      </nav>
      <div className="nav-end">
        <a className="btn btn-ghost btn-sm has-roll" href="https://github.com/kushagras22/ChronoFS" target="_blank" rel="noopener"><Roll text="Source" /></a>
        <TourLink className="btn btn-solid btn-sm has-roll"><Roll text="Try it live" /></TourLink>
        <button className="burger has-roll" id="burger" type="button" aria-expanded={open} aria-controls="nav-links" onClick={() => setOpen((o) => !o)}><Roll text="Menu" /></button>
      </div>
    </header>
  );
}

/* ---------- reveal-on-scroll and counters ---------- */
export function ScrollEffects() {
  useEffect(() => {
    const reduce = prefersReduced();
    const revObs = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revObs.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach((el) => revObs.observe(el));

    const cntObs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        cntObs.unobserve(e.target);
        const el = e.target as HTMLElement;
        const end = Number(el.dataset.count);
        if (reduce || end === 0) { el.textContent = String(end); return; }
        const t0 = performance.now();
        const f = (t: number) => {
          const p = Math.min(1, (t - t0) / 1400);
          el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 4))));
          if (p < 1) requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
    }, { threshold: 0.6 });
    document.querySelectorAll('[data-count]').forEach((el) => cntObs.observe(el));

    return () => { revObs.disconnect(); cntObs.disconnect(); };
  }, []);
  return null;
}
