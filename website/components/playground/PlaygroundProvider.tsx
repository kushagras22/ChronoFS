'use client';

/* Owns the simulated repository, the terminal buffer, command history, the
   guided tour and the object inspector. Other sections (hero, command list)
   reach the playground through this context. */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type FormEvent, type KeyboardEvent, type ReactNode, type RefObject,
} from 'react';
import { Repo } from '@/lib/engine';
import { execute, promptNode, SHELL, SUBCOMMANDS, type IO } from '@/lib/cli';
import { TOUR, TOUR_INTRO } from '@/lib/tour';

export interface TermLine { id: number; cls: string; node: ReactNode }

interface Ctx {
  repo: Repo;
  version: number;
  lines: TermLine[];
  input: string;
  setInput: (v: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  outRef: RefObject<HTMLDivElement | null>;
  onSubmit: (e: FormEvent) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  runCmd: (cmd: string) => void;
  startTour: () => void;
  tour: { step: number; total: number; note: string; nextLabel: string; autoOn: boolean };
  nextStep: () => void;
  toggleAuto: () => void;
  resetSandbox: () => void;
  inspectHash: string | null;
  setInspectHash: (h: string | null) => void;
}

const PlaygroundContext = createContext<Ctx | null>(null);

export function usePlayground() {
  const ctx = useContext(PlaygroundContext);
  if (!ctx) throw new Error('usePlayground must be used inside <PlaygroundProvider>');
  return ctx;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const INITIAL_LINES: TermLine[] = [
  { id: -2, cls: 'dim', node: 'ChronoFS playground: a faithful in-browser port of the C++ core.' },
  { id: -1, cls: 'dim', node: 'Type `help`, run `chronofs` for usage, or press Next step for a guided tour.' },
];

export function PlaygroundProvider({ children }: { children: ReactNode }) {
  const repoRef = useRef<Repo>(null as unknown as Repo);
  if (!repoRef.current) repoRef.current = new Repo();
  const repo = repoRef.current;

  const [version, setVersion] = useState(0);
  const [lines, setLines] = useState<TermLine[]>(INITIAL_LINES);
  const [input, setInput] = useState('');
  const [inspectHash, setInspectHash] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const outRef = useRef<HTMLDivElement>(null);

  const idRef = useRef(0);
  const history = useRef<string[]>([]);
  const hIdx = useRef(0);
  const busy = useRef(false);
  const reduce = useRef(false);

  // tour state: refs drive the async loop, state drives the UI
  const stepRef = useRef(0);
  const autoRef = useRef(false);
  const [step, setStep] = useState(0);
  const [note, setNote] = useState(TOUR_INTRO);
  const [nextLabel, setNextLabel] = useState('Next step');
  const [autoOn, setAutoOn] = useState(false);

  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  /* Collect terminal output for one action, then commit it in a single update. */
  const emit = useCallback((fn: (io: IO) => void) => {
    const buf: TermLine[] = [];
    let cleared = false;
    const io: IO = {
      print: (text, cls = '') => {
        for (const l of String(text).split('\n')) buf.push({ id: ++idRef.current, cls, node: l === '' ? '\u00a0' : l });
      },
      printRich: (node, cls = '') => { buf.push({ id: ++idRef.current, cls, node }); },
      clear: () => { buf.length = 0; cleared = true; },
    };
    fn(io);
    setLines((prev) => (cleared ? buf : [...prev, ...buf]));
    setVersion((v) => v + 1);
  }, []);

  const run = useCallback((raw: string) => {
    const line = raw.trim();
    repo.fresh = new Set();
    emit((io) => {
      io.printRich(promptNode(line), 'ln-cmd');
      if (!line) return;
      history.current.push(line);
      hIdx.current = history.current.length;
      execute(repo, line, io);
    });
  }, [emit, repo]);

  // keep the terminal scrolled to the end
  useEffect(() => {
    const el = outRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const typeAndRun = useCallback(async (cmd: string) => {
    busy.current = true;
    setInput('');
    if (!reduce.current) {
      let typed = '';
      for (const ch of cmd) { typed += ch; setInput(typed); await sleep(18 + Math.random() * 22); }
    } else setInput(cmd);
    await sleep(reduce.current ? 0 : 220);
    setInput('');
    run(cmd);
    busy.current = false;
  }, [run]);

  const runCmd = useCallback((cmd: string) => { if (!busy.current) void typeAndRun(cmd); }, [typeAndRun]);

  /* ---------- tour ---------- */
  const syncStep = (n: number) => {
    stepRef.current = n;
    setStep(n);
    if (n >= TOUR.length) setNextLabel('Replay tour');
  };

  const nextStep = useCallback(async () => {
    if (busy.current) return;
    if (stepRef.current >= TOUR.length) {
      repo.reset();
      emit((io) => io.clear());
      syncStep(0);
      setNextLabel('Next step');
    }
    const s = TOUR[stepRef.current];
    if (stepRef.current === 0 && repo.inited) {
      repo.reset();
      emit((io) => { io.clear(); io.print('Tour started. Sandbox reset.', 'dim'); });
    }
    const commits = repo.order.filter((h) => repo.typeOf(h) === 'commit');
    const cmd = s.cmd.replace('{C1}', commits[0] ? commits[0].slice(0, 8) : 'main');
    setNote(s.note);
    syncStep(stepRef.current + 1);
    await typeAndRun(cmd);
  }, [emit, repo, typeAndRun]);

  const toggleAuto = useCallback(async () => {
    autoRef.current = !autoRef.current;
    setAutoOn(autoRef.current);
    while (autoRef.current && stepRef.current < TOUR.length) {
      await nextStep();
      await sleep(reduce.current ? 600 : 1700);
    }
    if (autoRef.current) { autoRef.current = false; setAutoOn(false); }
  }, [nextStep]);

  const resetSandbox = useCallback(() => {
    autoRef.current = false;
    setAutoOn(false);
    repo.reset();
    syncStep(0);
    history.current = [];
    hIdx.current = 0;
    setNextLabel('Next step');
    setNote('Sandbox wiped. Press <strong>Next step</strong> or type your own commands.');
    emit((io) => { io.clear(); io.print('Sandbox wiped. Fresh empty folder at ~/demo.', 'dim'); });
  }, [emit, repo]);

  const startTour = useCallback(() => { if (stepRef.current === 0) void nextStep(); }, [nextStep]);

  /* ---------- input ---------- */
  const onSubmit = useCallback((e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const v = input;
    setInput('');
    run(v);
  }, [input, run]);

  const complete = useCallback(() => {
    const v = input;
    const parts = v.split(/\s+/);
    const last = parts[parts.length - 1];
    let pool: string[];
    if (parts.length === 1) pool = ['chronofs', ...SHELL];
    else if (parts.length === 2 && parts[0] === 'chronofs') pool = SUBCOMMANDS;
    else pool = [...repo.workingFiles(), ...repo.allDirs(), 'WORKING', 'INDEX', 'HEAD', 'main'];
    const hits = pool.filter((p) => p.startsWith(last));
    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0];
      setInput(parts.join(' ') + (parts.length === 1 || (parts[0] === 'chronofs' && parts.length === 2) ? ' ' : ''));
    } else if (hits.length > 1) {
      emit((io) => { io.printRich(promptNode(v), 'ln-cmd'); io.print(hits.join('   '), 'dim'); });
    }
  }, [emit, input, repo]);

  const onKeyDown = useCallback((e: KeyboardEvent<HTMLInputElement>) => {
    const h = history.current;
    if (e.key === 'ArrowUp') { if (hIdx.current > 0) { hIdx.current--; setInput(h[hIdx.current]); } e.preventDefault(); }
    else if (e.key === 'ArrowDown') { if (hIdx.current < h.length) { hIdx.current++; setInput(h[hIdx.current] || ''); } e.preventDefault(); }
    else if (e.key === 'Tab') { e.preventDefault(); complete(); }
    else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); emit((io) => io.clear()); }
  }, [complete, emit]);

