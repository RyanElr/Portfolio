import * as THREE from "three";
import { GROUP_COLORS, buildNexusGraph, computeLayout, type NexusGroup, type NexusNode } from "@/lib/nexusGraph";
import { SECTION_COLORS } from "@/lib/sectionColors";

/* ══════════════════════════════════════════════════════════════════════════
   Moteur de la constellation, inspiré de Neural Nexus :
   polyèdres en fil lumineux, halos, arêtes colorées, impulsions et étoiles,
   tout en blending additif. Disposition stable autour du noyau « Ryan ».
   Caméra en orbite (glisser, molette, pincement), vols vers un nœud ou un
   groupe, rotation automatique au repos. Chaque image réécrit des buffers
   existants (aucune allocation dans la boucle).
══════════════════════════════════════════════════════════════════════════ */

export type NexusFrame = {
  dt: number;
  time: number;
  /** Ce qui est ouvert dans le panneau : identifiant de nœud ou « group:… ». */
  selectedId: string | null;
  /** Nœud mis en avant sans panneau (option survolée dans la recherche). */
  focusId: string | null;
  hoveredId: string | null;
  hidden: ReadonlySet<NexusGroup>;
  boost: number;
  /** Millisecondes écoulées depuis la dernière pulsation du noyau. */
  burstAge: number;
  /** Compteur de demandes de recentrage. */
  recenter: number;
  camera: THREE.PerspectiveCamera;
  width: number;
  height: number;
  /** Interface mesurée (px, repère du canvas) : bas de la barre du haut, haut du dock, panneau ouvert. */
  ui: NexusUi;
};

export type NexusUi = {
  top: number;
  dockTop: number;
  panel: { x: number; y: number; w: number; h: number } | null;
};

export type Nexus = {
  root: THREE.Group;
  update: (frame: NexusFrame) => void;
  /** Nœud cliquable le plus proche d'un point (coordonnées relatives au canvas), ou null. */
  pick: (x: number, y: number) => string | null;
  /** Orbite (déplacement du pointeur en pixels). */
  orbit: (dx: number, dy: number) => void;
  /** Zoom multiplicatif (> 1 : recule). */
  zoom: (factor: number) => void;
  mountLabels: (container: HTMLElement | null) => void;
  /** Précompile les shaders (dont les traînées) pour éviter un blocage au premier vol. */
  warmup: (gl: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene) => void;
  dispose: () => void;
};

type Options = { compact: boolean; reduced: boolean };

type Shape = "core" | "icosa" | "dodeca" | "octa" | "tetra" | "box";
function shapeOf(node: NexusNode): Shape {
  if (node.group === "core") return "core";
  if (node.group === "experience") return "icosa";
  if (node.group === "project") return "dodeca";
  if (node.family === "security") return "tetra";
  if (node.family === "devops") return "box";
  return "octa";
}

