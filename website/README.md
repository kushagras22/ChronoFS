# ChronoFS website

Next.js (App Router) + TypeScript, exported as a static site.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # static site in out/
npm start       # serve out/ locally
```

- `app/` — layout (fonts via `next/font`), page and global styles
- `components/` — page sections; `components/playground/` holds the CLI playground
- `lib/` — the in-browser ChronoFS engine (`engine.ts`, `sha256.ts`), the command
  interpreter (`cli.tsx`) and the guided tour (`tour.ts`)

The engine mirrors `src/vcs/` in the C++ project: same object formats and SHA-256
hashes, so objects created in the playground match the real `chronofs` binary.
