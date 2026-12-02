"use client";

import ExperienceTilt from "@/components/ExperienceTilt";
import styles from "./HeroSpecialties.module.css";

const ITEMS = [
  { title: "Interfaces 3D", subtitle: "& animations", icon: "◇", tone: "cyan" },
  { title: "Front & back", subtitle: "modernes", icon: "</>", tone: "violet" },
] as const;

export default function HeroSpecialties() {
  return (
    <div className={styles.row}>
      {ITEMS.map((item) => (
        <ExperienceTilt key={item.title} className={styles.stage} maxX={10} maxY={14} lift={4}>
          <div className={styles.plaque} data-tone={item.tone}>
            {/* Le verre est un calque séparé : un flou d'arrière-plan sur le parent aplatirait la profondeur 3D. */}
            <span className={`glass-strong ${styles.face}`} aria-hidden="true" />
            <span className={styles.icon} aria-hidden="true">{item.icon}</span>
            <span className={styles.copy}>
              <strong>{item.title}</strong>
              <span>{item.subtitle}</span>
            </span>
          </div>
        </ExperienceTilt>
      ))}
    </div>
  );
}
