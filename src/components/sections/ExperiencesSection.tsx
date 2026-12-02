import ExperienceShowcase from "@/components/ExperienceShowcase";
import SectionHeading from "@/components/fx/SectionHeading";
import experiences from "@/data/experiences.json";

export default function ExperiencesSection() {
  return (
    <section className="flex min-h-[calc(100dvh-72px)] flex-col pt-6 lg:min-h-[calc(100dvh-96px)] lg:pt-8">
      <SectionHeading index="01" kicker="Parcours" title="Expériences">
        De freelance à développeur full‑stack en startup, j’ai surtout travaillé
        sur des interfaces complexes, des APIs et de la mise en production.
      </SectionHeading>

      <div className="flex-1">
        <ExperienceShowcase experiences={experiences} />
      </div>
    </section>
  );
}
