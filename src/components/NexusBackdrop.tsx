"use client";

import dynamic from "next/dynamic";

// Three.js n'a rien à faire côté serveur : la scène est chargée uniquement dans le navigateur.
const NexusScene = dynamic(() => import("@/components/NexusScene"), { ssr: false, loading: () => null });

/** Constellation 3D plein écran ; `onUnavailable` est appelé si WebGL n'est pas disponible. */
export default function NexusBackdrop({ onUnavailable }: { onUnavailable?: () => void }) {
  return <NexusScene onUnavailable={onUnavailable} />;
}
