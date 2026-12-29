/* Section routes. Each path is a real, statically generated page that renders
   the same single page and scrolls to its section; "/" is the top. */
export const SECTIONS = [
  { id: 'motive', path: '/motive' },
  { id: 'how', path: '/how-it-works' },
  { id: 'playground', path: '/playground' },
  { id: 'internals', path: '/internals' },
  { id: 'commands', path: '/commands' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

export function pathOf(id: SectionId): string {
  return SECTIONS.find((s) => s.id === id)!.path;
}

/* Section id for a pathname, or null for "/" and anything unknown. */
export function sectionOfPath(pathname: string): SectionId | null {
  const clean = pathname.replace(/\/+$/, '').replace(/\.html$/, '') || '/';
  return SECTIONS.find((s) => s.path === clean)?.id ?? null;
}
