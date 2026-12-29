import { Loader, Nav, ScrollEffects, SectionRouter, SkipLink } from '@/components/Chrome';
import { Hero } from '@/components/Hero';
import { Motive, HowItWorks } from '@/components/Story';
import { Marquee, Guarantees, Architecture, Cta } from '@/components/Sections';
import { Internals } from '@/components/Internals';
import { Commands, Build, Footer } from '@/components/Reference';
import { PlaygroundProvider } from '@/components/playground/PlaygroundProvider';
import { Playground } from '@/components/playground/Playground';
import { Inspector } from '@/components/playground/Inspector';

/* The whole site is one page; "/" and every section route render it. */
export function HomePage() {
  return (
    <PlaygroundProvider>
      <SkipLink />
      <Loader />
      <div className="grain" aria-hidden="true" />
      <Nav />

      <main id="main">
        <Hero />
        <Marquee />
        <Motive />
        <HowItWorks />
        <Playground />
        <Internals />
        <Guarantees />
        <Architecture />
        <Commands />
        <Build />
        <Cta />
      </main>

      <Footer />
      <Inspector />
      <ScrollEffects />
      <SectionRouter />
    </PlaygroundProvider>
  );
}