const BASE_ALPHA: Record<NexusGroup, number> = { core: 1, experience: 0.95, project: 0.95, tech: 0.75 };
const MIN_R = 12;
const MAX_R = 320;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.16, "rgba(255,255,255,.6)");
    g.addColorStop(0.42, "rgba(255,255,255,.14)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;

type NodeState = {
  data: NexusNode;
  index: number;
  color: THREE.Color;
  size: number;
  obj: THREE.Group;
  wire: THREE.LineSegments;
  halo: THREE.Sprite;
  mats: { wire: THREE.LineBasicMaterial; shell: THREE.LineBasicMaterial | null; core: THREE.MeshBasicMaterial | null; halo: THREE.SpriteMaterial };
  neighbors: Set<number>;
  phase: number;
  spin: number;
  pos: THREE.Vector3;
  highlight: number;
  emphasis: number;
  alpha: number;
  scale: number;
  sx: number;
  sy: number;
  sr: number;
  dist: number;
  onScreen: boolean;
  label: HTMLDivElement | null;
  labelShown: boolean;
};

type Pulse = { link: number; t: number; speed: number; forward: boolean };
type Spherical = { target: THREE.Vector3; r: number; th: number; ph: number };

export function createNexus({ compact, reduced }: Options): Nexus {
  const graph = buildNexusGraph(compact ? 14 : Infinity);
  const layout = computeLayout(graph);
  const P = layout.positions;
  const root = new THREE.Group();
  const nodesGroup = new THREE.Group();
  root.add(nodesGroup);

  const texture = glowTexture();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const track = <T extends THREE.BufferGeometry | THREE.Material>(item: T) => {
    if (item instanceof THREE.Material) materials.push(item);
    else geometries.push(item as THREE.BufferGeometry);
    return item;
  };

  /* ── Géométries partagées ─────────────────────────────────────────── */
  const solids: Record<Shape, THREE.BufferGeometry> = {
    core: track(new THREE.IcosahedronGeometry(1, 1)),
    icosa: track(new THREE.IcosahedronGeometry(1, 0)),
    dodeca: track(new THREE.DodecahedronGeometry(1, 0)),
    octa: track(new THREE.OctahedronGeometry(1, 0)),
    tetra: track(new THREE.TetrahedronGeometry(1.15, 0)),
    box: track(new THREE.BoxGeometry(1.25, 1.25, 1.25)),
  };
  const wires = Object.fromEntries(
    (Object.keys(solids) as Shape[]).map((key) => [key, track(new THREE.EdgesGeometry(solids[key]))]),
  ) as Record<Shape, THREE.EdgesGeometry>;

  /* ── Étoiles ──────────────────────────────────────────────────────── */
  const starCount = compact ? 700 : 1800;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const r = 500 + Math.random() * 900;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const hue = Math.random() < 0.22 ? [0.08, 0.14, 0.42, 0.9][(Math.random() * 4) | 0] + Math.random() * 0.03 : 0.55 + Math.random() * 0.25;
    tmpColor.setHSL(hue, 0.75, 0.55 + Math.random() * 0.3);
    starCol.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(
    starGeo,
    track(new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.75, fog: false, depthWrite: false })),
  );
  root.add(stars);

  /* ── Traînées d'hyperespace pendant les vols (buffers fixes, réécrits en place) ── */
  const warpCount = reduced ? 0 : compact ? 140 : 320;
  const warpPos = new Float32Array(Math.max(1, warpCount) * 6);
  const warpCol = new Float32Array(Math.max(1, warpCount) * 6);
  const warpSeed = new Float32Array(Math.max(1, warpCount) * 4); // x, y, z, longueur relative
  const warpTint = new Float32Array(Math.max(1, warpCount) * 3);
  const warpPalette = [new THREE.Color(SECTION_COLORS.core), new THREE.Color(SECTION_COLORS.experience), new THREE.Color("#ffffff"), new THREE.Color(SECTION_COLORS.project)];
  const respawnWarp = (i: number, initial: boolean) => {
    const angle = Math.random() * Math.PI * 2;
    const radius = 8 + Math.pow(Math.random(), 0.6) * 95;
    warpSeed[i * 4] = Math.cos(angle) * radius;
    warpSeed[i * 4 + 1] = Math.sin(angle) * radius * 0.75;
    warpSeed[i * 4 + 2] = initial ? -6 - Math.random() * 420 : -420 - Math.random() * 80;
    warpSeed[i * 4 + 3] = 0.5 + Math.random();
  };
  for (let i = 0; i < warpCount; i++) {
    respawnWarp(i, true);
    const c = warpPalette[(Math.random() * warpPalette.length) | 0];
    warpTint.set([c.r, c.g, c.b], i * 3);
  }
  const warpGeo = track(new THREE.BufferGeometry());
  warpGeo.setAttribute("position", new THREE.BufferAttribute(warpPos, 3).setUsage(THREE.DynamicDrawUsage));
  warpGeo.setAttribute("color", new THREE.BufferAttribute(warpCol, 3).setUsage(THREE.DynamicDrawUsage));
  const warpLines = new THREE.LineSegments(
    warpGeo,
    track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })),
  );
  warpLines.frustumCulled = false;
  warpLines.visible = false;
  // Le champ suit la caméra : les traînées rayonnent depuis le centre du cadre, dans le sens du vol.
  const warpRig = new THREE.Group();
  warpRig.add(warpLines);
  root.add(warpRig);
  let warp = 0;

  /* ── Nébuleuses : une par groupe, autour de son centre ───────────── */
  const nebulae = (Object.keys(GROUP_COLORS) as NexusGroup[]).map((group) => {
    const c = layout.centers[group];
    const material = track(new THREE.SpriteMaterial({ map: texture, color: new THREE.Color(GROUP_COLORS[group]), opacity: 0.04, ...additive }));
    const sprite = new THREE.Sprite(material);
    sprite.position.set(c[0] * 1.2, c[1] * 1.2, c[2] * 1.2);
    sprite.scale.setScalar(group === "core" ? 70 : group === "tech" ? 150 : 110);
    nodesGroup.add(sprite);
    return { group, material };
  });

  /* ── Nœuds (matériaux propres à chaque nœud pour l'atténuation individuelle) ─ */
  const adjacency = graph.nodes.map(() => new Set<number>());
  graph.links.forEach(([a, b]) => { adjacency[a].add(b); adjacency[b].add(a); });

  const nodes: NodeState[] = graph.nodes.map((data, index) => {
    const color = new THREE.Color(GROUP_COLORS[data.group]);
    const shape = shapeOf(data);
    const size =
      data.group === "core" ? 3.4 : data.group === "experience" ? 2.4 : data.group === "project" ? 2.1 : 1 + Math.min(1.1, Math.sqrt(data.degree) * 0.32);
    const obj = new THREE.Group();
    const wireMat = track(new THREE.LineBasicMaterial({ color, opacity: 0.95, ...additive }));
    const wire = new THREE.LineSegments(wires[shape], wireMat);
    obj.add(wire);
    // Petit écran : coque et noyau réservés aux nœuds principaux.
    const rich = !compact || data.group !== "tech";
    let shellMat: THREE.LineBasicMaterial | null = null;
    let coreMat: THREE.MeshBasicMaterial | null = null;
    if (rich) {
      shellMat = track(new THREE.LineBasicMaterial({ color, opacity: 0.22, ...additive }));
      const shell = new THREE.LineSegments(wires[shape], shellMat);
      shell.scale.setScalar(1.07);
      wire.add(shell);
      coreMat = track(new THREE.MeshBasicMaterial({ color, opacity: 0.1, ...additive }));
      const core = new THREE.Mesh(solids[shape], coreMat);
      core.scale.setScalar(0.62);
      obj.add(core);
    }
    const haloMat = track(new THREE.SpriteMaterial({ map: texture, color, opacity: 0.3, ...additive }));
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(5.2);
    obj.add(halo);
    obj.position.set(P[index * 3], P[index * 3 + 1], P[index * 3 + 2]);
    nodesGroup.add(obj);
    return {
      data,
      index,
      color,
      size,
      obj,
      wire,
      halo,
      mats: { wire: wireMat, shell: shellMat, core: coreMat, halo: haloMat },
      neighbors: adjacency[index],
      phase: Math.random() * Math.PI * 2,
      spin: (0.12 + Math.random() * 0.25) * (Math.random() < 0.5 ? -1 : 1),
      pos: new THREE.Vector3(P[index * 3], P[index * 3 + 1], P[index * 3 + 2]),
      highlight: 0,
      emphasis: 1,
      alpha: 1,
      scale: size,
      sx: 0,
      sy: 0,
      sr: 0,
      dist: 100,
      onScreen: false,
      label: null,
      labelShown: false,
    };
  });
  const byId = new Map(nodes.map((n) => [n.data.id, n]));
  const coreNode = nodes[0];

  /* ── Arêtes : un seul LineSegments à couleurs par sommet ─────────── */
  const L = graph.links.length;
  const edgePos = new Float32Array(L * 6);
  const edgeCol = new Float32Array(L * 6);
  const edgeGeo = track(new THREE.BufferGeometry());
  edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePos, 3).setUsage(THREE.DynamicDrawUsage));
  edgeGeo.setAttribute("color", new THREE.BufferAttribute(edgeCol, 3).setUsage(THREE.DynamicDrawUsage));
  const edges = new THREE.LineSegments(edgeGeo, track(new THREE.LineBasicMaterial({ vertexColors: true, opacity: 0.9, ...additive })));
  edges.frustumCulled = false;
  nodesGroup.add(edges);

  /* ── Impulsions qui voyagent le long des arêtes ──────────────────── */
  const pulseCount = reduced || !L ? 0 : compact ? 40 : 120;
  const pulsePos = new Float32Array(Math.max(1, pulseCount) * 3);
  const pulseCol = new Float32Array(Math.max(1, pulseCount) * 3);
  const pulseGeo = track(new THREE.BufferGeometry());
  pulseGeo.setAttribute("position", new THREE.BufferAttribute(pulsePos, 3).setUsage(THREE.DynamicDrawUsage));
  pulseGeo.setAttribute("color", new THREE.BufferAttribute(pulseCol, 3).setUsage(THREE.DynamicDrawUsage));
  const pulsePoints = new THREE.Points(
    pulseGeo,
    track(new THREE.PointsMaterial({ size: 2.4, map: texture, vertexColors: true, sizeAttenuation: true, ...additive })),
  );
  pulsePoints.frustumCulled = false;
  pulsePoints.visible = pulseCount > 0;
  nodesGroup.add(pulsePoints);

  // Réserve d'arêtes vers lesquelles les impulsions convergent (nœud ou groupe ouvert, sinon le noyau).
  const pool: number[] = [];
  const poolTarget = new Set<number>();
  const setPool = (targets: number[]) => {
    pool.length = 0;
    poolTarget.clear();
    targets.forEach((t) => poolTarget.add(t));
    graph.links.forEach(([a, b], i) => { if (poolTarget.has(a) || poolTarget.has(b)) pool.push(i); });
  };
  setPool([0]);

  const visibleLink = (i: number) => {
    const [a, b] = graph.links[i];
    return nodes[a].alpha > 0.05 && nodes[b].alpha > 0.05;
  };
  const spawn = (pulse: Pulse, initial: boolean) => {
    const usePool = pool.length > 0 && Math.random() < 0.75;
    for (let tries = 0; tries < 6; tries++) {
      pulse.link = usePool ? pool[(Math.random() * pool.length) | 0] : (Math.random() * L) | 0;
      if (visibleLink(pulse.link)) break;
    }
    const [a, b] = graph.links[pulse.link];
    pulse.forward = poolTarget.has(b) ? true : poolTarget.has(a) ? false : Math.random() < 0.5;
    pulse.t = initial ? Math.random() : 0;
    pulse.speed = 0.22 + Math.random() * 0.45;
    return pulse;
  };
  const pulses: Pulse[] = Array.from({ length: pulseCount }, () => spawn({ link: 0, t: 0, speed: 0, forward: true }, true));

  /* ── Anneau de sélection et onde du noyau ────────────────────────── */
  const ringGeo = track(
    new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 65 }, (_, i) => {
        const a = (i / 64) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
      }),
    ),
  );
  const ringMat = track(new THREE.LineBasicMaterial({ color: 0xffffff, opacity: 0, ...additive }));
  const ring = new THREE.Line(ringGeo, ringMat);
  root.add(ring);
  const shockMat = track(new THREE.LineBasicMaterial({ color: new THREE.Color(SECTION_COLORS.contact), opacity: 0, ...additive }));
  const shock = new THREE.Line(ringGeo, shockMat);
  root.add(shock);

  /* ── Libellés HTML ────────────────────────────────────────────────── */
  let labelContainer: HTMLElement | null = null;
  const mountLabels = (container: HTMLElement | null) => {
    nodes.forEach((n) => { n.label?.remove(); n.label = null; n.labelShown = false; });
    labelContainer = container;
    if (!container) return;
    for (const n of nodes) {
      const el = document.createElement("div");
      el.className = "nexus-label";
      el.dataset.kind = n.data.group;
      el.textContent = n.data.label;
      el.style.setProperty("--label-color", GROUP_COLORS[n.data.group]);
      container.appendChild(el);
      n.label = el;
    }
  };

  /* ── Caméra en coordonnées sphériques ─────────────────────────────── */
  const cam: Spherical = { target: new THREE.Vector3(), r: 120, th: 0.6, ph: 1.2 };
  const want: Spherical = { target: new THREE.Vector3(), r: 120, th: 0.6, ph: 1.2 };
  // `hop` : recul de la caméra à mi-parcours (elle traverse le champ d'étoiles) ;
  // `intensity` : force des traînées, selon la distance parcourue.
  let tween: { t0: number; dur: number; from: Spherical; to: Spherical; hop: number; intensity: number } | null = null;
  let lastInteract = -Infinity;
  let clock = 0;
  let started = false;
  let viewKey = "";
  let offX = 0;
  let offY = 0;
  let wasShifted = false;

  const copySph = (s: Spherical): Spherical => ({ target: s.target.clone(), r: s.r, th: s.th, ph: s.ph });
  const flyTo = (target: THREE.Vector3, r: number, th: number, ph: number, dur = 1.4) => {
    // Plus court chemin angulaire depuis l'azimut courant.
    let t = th;
    while (t - cam.th > Math.PI) t -= Math.PI * 2;
    while (t - cam.th < -Math.PI) t += Math.PI * 2;
    want.target.copy(target);
    want.r = r;
    want.th = t;
    want.ph = ph;
    if (reduced || !started) {
      tween = null;
      cam.target.copy(want.target);
      cam.r = want.r;
      cam.th = want.th;
      cam.ph = want.ph;
      return;
    }
    const travel = cam.target.distanceTo(want.target);
    tween = {
      t0: clock,
      dur,
      from: copySph(cam),
      to: copySph(want),
      hop: Math.min(60, travel * 0.45),
      intensity: Math.max(0, Math.min(1, (travel - 4) / 35)),
    };
  };
  const interact = () => {
    lastInteract = clock;
    if (tween) {
      tween = null;
      want.target.copy(cam.target);
      want.r = cam.r;
      want.th = cam.th;
      want.ph = cam.ph;
    }
  };
  const orbit = (dx: number, dy: number) => {
    interact();
    want.th -= dx * 0.0055;
    want.ph = Math.max(0.2, Math.min(Math.PI - 0.2, want.ph - dy * 0.0055));
  };
  const zoom = (factor: number) => {
    interact();
    want.r = Math.max(MIN_R, Math.min(MAX_R, want.r * factor));
  };

  // Distance qui fait tenir une sphère de rayon `radius` dans une zone de `w` × `h` pixels.
  const fitDistance = (radius: number, w: number, h: number, fov: number) => {
    const v = (fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(v / 2) * (w / Math.max(1, h)));
    return radius / Math.sin(Math.min(v, hfov) / 2);
  };

  const boundsOf = (list: NodeState[]) => {
    const c = new THREE.Vector3();
    if (!list.length) return { c, r: 20 };
    list.forEach((n) => c.add(n.pos));
    c.divideScalar(list.length);
    let m = 0;
    list.forEach((n) => { m = Math.max(m, n.pos.distanceTo(c) + n.size * 2); });
    return { c, r: m };
  };

  /* ── Boucle ───────────────────────────────────────────────────────── */
  const projected = new THREE.Vector3();

  const update = (frame: NexusFrame) => {
    const { dt, time, camera, width, height, hidden } = frame;
    clock += dt;
    const animate = !reduced;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 6);
    // Zone libre, d'après l'interface réellement mesurée : sous la barre du haut, au-dessus du dock,
    // à gauche d'un panneau latéral ou au-dessus d'une feuille basse.
    const ui = frame.ui;
    let freeLeft = 0;
    let freeRight = width;
    const freeTop = Math.min(height - 40, Math.max(0, ui.top));
    let freeBottom = Math.max(freeTop + 40, Math.min(height, ui.dockTop));
    if (frame.selectedId !== null && ui.panel) {
      const p = ui.panel;
      // Feuille basse : elle occupe toute la largeur. Panneau latéral : il occupe la droite.
      if (p.w > width * 0.6) freeBottom = Math.max(freeTop + 24, Math.min(freeBottom, p.y));
      else if (p.x + p.w / 2 > width / 2) freeRight = Math.max(freeLeft + 120, p.x);
      else freeLeft = Math.min(freeRight - 120, p.x + p.w);
    }
    const freeW = freeRight - freeLeft;
    const freeH = freeBottom - freeTop;

    const selectedGroup = frame.selectedId?.startsWith("group:") ? (frame.selectedId.slice(6) as NexusGroup) : null;
    const selected = !selectedGroup && frame.selectedId ? byId.get(frame.selectedId) ?? null : null;

    // Changement de cadrage demandé : vol vers le nœud, le groupe ou la vue d'ensemble.
    // La taille du panneau fait partie de la clé : dès qu'il est mesuré, la distance est recalculée.
    const panelKey = ui.panel ? `${Math.round(ui.panel.w)}x${Math.round(ui.panel.h)}` : "-";
    const key = `${frame.selectedId ?? ""}|${frame.recenter}|${hidden.size}|${panelKey}|${Math.round(freeW)}x${Math.round(freeH)}`;
    if (key !== viewKey) {
      const parts = viewKey.split("|");
      const recenterAsked = viewKey !== "" && Number(parts[1]) !== frame.recenter;
      const selectionChanged = parts[0] !== (frame.selectedId ?? "");
      const frameChanged = parts[3] !== panelKey || parts[4] !== `${Math.round(freeW)}x${Math.round(freeH)}`;
      viewKey = key;
      if (!started || recenterAsked || selectionChanged || frameChanged) {
        if (selected) {
          let reach = selected.size * 3;
          selected.neighbors.forEach((o) => { if (!hidden.has(nodes[o].data.group)) reach = Math.max(reach, nodes[o].pos.distanceTo(selected.pos)); });
          const r = Math.max(18, Math.min(160, fitDistance(reach * 0.75 + 6, freeW, freeH, camera.fov)));
          flyTo(selected.pos, r, cam.th + 0.35, 1.2);
          setPool([selected.index]);
        } else if (selectedGroup) {
          const members = nodes.filter((n) => n.data.group === selectedGroup);
          const b = boundsOf(members);
          const r = Math.max(24, Math.min(MAX_R, fitDistance(b.r + 4, freeW, freeH, camera.fov) * 0.95));
          flyTo(b.c, r, Math.atan2(b.c.x, b.c.z) + 0.25, 1.15);
          setPool(members.map((n) => n.index));
        } else {
          const r = Math.max(40, Math.min(MAX_R, fitDistance(layout.radius + 6, freeW, freeH, camera.fov) * 0.92));
          flyTo(new THREE.Vector3(), r, cam.th, 1.2, 1.6);
          setPool([0]);
        }
        if (animate) pulses.forEach((p) => spawn(p, false));
        started = true;
      }
    }

    // Nœuds : opacité selon le groupe masqué, la sélection et le survol.
    const wobble = animate ? 0.5 : 0;
    const burst = frame.burstAge < 4000 ? Math.exp(-frame.burstAge / 700) : 0;
    for (const n of nodes) {
      const o = n.index * 3;
      n.pos.set(P[o], P[o + 1], P[o + 2]);
      if (wobble && n.data.group !== "core") {
        n.pos.x += Math.sin(time * 0.32 + n.phase) * wobble;
        n.pos.y += Math.sin(time * 0.27 + n.phase * 1.7) * wobble;
        n.pos.z += Math.cos(time * 0.3 + n.phase * 0.6) * wobble;
      }
      n.obj.position.copy(n.pos);
      if (animate) {
        n.wire.rotation.y += dt * n.spin;
        n.wire.rotation.x += dt * n.spin * 0.4;
      }
      const id = n.data.id;
      const isHidden = hidden.has(n.data.group);
      const lit = !isHidden && (n === selected || id === frame.hoveredId || id === frame.focusId) ? 1 : 0;
      n.highlight = reduced ? lit : n.highlight + (lit - n.highlight) * k;
      let wanted = BASE_ALPHA[n.data.group];
      if (isHidden) wanted = 0;
      else if (selected) wanted = n === selected || n.neighbors.has(selected.index) ? 1 : 0.12;
      else if (selectedGroup) wanted = n.data.group === selectedGroup ? 1 : n.data.group === "core" ? 0.7 : 0.14;
      n.emphasis = reduced ? wanted : n.emphasis + (wanted - n.emphasis) * k;
      n.alpha = Math.min(1, isHidden ? n.emphasis : Math.max(n.emphasis, n.highlight));
      const isCore = n === coreNode;
      n.scale = n.size * (1 + 0.4 * n.highlight) * (isCore ? 1 + 0.35 * burst : 1);
      n.obj.scale.setScalar(n.scale);
      n.halo.scale.setScalar(5.2 * (1 + 0.7 * n.highlight + (isCore ? 1.2 * burst : 0)));
      n.mats.wire.opacity = 0.95 * n.alpha;
      if (n.mats.shell) n.mats.shell.opacity = 0.22 * n.alpha;
      if (n.mats.core) n.mats.core.opacity = (0.1 + 0.14 * n.highlight + (isCore ? 0.25 * burst : 0)) * n.alpha;
      n.mats.halo.opacity = (0.26 + 0.4 * n.highlight + (isCore ? 0.5 * burst : 0)) * n.alpha;
      n.obj.visible = n.alpha > 0.02;
    }

    // Arêtes : positions et couleurs réécrites dans les buffers existants.
    graph.links.forEach(([a, b], i) => {
      const na = nodes[a];
      const nb = nodes[b];
      const o = i * 6;
      edgePos[o] = na.pos.x; edgePos[o + 1] = na.pos.y; edgePos[o + 2] = na.pos.z;
      edgePos[o + 3] = nb.pos.x; edgePos[o + 4] = nb.pos.y; edgePos[o + 5] = nb.pos.z;
      const touchesSelection = selected && (na === selected || nb === selected);
      // Les liens projet ↔ expérience (« forts ») sont plus marqués que ceux des technos.
      const weight = graph.strong[i] ? 1.7 : 1;
      const fa = 0.42 * weight * Math.min(na.alpha, nb.alpha) * (touchesSelection ? 2 : 1 + 0.8 * Math.max(na.highlight, nb.highlight));
      edgeCol[o] = na.color.r * fa; edgeCol[o + 1] = na.color.g * fa; edgeCol[o + 2] = na.color.b * fa;
      edgeCol[o + 3] = nb.color.r * fa; edgeCol[o + 4] = nb.color.g * fa; edgeCol[o + 5] = nb.color.b * fa;
    });
    edgeGeo.attributes.position.needsUpdate = true;
    edgeGeo.attributes.color.needsUpdate = true;

    // Impulsions.
    if (pulseCount) {
      const speed = 1 + frame.boost * 2.5 + (selected ? 0.4 : 0) + warp * 3;
      for (let i = 0; i < pulseCount; i++) {
        const p = pulses[i];
        p.t += dt * p.speed * speed;
        if (p.t >= 1) spawn(p, false);
        const [ia, ib] = graph.links[p.link];
        const from = nodes[p.forward ? ia : ib];
        const to = nodes[p.forward ? ib : ia];
        const o = i * 3;
        pulsePos[o] = lerp(from.pos.x, to.pos.x, p.t);
        pulsePos[o + 1] = lerp(from.pos.y, to.pos.y, p.t);
        pulsePos[o + 2] = lerp(from.pos.z, to.pos.z, p.t);
        const fade = Math.sin(p.t * Math.PI) * Math.min(from.alpha, to.alpha);
        pulseCol[o] = (to.color.r * 0.6 + 0.4) * fade;
        pulseCol[o + 1] = (to.color.g * 0.6 + 0.4) * fade;
        pulseCol[o + 2] = (to.color.b * 0.6 + 0.4) * fade;
      }
      pulseGeo.attributes.position.needsUpdate = true;
      pulseGeo.attributes.color.needsUpdate = true;
    }

    for (const neb of nebulae) {
      const on = hidden.has(neb.group) ? 0 : selectedGroup ? (selectedGroup === neb.group ? 1.8 : 0.4) : selected ? 0.5 : 1;
      neb.material.opacity = 0.04 * on;
    }
    if (animate) stars.rotation.y += dt * 0.004;

    /* Caméra : vol en cours, sinon amortie vers la cible voulue ; rotation au repos. */
    if (animate && !frame.selectedId && !tween && clock - lastInteract > 3) want.th += dt * 0.05;
    if (tween) {
      const t = Math.min(1, (clock - tween.t0) / tween.dur);
      const e = easeInOut(t);
      cam.target.lerpVectors(tween.from.target, tween.to.target, e);
      cam.r = lerp(tween.from.r, tween.to.r, e) + Math.sin(Math.PI * e) * tween.hop;
      cam.th = lerp(tween.from.th, tween.to.th, e);
      cam.ph = lerp(tween.from.ph, tween.to.ph, e);
      warp = Math.sin(Math.PI * t) * tween.intensity;
      if (t >= 1) tween = null;
    } else {
      warp = Math.max(0, warp - dt * 3);
      const kc = reduced ? 1 : 1 - Math.exp(-dt * 7);
      cam.target.lerp(want.target, kc);
      cam.r = lerp(cam.r, want.r, kc);
      cam.th = lerp(cam.th, want.th, kc);
      cam.ph = lerp(cam.ph, want.ph, kc);
    }
    const sp = Math.sin(cam.ph);
    camera.position.set(cam.target.x + cam.r * sp * Math.sin(cam.th), cam.target.y + cam.r * Math.cos(cam.ph), cam.target.z + cam.r * sp * Math.cos(cam.th));
    camera.lookAt(cam.target);

    // Décalage du cadre : la cible se place au centre de la zone libre (à gauche du panneau,
    // au-dessus de la feuille basse, sous la barre d'outils).
    const centerX = (freeLeft + freeRight) / 2;
    const centerY = (freeTop + freeBottom) / 2;
    const wantX = width / 2 - centerX;
    const wantY = height / 2 - centerY;
    const ko = reduced ? 1 : 1 - Math.exp(-dt * 5);
    offX = lerp(offX, wantX, ko);
    offY = lerp(offY, wantY, ko);
    const shifted = Math.abs(offX) > 0.5 || Math.abs(offY) > 0.5;
    if (shifted) camera.setViewOffset(width, height, offX, offY, width, height);
    else if (wasShifted) camera.clearViewOffset();
    wasShifted = shifted;
    camera.updateMatrixWorld();

    // Traînées : les segments avancent vers la caméra, s'allongent et s'éclairent avec la vitesse.
    warpLines.visible = warpCount > 0 && warp > 0.01;
    if (warpLines.visible) {
      warpRig.position.copy(camera.position);
      warpRig.quaternion.copy(camera.quaternion);
      const advance = dt * (80 + 1100 * warp);
      for (let i = 0; i < warpCount; i++) {
        const o4 = i * 4;
        warpSeed[o4 + 2] += advance;
        if (warpSeed[o4 + 2] > -6) respawnWarp(i, false);
        const x = warpSeed[o4], y = warpSeed[o4 + 1], z = warpSeed[o4 + 2];
        const length = (3 + 75 * warp) * warpSeed[o4 + 3];
        const o = i * 6;
        warpPos[o] = x; warpPos[o + 1] = y; warpPos[o + 2] = z;
        warpPos[o + 3] = x; warpPos[o + 4] = y; warpPos[o + 5] = z - length;
        // Plus lumineux de près ; la queue s'éteint.
        const near = Math.min(1, (430 + z) / 300);
        const glow = warp * near * 0.85;
        warpCol[o] = warpTint[i * 3] * glow; warpCol[o + 1] = warpTint[i * 3 + 1] * glow; warpCol[o + 2] = warpTint[i * 3 + 2] * glow;
        warpCol[o + 3] = 0; warpCol[o + 4] = 0; warpCol[o + 5] = 0;
      }
      warpGeo.attributes.position.needsUpdate = true;
      warpGeo.attributes.color.needsUpdate = true;
    }

    // Anneau : nœud sélectionné, sinon option survolée dans la recherche, sinon nœud survolé.
    const ringed = selected ?? (frame.focusId ? byId.get(frame.focusId) : undefined) ?? (frame.hoveredId ? byId.get(frame.hoveredId) : undefined);
    if (ringed && ringed.alpha > 0.1) {
      ring.position.copy(ringed.pos);
      ring.quaternion.copy(camera.quaternion);
      ring.rotateZ(time * 0.6);
      ring.scale.setScalar(ringed.scale * 2.4 + (animate ? Math.sin(time * 2) * 0.15 : 0));
      ringMat.color.copy(ringed.color);
      ringMat.opacity = lerp(ringMat.opacity, 0.85 * Math.max(0.4, ringed.highlight), reduced ? 1 : 0.12);
    } else {
      ringMat.opacity = lerp(ringMat.opacity, 0, reduced ? 1 : 0.15);
    }
    ring.visible = ringMat.opacity > 0.01;

    // Onde qui part du noyau après un envoi réussi.
    const wave = Math.min(1, frame.burstAge / 1600);
    shock.position.copy(coreNode.pos);
    shock.quaternion.copy(camera.quaternion);
    shock.scale.setScalar(4 + wave * 40);
    shockMat.opacity = wave < 1 && animate ? (1 - wave) * 0.7 : 0;
    shock.visible = shockMat.opacity > 0.01;

    // Projection écran : picking et libellés.
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    const halfH = height / 2;
    for (const n of nodes) {
      projected.copy(n.pos).project(camera);
      n.onScreen = projected.z < 1 && n.obj.visible;
      n.sx = (projected.x * 0.5 + 0.5) * width;
      n.sy = (-projected.y * 0.5 + 0.5) * height;
      n.dist = camera.position.distanceTo(n.pos);
      n.sr = ((n.scale * 1.2) / Math.max(0.001, n.dist * tanHalf)) * halfH;
    }

    if (labelContainer) {
      for (const n of nodes) {
        const el = n.label;
        if (!el) continue;
        const g = n.data.group;
        let opacity: number;
        if (selected) opacity = n === selected ? 1 : n.neighbors.has(selected.index) ? 0.85 : 0;
        else if (selectedGroup) opacity = g === selectedGroup || g === "core" ? 0.9 : 0;
        else if (g === "tech") opacity = n.dist < 42 ? 0.75 : 0;
        else opacity = g === "core" ? 1 : 0.8;
        opacity = Math.min(n.alpha, Math.max(opacity, n.highlight));
        if (opacity < 0.03 || !n.onScreen) {
          if (n.labelShown) { el.style.opacity = "0"; n.labelShown = false; }
          continue;
        }
        n.labelShown = true;
        el.style.transform = `translate3d(${(n.sx + 12).toFixed(1)}px, ${(n.sy - 10).toFixed(1)}px, 0)`;
        el.style.opacity = opacity.toFixed(3);
        const state = n === selected ? "sel" : n.highlight > 0.5 ? "hot" : "";
        if (el.dataset.state !== state) el.dataset.state = state;
      }
    }
  };

  const pick = (x: number, y: number) => {
    let best: NodeState | null = null;
    let bestScore = Infinity;
    for (const n of nodes) {
      if (!n.onScreen || n.alpha < 0.15) continue;
      const d = Math.hypot(n.sx - x, n.sy - y);
      // Zone cliquable agrandie pour les petits nœuds (au moins 18 px).
      const radius = Math.max(18, n.sr * 1.3);
      if (d > radius) continue;
      const score = d / radius;
      if (score < bestScore) { bestScore = score; best = n; }
    }
    return best ? best.data.id : null;
  };

  const dispose = () => {
    nodes.forEach((n) => { n.label?.remove(); n.label = null; });
    labelContainer = null;
    root.removeFromParent();
    root.clear();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    texture.dispose();
  };

  // Compile les shaders d'avance (traînées comprises, masquées au repos) : le premier vol ne
  // bloque plus la page, ce qui évitait qu'un geste de pavé tactile soit fusionné en un « cran ».
  // Compilé avec la scène réellement rendue (brouillard, environnement) : sinon les programmes
  // n'ont pas la même clé de cache et sont recompilés au premier vol.
  const warmup = (gl: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene) => {
    const wasVisible = warpLines.visible;
    warpLines.visible = warpCount > 0;
    try {
      gl.compile(scene, camera);
      // Three.js ne finalise un programme (vérifications, uniformes) qu'à son premier usage : un
      // rendu immédiat, traînées comprises, paie ce coût au chargement plutôt qu'au premier vol.
      // Au repos les traînées sont éteintes (couleurs nulles, mélange additif) : rien ne se voit.
      gl.render(scene, camera);
    } finally {
      warpLines.visible = wasVisible;
    }
  };

  return { root, update, pick, orbit, zoom, mountLabels, warmup, dispose };
}
