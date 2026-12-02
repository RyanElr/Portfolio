"use client";

import { useEffect, useRef } from "react";
import ExperienceRail from "@/components/ExperienceRail";
import ExperienceTilt from "@/components/ExperienceTilt";
import GsapReveal from "@/components/GsapReveal";
import ExperienceCard, { type Experience } from "@/components/ExperienceCard";
import { setNexusFocus } from "@/lib/nexusSignal";

export default function ExperienceList({ experiences }: { experiences: Experience[] }) {
  const list = useRef<HTMLUListElement>(null);

  // La carte au centre de l'écran met en avant son nœud dans la constellation.
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.expId ?? null;
          if (entry.isIntersecting) setNexusFocus(id);
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    node.querySelectorAll("[data-exp-id]").forEach((item) => observer.observe(item));
    const leave = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) setNexusFocus(null); });
    leave.observe(node);
    return () => {
      observer.disconnect();
      leave.disconnect();
      setNexusFocus(null);
    };
  }, [experiences]);

  return (
    <div className="relative">
      <ExperienceRail />

      <ul ref={list} className="relative space-y-5 pl-12 sm:pl-16">
        {experiences.map((exp, index) => (
          <li key={exp.id} data-exp-id={exp.id} className="relative">
            <GsapReveal delay={index * 0.12} y={30} rotateX={-22}>
              <ExperienceTilt>
                <ExperienceCard exp={exp} />
              </ExperienceTilt>
            </GsapReveal>
          </li>
        ))}
      </ul>
    </div>
  );
}
