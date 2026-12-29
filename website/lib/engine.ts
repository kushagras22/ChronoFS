/* In-browser port of the ChronoFS core (src/vcs/*). Same object formats, same
   SHA-256 content addressing, same status / checkout / diff rules, so what the
   playground prints matches the real binary. Only the disk is simulated. */
import { sha256Hex } from './sha256';

const MODE_FILE = '100644';
const MODE_DIR = '040000';

export type ObjType = 'blob' | 'tree' | 'commit';
export type StatusState = 'staged' | 'modified' | 'deleted' | 'untracked' | 'clean';
export interface StatusEntry { path: string; state: StatusState }
export interface TreeEntry { mode: string; name: string; hash: string }
export interface Commit { tree: string; parent: string; author: string; time: number; message: string }
export interface LogEntry extends Commit { hash: string }
export interface OutLine { cls: string; text: string }
export interface DiffLine { tag: ' ' | '+' | '-'; text: string }
export interface DiffResult { lines: DiffLine[]; A: string[]; B: string[]; dp: number[][]; path: [number, number][] }
export interface TreeLine { prefix: string; name: string; path: string; file: boolean }

export function formatTime(ts: number): string {
  const d = new Date(ts * 1000);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = (n: number) => String(n).padStart(2, '0');
  return `${days[d.getDay()]} ${mons[d.getMonth()]} ${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${d.getFullYear()}`;
}

/* LCS line diff, as in src/vcs/Diff.cpp. Returns the lines and the table. */
export function diffText(a: string, b: string): DiffResult {
  const split = (s: string) => {
    if (s === '') return [];
    const lines = s.split('\n');
    if (lines[lines.length - 1] === '') lines.pop(); // getline drops the trailing empty line
    return lines;
  };
  const A = split(a), B = split(b);
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++)
      dp[i + 1][j + 1] = A[i] === B[j] ? dp[i][j] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffLine[] = [];
  const path: [number, number][] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    path.push([i, j]);
    if (i > 0 && j > 0 && A[i - 1] === B[j - 1]) { out.push({ tag: ' ', text: A[i - 1] }); i--; j--; }
    else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) { out.push({ tag: '+', text: B[j - 1] }); j--; }
    else { out.push({ tag: '-', text: A[i - 1] }); i--; }
  }
  path.push([0, 0]);
  out.reverse();
  return { lines: out, A, B, dp, path };
}

export function normalize(p: string | null | undefined): string | null {
  if (p == null) return null;
  p = String(p).replace(/\\/g, '/');
  if (p.startsWith('/')) return null;
  const parts: string[] = [];
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') { if (!parts.length) return null; parts.pop(); continue; }
    parts.push(seg);
  }
  return parts.join('/'); // '' means the root (".")
}

export class Repo {
  files = new Map<string, string>();   // working tree: path -> content
  dirs = new Set<string>();            // explicit directories (implied ones are derived)
  objects = new Map<string, string>(); // hash -> raw object text
  order: string[] = [];                // insertion order of objects
  index = new Map<string, string>();   // path -> blob hash
  headRaw = '';                        // contents of .chronofs/HEAD
  refs = new Map<string, string>();    // 'refs/heads/main' -> hash ('' = unborn)
  inited = false;
  fresh = new Set<string>();           // objects created by the last command
  tick = 0;                            // keeps timestamps strictly increasing

  reset() {
    this.files = new Map();
    this.dirs = new Set();
    this.objects = new Map();
    this.order = [];
    this.index = new Map();
    this.headRaw = '';
    this.refs = new Map();
    this.inited = false;
    this.fresh = new Set();
    this.tick = 0;
  }

