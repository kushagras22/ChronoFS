import { HomePage } from '@/components/HomePage';
import { SECTIONS } from '@/lib/routes';

// One static page per section (/playground, /how-it-works…). Each renders the
// same site; the client scrolls to the section named by the URL.
export function generateStaticParams() {
  return SECTIONS.map((s) => ({ section: s.path.slice(1) }));
}

// Anything else is a 404 (also required by the static export).
export const dynamicParams = false;

export default function SectionPage() {
  return <HomePage />;
}
