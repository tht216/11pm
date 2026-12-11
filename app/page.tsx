import { Hero } from "@/components/hero/hero";
import { StatsBanner } from "@/components/stats";
import { ForYouSection } from "@/components/for-you";
import { SiteDock } from "@/components/site-dock";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#faf4ea] text-[#2d1b12]">
      <Hero />
      <StatsBanner />
      <ForYouSection />
      <SiteDock />
    </main>
  );
}
