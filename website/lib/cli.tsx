/* The playground's command interpreter: `chronofs <cmd>` mirrors src/cli/main.cpp,
   plus a few clearly-labelled shell helpers (echo, cat, ls, tree…). Output goes
   through the IO callbacks as terminal lines. */
import type { ReactNode } from 'react';
import { Repo, formatTime, normalize } from './engine';

export interface IO {
  print: (text: string, cls?: string) => void;
  printRich: (node: ReactNode, cls?: string) => void;
  clear: () => void;
}

export const BANNER = [
  '   ____ _                             ______  _____ ',
  "  / ___| |__  _ __ ___  _ __   ___   / ___\\ \\/ / __|",
  " | |   | '_ \\| '__/ _ \\| '_ \\ / _ \\  \\___ \\>  <\\__ \\",
  ' | |___| | | | | | (_) | | | |  __/   ___) / . \\__) |',
  '  \\____|_| |_|_|  \\___/|_| |_|\\___|  |____/_/\\_\\___/',
];

export const USAGE = `chronofs - simple C++ versioned file manager

Commands:
  init
  add <path>...
  commit -m "<message>" [-a author]
  checkout <commit-hash | branch>
  status
  log
  diff <LEFT> <RIGHT>     # LEFT/RIGHT: WORKING | INDEX | HEAD | <commitHash>

FS helpers:
  fs-mkdir <dir>
  fs-touch <file>
  fs-rm <path>
  fs-mv <from> <to>`;

export const SUBCOMMANDS = ['init', 'add', 'commit', 'checkout', 'status', 'log', 'diff', 'fs-mkdir', 'fs-touch', 'fs-rm', 'fs-mv'];
export const SHELL = ['help', 'clear', 'reset', 'ls', 'cat', 'echo', 'tree'];

export function promptNode(line: string): ReactNode {
  return (
    <>
      <span className="p-user">you@chronofs</span>
      <span className="p-sep">:</span>
      <span className="p-path">~/demo</span>
      <span className="p-sep">$</span> {line}
    </>
  );
}

type Tok = string | { op: '>' | '>>' };

/* Tokenizer: quotes, > and >> */
function tokenize(line: string): { toks: Tok[] } | { error: string } {
  const toks: Tok[] = [];
  let cur = '', q: string | null = null, has = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = null; else cur += c; continue; }
    if (c === '"' || c === "'") { q = c; has = true; continue; }
    if (c === '>') {
      if (has || cur) { toks.push(cur); cur = ''; has = false; }
      if (line[i + 1] === '>') { toks.push({ op: '>>' }); i++; } else toks.push({ op: '>' });
      continue;
    }
    if (/\s/.test(c)) { if (has || cur) { toks.push(cur); cur = ''; has = false; } continue; }
    cur += c;
  }
  if (q) return { error: 'unterminated quote' };
  if (has || cur) toks.push(cur);
  return { toks };
}

function chronofs(repo: Repo, args: string[], io: IO) {
  const { print, printRich } = io;
  const expandHash = (tok: string) => {
    if (tok.length === 64 || ['WORKING', 'INDEX', 'HEAD'].includes(tok)) return tok;
    if (repo.refs.has('refs/heads/' + tok)) return tok;
    const full = repo.expandCommit(tok);
    if (full) { print(`(playground: expanded ${tok} to the full hash)`, 'dim'); return full; }
    return tok;
  };

  if (!args.length) {
    print(BANNER.join('\n'), 'banner');
    print('    ChronoFS - Time-travel for your files', 'tagline');
    print('');
    print(USAGE);
    return;
  }
  const cmd = args[0];
  if (!SUBCOMMANDS.includes(cmd)) { print('Unknown command: ' + cmd, 'err'); print(''); print(USAGE); return; }

  if (cmd === 'init') {
    if (repo.inited) return print('Already a chronofs repository (.chronofs exists)');
    repo.init();
    return print('Initialized empty repository in .chronofs', 'ok');
  }
  if (!repo.inited) return print('Not a chronofs repository (run `chronofs init`)', 'err');

  switch (cmd) {
    case 'add': {
      let ok = true;
      for (const p of args.slice(1)) ok = repo.addPath(p) && ok;
      if (args.length < 2) ok = true; // matches the binary: no paths, nothing to fail
      return print(ok ? 'Added' : 'Add failed', ok ? 'ok' : 'err');
    }
    case 'commit': {
      let msg = '', author = 'user';
      for (let i = 1; i < args.length; i++) {
        if (args[i] === '-m' && i + 1 < args.length) msg = args[++i];
        else if ((args[i] === '-a' || args[i] === '--author') && i + 1 < args.length) author = args[++i];
      }
      if (!msg) return print('commit requires -m "message"', 'err');
      const h = repo.commit(msg, author);
      return printRich(<>Committed <span className="hash" data-hash={h}>{h}</span></>, 'ok');
    }
    case 'checkout': {
      if (args.length < 2) return print('checkout <commit-hash | branch>', 'err');
      const t = expandHash(args[1]);
      const r = repo.checkout(t);
      if (r.ok) return print('Checked out ' + t, 'ok');
      return print('Checkout failed: ' + r.why, 'err');
    }
    case 'status': {
      for (const e of repo.status()) {
        if (e.state === 'clean') { print('clean', 'ok'); break; }
        printRich(<><span className={`st st-${e.state}`}>{e.state}</span>{'\t'}{e.path}</>);
      }
      return;
    }
    case 'log': {
      const entries = repo.log();
      if (!entries.length) return print('(no commits yet)', 'dim');
      for (const c of entries) {
        printRich(<span className="lg-c">commit <span className="hash" data-hash={c.hash}>{c.hash}</span></span>);
        print('Author: ' + c.author);
        print('Date:   ' + formatTime(c.time));
        print('');
        print('    ' + c.message);
      }
      return;
    }
    case 'diff': {
      if (args.length < 3) return print('diff <LEFT> <RIGHT>', 'err');
      for (const l of repo.diff(expandHash(args[1]), expandHash(args[2]))) print(l.text, l.cls);
      return;
    }
    case 'fs-mkdir':
      if (args.length < 2) return print('fs-mkdir <dir>', 'err');
      return print(repo.fsMkdirs(args[1]) ? 'ok' : 'fail');
    case 'fs-touch':
      if (args.length < 2) return print('fs-touch <file>', 'err');
      return print(repo.fsTouch(args[1]) ? 'ok' : 'fail');
    case 'fs-rm':
      if (args.length < 2) return print('fs-rm <path>', 'err');
      return print(repo.fsRemove(args[1]) ? 'ok' : 'fail');
    case 'fs-mv':
      if (args.length < 3) return print('fs-mv <from> <to>', 'err');
      return print(repo.fsMove(args[1], args[2]) ? 'ok' : 'fail');
  }
}