  /* Delegated clicks: hashes open the inspector, commits load a checkout,
     files load a cat — wherever they appear on the page. */
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const t = target.closest<HTMLElement>('[data-hash]');
      if (t && t.dataset.hash && repo.objects.has(t.dataset.hash)) { setInspectHash(t.dataset.hash); return; }
      const c = target.closest<HTMLElement>('[data-checkout]');
      if (c && c.dataset.checkout) { setInput('chronofs checkout ' + c.dataset.checkout.slice(0, 8)); inputRef.current?.focus(); return; }
      const f = target.closest<HTMLElement>('[data-file]');
      if (f && f.dataset.file) { setInput('cat ' + f.dataset.file); inputRef.current?.focus(); }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [repo]);

  const value = useMemo<Ctx>(() => ({
    repo, version, lines, input, setInput, inputRef, outRef, onSubmit, onKeyDown, runCmd, startTour,
    tour: { step, total: TOUR.length, note, nextLabel, autoOn },
    nextStep: () => { void nextStep(); },
    toggleAuto: () => { void toggleAuto(); },
    resetSandbox, inspectHash, setInspectHash,
  }), [repo, version, lines, input, onSubmit, onKeyDown, runCmd, startTour, step, note, nextLabel, autoOn, nextStep, toggleAuto, resetSandbox, inspectHash]);

  return <PlaygroundContext.Provider value={value}>{children}</PlaygroundContext.Provider>;
}
