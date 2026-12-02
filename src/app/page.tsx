import NexusApp from "@/components/nexus/NexusApp";
import experiences from "@/data/experiences.json";
import { buildNexusGraph } from "@/lib/nexusGraph";

// Données structurées : le contenu n'étant plus rendu en page, on décrit la personne pour les moteurs.
function personJsonLd() {
  const graph = buildNexusGraph(12);
  const skills = graph.nodes.filter((n) => n.group === "tech").map((n) => n.label);
  const current = experiences[0];
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Ryan El R.",
    jobTitle: "Développeur full‑stack",
    description:
      "Développeur full‑stack : applications web, API, sécurité et interfaces animées en Next.js, React et Three.js.",
    knowsAbout: skills,
    worksFor: current ? { "@type": "Organization", name: current.entreprise } : undefined,
    sameAs: ["https://github.com/RyanElr", "https://www.linkedin.com/in/ryanelr/"],
  };
}

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        // Contenu statique généré depuis les données du dépôt (aucune saisie utilisateur).
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd()).replace(/</g, "\\u003c") }}
      />
      <NexusApp />
    </>
  );
}