/* Playground shell helpers */
function shell(repo: Repo, cmd: string, args: string[], redirect: { op: string; file: string } | null, io: IO) {
  const { print, printRich, clear } = io;
  switch (cmd) {
    case 'help':
      print('Playground shell: everything runs in your browser, nothing touches your disk.', 'dim');
      print('');
      print('  chronofs <command>      run ChronoFS (try `chronofs` for usage)');
      print('  echo "text" > <file>    write a file   (>> appends)');
      print('  cat <file>              print a file');
      print('  ls [dir] · tree         list files');
      print('  clear · reset           clear screen · start over');
      print('');
      print('Tip: click any commit in History to load a checkout command.', 'dim');
      return;
    case 'clear': clear(); return;
    case 'reset':
      repo.reset(); clear();
      print('Sandbox wiped. Fresh empty folder at ~/demo.', 'dim');
      return;
    case 'echo': {
      const text = args.join(' ');
      if (!redirect) return print(text);
      const p = normalize(redirect.file);
      if (!p || p.split('/')[0] === '.chronofs') return print('echo: invalid path', 'err');
      if (repo.isDir(p)) return print(`echo: ${redirect.file}: Is a directory`, 'err');
      const prev = redirect.op === '>>' ? repo.files.get(p) || '' : '';
      repo.writeWorking(p, prev + text + '\n');
      return;
    }
    case 'cat': {
      if (!args.length) return print('cat: missing file', 'err');
      for (const a of args) {
        const p = normalize(a);
        if (p && repo.files.has(p)) print((repo.files.get(p) as string).replace(/\n$/, ''));
        else print(`cat: ${a}: No such file or directory`, 'err');
      }
      return;
    }
    case 'ls': {
      const base = args[0] ? normalize(args[0]) : '';
      if (base === null || (base && !repo.isDir(base) && !repo.files.has(base))) return print(`ls: cannot access '${args[0]}'`, 'err');
      if (repo.files.has(base)) return print(base);
      const prefix = base ? base + '/' : '';
      const names = new Set<string>();
      for (const f of repo.files.keys()) if (f.startsWith(prefix)) { const r = f.slice(prefix.length); names.add(r.includes('/') ? r.split('/')[0] + '/' : r); }
      for (const d of repo.allDirs()) if (d.startsWith(prefix)) { const r = d.slice(prefix.length); if (r) names.add(r.split('/')[0] + '/'); }
      const list = [...names].sort();
      if (!base && repo.inited) list.unshift('.chronofs/');
      if (!list.length) return print('(empty)', 'dim');
      printRich(<>{list.map((n, i) => (
        <span key={n}>{i > 0 ? '   ' : ''}<span className={n.endsWith('/') ? 'ls-dir' : undefined}>{n}</span></span>
      ))}</>);
      return;
    }
    case 'tree': {
      const lines = repo.treeLines();
      if (!lines.length) return print('(empty)', 'dim');
      print('.');
      lines.forEach((l) => print(l.prefix + l.name));
      return;
    }
  }
}

/* Run one command line (without echoing the prompt). */
export function execute(repo: Repo, line: string, io: IO) {
  const t = tokenize(line);
  if ('error' in t) { io.print('syntax error: ' + t.error, 'err'); return; }
  const toks = t.toks;
  let redirect: { op: string; file: string } | null = null;
  const ri = toks.findIndex((x) => typeof x === 'object');
  if (ri !== -1) {
    const file = toks[ri + 1];
    if (typeof file !== 'string') { io.print('syntax error near `>`', 'err'); return; }
    redirect = { op: (toks[ri] as { op: string }).op, file };
    toks.splice(ri);
  }
  const words = toks as string[];
  const [head, ...rest] = words;
  if (head === 'chronofs' || head === './chronofs') chronofs(repo, rest, io);
  else if (SUBCOMMANDS.includes(head)) chronofs(repo, words, io);
  else if (SHELL.includes(head)) shell(repo, head, rest, redirect, io);
  else io.print(`${head}: command not found, type \`help\``, 'err');
}
