import { Loader, Nav, ScrollEffects } from '@/components/Chrome';
import { Hero } from '@/components/Hero';
import { Motive, HowItWorks } from '@/components/Story';
import { Marquee, Guarantees, Architecture, Cta } from '@/components/Sections';
import { Internals } from '@/components/Internals';
import { Commands, Build, Footer } from '@/components/Reference';
import { PlaygroundProvider } from '@/components/playground/PlaygroundProvider';
import { Playground } from '@/components/playground/Playground';
import { Inspector } from '@/components/playground/Inspector';

export default function Home() {
  return (
    <PlaygroundProvider>
      <a className="skip" href="#main">Skip to content</a>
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
    </PlaygroundProvider>
  );
}