  /* ---------- object store ---------- */
  writeObject(content: string): string {
    const h = sha256Hex(content);
    if (!this.objects.has(h)) { this.objects.set(h, content); this.order.push(h); this.fresh.add(h); }
    return h;
  }
  writeBlob(data: string) { return this.writeObject('blob\n' + data); }
  hashBlob(data: string) { return sha256Hex('blob\n' + data); }
  typeOf(h: string): ObjType | null {
    const c = this.objects.get(h);
    return c ? (c.slice(0, c.indexOf('\n')) as ObjType) : null;
  }
  readBlob(h: string): string | null {
    const c = this.objects.get(h);
    return c && c.startsWith('blob\n') ? c.slice(5) : null;
  }
  readTree(h: string): TreeEntry[] | null {
    const c = this.objects.get(h);
    if (!c || !c.startsWith('tree\n')) return null;
    return c.slice(5).split('\n').filter(Boolean).map((l) => {
      const [mode, name, hash] = l.split(' ');
      return { mode, name, hash };
    });
  }
  readCommit(h: string): Commit | null {
    const c = this.objects.get(h);
    if (!c || !c.startsWith('commit\n')) return null;
    const r: Commit = { tree: '', parent: '', author: '', time: 0, message: '' };
    const lines = c.slice(7).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.startsWith('tree ')) r.tree = l.slice(5);
      else if (l.startsWith('parent ')) r.parent = l.slice(7);
      else if (l.startsWith('author ')) r.author = l.slice(7);
      else if (l.startsWith('time ')) r.time = Number(l.slice(5));
      else if (l === 'message') { r.message = lines.slice(i + 1).join('\n').replace(/\n$/, ''); break; }
    }
    return r.tree ? r : null;
  }
  writeTree(entries: TreeEntry[]) {
    return this.writeObject('tree\n' + entries.map((e) => `${e.mode} ${e.name} ${e.hash}\n`).join(''));
  }
  writeCommit(tree: string, parent: string, author: string, time: number, message: string) {
    let s = 'commit\n' + `tree ${tree}\n`;
    if (parent) s += `parent ${parent}\n`;
    s += `author ${author}\n` + `time ${time}\n` + 'message\n' + message + '\n';
    return this.writeObject(s);
  }

  /* ---------- refs ---------- */
  currentHeadRef() { return this.headRaw.startsWith('ref: ') ? this.headRaw.slice(5).trim() : ''; }
  resolveHEAD(): string | null {
    const ref = this.currentHeadRef();
    if (ref) return this.refs.get(ref) || null;
    return this.headRaw.trim() || null;
  }
  branchOf(hash: string): string[] {
    const out: string[] = [];
    for (const [k, v] of this.refs) if (v === hash) out.push(k.replace('refs/heads/', ''));
    return out;
  }

  /* ---------- working tree ---------- */
  workingFiles() { return [...this.files.keys()].sort(); }
  allDirs(): Set<string> {
    const s = new Set(this.dirs);
    for (const f of this.files.keys()) {
      const parts = f.split('/');
      for (let i = 1; i < parts.length; i++) s.add(parts.slice(0, i).join('/'));
    }
    return s;
  }
  isDir(p: string) { return p === '' || this.allDirs().has(p); }
  writeWorking(path: string, data: string) { this.files.set(path, data); }

  /* ---------- trees & commits ---------- */
  buildTree(): string {
    const items = [...this.index.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const rec = (prefix: string): string => {
      const entries: TreeEntry[] = [];
      const children = new Map<string, boolean>();
      for (const [path, hash] of items) {
        if (!path.startsWith(prefix)) continue;
        const rest = path.slice(prefix.length);
        const pos = rest.indexOf('/');
        if (pos === -1) entries.push({ mode: MODE_FILE, name: rest, hash });
        else children.set(rest.slice(0, pos), true);
      }
      [...children.keys()].sort().forEach((child) => {
        entries.push({ mode: MODE_DIR, name: child, hash: rec(prefix + child + '/') });
      });
      return this.writeTree(entries);
    };
    return rec('');
  }
  commitFiles(hash: string): Map<string, string> | null {
    const c = this.readCommit(hash);
    if (!c) return null;
    const files = new Map<string, string>();
    const walk = (th: string, prefix: string) => {
      const es = this.readTree(th);
      if (!es) return;
      for (const e of es) {
        if (e.mode === MODE_DIR) walk(e.hash, prefix + e.name + '/');
        else files.set(prefix + e.name, e.hash);
      }
    };
    walk(c.tree, '');
    return files;
  }
  headFiles(): Map<string, string> {
    const h = this.resolveHEAD();
    return h ? this.commitFiles(h) || new Map() : new Map();
  }

  /* ---------- porcelain ---------- */
  init() {
    if (this.inited) return false;
    this.inited = true;
    this.headRaw = 'ref: refs/heads/main\n';
    this.refs.set('refs/heads/main', '');
    return true;
  }

  addPath(raw: string): boolean {
    const rel = normalize(raw);
    if (rel === null || raw === '' || rel.split('/')[0] === '.chronofs') return false;
    const prefix = rel === '' ? '' : rel + '/';
    const covers = (f: string) => rel === '' || f === rel || f.startsWith(prefix);
    const working = new Set(this.workingFiles());
    const files = [...working].filter(covers);
    const gone = [...this.index.keys()].filter((f) => covers(f) && !working.has(f));
    if (!files.length && !gone.length) return false;
    for (const f of files) this.index.set(f, this.writeBlob(this.files.get(f) as string));
    for (const f of gone) this.index.delete(f);
    return true;
  }

  commit(message: string, author: string): string {
    const tree = this.buildTree();
    const parent = this.resolveHEAD() || '';
    let ts = Math.floor(Date.now() / 1000);
    if (ts <= this.tick) ts = this.tick + 1;
    this.tick = ts;
    const h = this.writeCommit(tree, parent, author, ts, message);
    const ref = this.currentHeadRef();
    if (ref) this.refs.set(ref, h);
    else this.headRaw = h + '\n';
    return h;
  }

  status(): StatusEntry[] {
    const out: StatusEntry[] = [];
    const head = this.headFiles();
    const working = new Set(this.workingFiles());
    const all = new Set([...working, ...this.index.keys(), ...head.keys()]);
    for (const rel of [...all].sort()) {
      const inW = working.has(rel);
      const idx = this.index.get(rel);
      if (idx === undefined) { out.push({ path: rel, state: inW ? 'untracked' : 'deleted' }); continue; }
      if (!inW) out.push({ path: rel, state: 'deleted' });
      else if (this.hashBlob(this.files.get(rel) as string) !== idx) out.push({ path: rel, state: 'modified' });
      else if (head.get(rel) !== idx) out.push({ path: rel, state: 'staged' });
    }
    if (!out.length) out.push({ path: '', state: 'clean' });
    return out;
  }

  checkout(target: string): { ok: true } | { ok: false; why: string } {
    if (!/^[A-Za-z0-9_-]+$/.test(target)) return { ok: false, why: 'unknown commit or branch: ' + target };
    let commitHash = target, branchRef = '';
    const tip = this.refs.get('refs/heads/' + target);
    if (tip) { commitHash = tip; branchRef = 'refs/heads/' + target; }
    const targetFiles = this.commitFiles(commitHash);
    if (!targetFiles) return { ok: false, why: 'unknown commit or branch: ' + target };

    for (const e of this.status()) {
      if (e.state === 'clean') break;
      if (e.state !== 'untracked')
        return { ok: false, why: `uncommitted changes (${e.state}: ${e.path}); commit them first` };
      const t = targetFiles.get(e.path);
      if (t !== undefined && this.hashBlob(this.files.get(e.path) as string) !== t)
        return { ok: false, why: 'untracked file would be overwritten: ' + e.path };
    }

    const current = this.headFiles();
    for (const p of current.keys()) {
      if (targetFiles.has(p)) continue;
      this.files.delete(p);
      // prune now-empty parent directories, like the C++ loop
      const parts = p.split('/'); parts.pop();
      while (parts.length) {
        const d = parts.join('/');
        const busy = [...this.files.keys()].some((f) => f.startsWith(d + '/')) ||
          [...this.dirs].some((x) => x.startsWith(d + '/'));
        if (busy) break;
        this.dirs.delete(d);
        parts.pop();
      }
    }
    for (const [p, h] of targetFiles) {
      if (current.get(p) === h) continue;
      this.files.set(p, this.readBlob(h) as string);
    }
    this.index = new Map(targetFiles);
    this.headRaw = branchRef ? `ref: ${branchRef}\n` : commitHash + '\n';
    return { ok: true };
  }

  log(): LogEntry[] {
    const out: LogEntry[] = [];
    let cur = this.resolveHEAD() || '';
    while (cur) {
      const c = this.readCommit(cur);
      if (!c) break;
      out.push({ hash: cur, ...c });
      cur = c.parent;
    }
    return out;
  }

  sideFiles(side: string): Map<string, string> | null {
    if (side === 'WORKING') {
      const m = new Map<string, string>();
      for (const f of this.workingFiles()) m.set(f, this.hashBlob(this.files.get(f) as string));
      return m;
    }
    if (side === 'INDEX') return new Map(this.index);
    const commit = side === 'HEAD' ? this.resolveHEAD() : side;
    if (!commit) return null;
    return this.commitFiles(commit);
  }

  diff(a: string, b: string): OutLine[] {
    const left = this.sideFiles(a);
    if (!left) return [{ cls: '', text: 'Left side not found' }];
    const right = this.sideFiles(b);
    if (!right) return [{ cls: '', text: 'Right side not found' }];
    const contentOf = (side: string, path: string, hash: string) =>
      side === 'WORKING' ? this.files.get(path) || '' : this.readBlob(hash) || '';
    const out: OutLine[] = [];
    const all = [...new Set([...left.keys(), ...right.keys()])].sort();
    for (const p of all) {
      const l = left.get(p), r = right.get(p);
      if (l !== undefined && r !== undefined && l === r) continue;
      out.push({ cls: 'd-head', text: 'diff -- ' + p });
      out.push({ cls: 'd-meta', text: '--- a/' + p });
      out.push({ cls: 'd-meta', text: '+++ b/' + p });
      const lb = l === undefined ? '' : contentOf(a, p, l);
      const rb = r === undefined ? '' : contentOf(b, p, r);
      for (const line of diffText(lb, rb).lines)
        out.push({ cls: line.tag === '+' ? 'd-add' : line.tag === '-' ? 'd-del' : 'd-ctx', text: line.tag + line.text });
    }
    if (!out.length) out.push({ cls: 'dim', text: '(no differences)' });
    return out;
  }

  /* ---------- fs helpers (fs-*) ---------- */
  fsTouch(raw: string): boolean {
    const p = normalize(raw);
    if (!p || this.isDir(p)) return !!p && this.isDir(p);
    if (!this.files.has(p)) this.files.set(p, '');
    return true;
  }
  fsMkdirs(raw: string): boolean {
    const p = normalize(raw);
    if (!p || this.isDir(p) || this.files.has(p)) return false; // create_directories: false if it exists
    this.dirs.add(p);
    return true;
  }
  fsRemove(raw: string): boolean {
    const p = normalize(raw);
    if (!p || p.split('/')[0] === '.chronofs') return false;
    this.files.delete(p);
    for (const f of [...this.files.keys()]) if (f.startsWith(p + '/')) this.files.delete(f);
    for (const d of [...this.dirs]) if (d === p || d.startsWith(p + '/')) this.dirs.delete(d);
    return true;
  }
  fsMove(rawFrom: string, rawTo: string): boolean {
    const from = normalize(rawFrom), to = normalize(rawTo);
    if (!from || !to) return false;
    if (this.files.has(from)) {
      if (this.isDir(to)) return false;
      this.files.set(to, this.files.get(from) as string);
      this.files.delete(from);
      return true;
    }
    if (this.isDir(from)) {
      if (this.files.has(to) || this.isDir(to)) return false;
      for (const f of [...this.files.keys()]) if (f.startsWith(from + '/')) {
        this.files.set(to + f.slice(from.length), this.files.get(f) as string);
        this.files.delete(f);
      }
      for (const d of [...this.dirs]) if (d === from || d.startsWith(from + '/')) {
        this.dirs.delete(d);
        this.dirs.add(to + d.slice(from.length));
      }
      return true;
    }
    return false;
  }

  /* Expand a unique commit-hash prefix (playground convenience). */
  expandCommit(token: string): string | null {
    if (!/^[0-9a-f]{4,63}$/.test(token)) return null;
    const hits = this.order.filter((h) => h.startsWith(token) && this.typeOf(h) === 'commit');
    return hits.length === 1 ? hits[0] : null;
  }

  /* Working tree as `tree`-style lines (used by the shell and the panel). */
  treeLines(): TreeLine[] {
    type Node = { [k: string]: Node | null };
    const root: Node = {};
    const put = (path: string, isFile: boolean) => {
      let node = root;
      const parts = path.split('/');
      parts.forEach((p, i) => {
        const leaf = i === parts.length - 1;
        if (node[p] === undefined) node[p] = leaf && isFile ? null : {};
        const next = node[p];
        if (next) node = next;
      });
    };
    for (const d of this.allDirs()) put(d, false);
    for (const f of this.files.keys()) put(f, true);
    const lines: TreeLine[] = [];
    const walk = (node: Node, prefix: string, base: string) => {
      const keys = Object.keys(node).sort((a, b) =>
        Number(node[a] === null) - Number(node[b] === null) || a.localeCompare(b));
      keys.forEach((k, i) => {
        const last = i === keys.length - 1;
        const full = base ? base + '/' + k : k;
        const child = node[k];
        lines.push({ prefix: prefix + (last ? '└── ' : '├── '), name: k + (child ? '/' : ''), path: full, file: child === null });
        if (child) walk(child, prefix + (last ? '    ' : '│   '), full);
      });
    };
    walk(root, '', '');
    return lines;
  }
}
