"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import emailjs from "@emailjs/browser";
import gsap from "gsap";

import GsapReveal from "@/components/GsapReveal";
import Magnetic from "@/components/fx/Magnetic";
import SectionHeading from "@/components/fx/SectionHeading";
import { setNexusBoost } from "@/lib/nexusSignal";

/* ── Zod schema ────────────────────────────────────────────────────────── */
const contactSchema = z.object({
  user_name: z
    .string()
    .trim()
    .min(2, "Le nom doit contenir au moins 2 caractères.")
    .max(60, "Le nom est trop long (60 max).")
    .regex(/^[\p{L}\p{M}\s\-’.']+$/u, "Le nom contient des caractères invalides."),
  user_email: z
    .string()
    .trim()
    .email("L'adresse email n'est pas valide.")
    .max(120, "L'email est trop long."),
  subject: z
    .string()
    .trim()
    .min(3, "Le sujet doit contenir au moins 3 caractères.")
    .max(120, "Le sujet est trop long (120 max)."),
  message: z
    .string()
    .trim()
    .min(10, "Le message doit contenir au moins 10 caractères.")
    .max(2000, "Le message est trop long (2000 max)."),
  // Honeypot is handled explicitly, so validation cannot fail silently.
  _honey: z.string().optional(),
});

type ContactFormData = z.infer<typeof contactSchema>;

/* ── Fake terminal lines ─────────────────────────────────────────────────── */
const TERMINAL_LINES = [
  "$ whoami",
  "Ryan · Développeur full-stack",
  "$ cat disponibilites.txt",
  "Applications web · API · Cybersécurité",
  "Parlons de votre prochain projet.",
];

export default function ContactSection() {
  const sendingRef = useRef(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const fireworksRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [sendError, setSendError] = useState("");
  const [terminalText, setTerminalText] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    mode: "onBlur", // validate on blur for a smooth UX
  });

  /* ── Typing effect in terminal ──────────────────────────────────────── */
  useEffect(() => {
    const full = TERMINAL_LINES.join("\n");
    let i = 0;
    const interval = setInterval(() => {
      i++;
      setTerminalText(full.slice(0, i));
      if (i >= full.length) clearInterval(interval);
    }, 28);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [terminalText]);

  /* ── Submit handler ─────────────────────────────────────────────────── */
  const onSubmit = async (data: ContactFormData) => {
    setSendError("");
    // Honeypot check
    if (data._honey) {
      setStatus("error");
      return;
    }
    if (sendingRef.current) return;

    const serviceId = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID;
    const templateId = process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID;
    const publicKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY;

    if (!serviceId || !templateId || !publicKey) {
      setSendError("L’envoi est momentanément indisponible. Ton message est conservé ici.");
      if (process.env.NODE_ENV === "development") console.warn("Configuration EmailJS manquante : service, modèle ou clé publique.");
      setStatus("error");
      return;
    }

    sendingRef.current = true;
    setStatus("sending");

    try {
      await emailjs.send(serviceId, templateId, {
        user_name: data.user_name,
        from_name: data.user_name,
        name: data.user_name,
        reply_to: data.user_email,
        email: data.user_email,
        user_email: data.user_email,
        subject: data.subject,
        title: data.subject,
        message: data.message,
      }, { publicKey });
    } catch (err: unknown) {
      const response = typeof err === "object" && err !== null
        ? err as { status?: unknown; text?: unknown; message?: unknown }
        : {};
      const code = typeof response.status === "number" ? response.status : 0;
      const detail = typeof response.text === "string" ? response.text
        : typeof response.message === "string" ? response.message
        : typeof err === "string" ? err : "Erreur sans détail fourni.";
      const description = `EmailJS (${code || "réseau"}) : ${detail}`;
      setSendError(code === 429
        ? "Le service reçoit trop de demandes. Patiente un instant avant de réessayer."
        : code === 0
        ? "Impossible de joindre le service d’envoi. Vérifie ta connexion puis réessaie."
        : "L’envoi n’a pas abouti. Ton message est conservé ici, tu peux réessayer.");
      if (process.env.NODE_ENV === "development") console.warn(description);
      setStatus("error");
      return;
    } finally {
      sendingRef.current = false;
    }

    // Delivery succeeded; a decorative animation must not change its status.
    setStatus("sent");
      reset();

    try {
      // Le noyau de la constellation s'emballe un instant.
      setNexusBoost(1);
      window.setTimeout(() => setNexusBoost(0), 1400);

      // Success card pulse
      if (cardRef.current) {
        gsap.fromTo(
          cardRef.current,
          { scale: 1, boxShadow: "0 18px 50px -24px rgba(0,0,0,0.9)" },
          {
            scale: 1.02,
            boxShadow: "0 0 80px -10px rgba(45,226,255,0.6)",
            duration: 0.3,
            yoyo: true,
            repeat: 1,
            ease: "power2.out",
          }
        );
      }

      // Fireworks
      if (fireworksRef.current) {
        const container = fireworksRef.current;
        container.innerHTML = "";
        const particles: HTMLSpanElement[] = [];
        const tones = ["#2DE2FF", "#9D6BFF", "#FF3FD8", "#34F5C5"];
        for (let i = 0; i < 14; i++) {
          const dot = document.createElement("span");
          dot.className = "absolute h-1.5 w-1.5 rounded-full";
          dot.style.background = tones[i % tones.length];
          dot.style.boxShadow = `0 0 8px ${tones[i % tones.length]}`;
          container.appendChild(dot);
          particles.push(dot);
        }
        particles.forEach((dot) => {
          const angle = Math.random() * Math.PI * 2;
          const distance = 50 + Math.random() * 60;
          gsap.fromTo(
            dot,
            { x: 0, y: 0, opacity: 1, scale: 1 },
            {
              x: Math.cos(angle) * distance,
              y: Math.sin(angle) * distance,
              opacity: 0,
              scale: 0.3,
              duration: 0.7 + Math.random() * 0.4,
              ease: "power2.out",
              onComplete: () => dot.remove(),
            }
          );
        });
      }
    } catch {
      // Keep the confirmed delivery status if a decorative effect fails.
    }
  };

  return (
    <section className="relative flex min-h-[calc(100dvh-72px)] flex-col pt-10 lg:min-h-[calc(100dvh-96px)] lg:pt-12">
      <SectionHeading index="03" kicker="Échanger" title="Contact">
        Un projet, une idée, ou juste envie de discuter technique ?
        Envoie‑moi un message, je reviens vers toi rapidement.
      </SectionHeading>

      {/* Deux colonnes sur bureau */}
      <div className="grid flex-1 grid-cols-1 items-start gap-8 lg:grid-cols-2">

        {/* GAUCHE — panneau décoratif */}
        <GsapReveal className="hidden flex-col gap-4 lg:flex" y={40}>
          {/* Faux terminal */}
          <div className="glass overflow-hidden">
            <div className="flex items-center gap-1.5 border-b border-rim px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan/70 shadow-[0_0_8px_var(--cyan)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-violet/70 shadow-[0_0_8px_var(--violet)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-magenta/70 shadow-[0_0_8px_var(--magenta)]" />
              <span className="ml-3 font-mono text-xs text-faint">zsh — nexus</span>
            </div>
            <div
              ref={terminalRef}
              className="h-40 overflow-hidden whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-accent/90 [text-shadow:0_0_8px_color-mix(in_oklab,var(--accent)_45%,transparent)]"
            >
              {terminalText}
              <span className="ml-0.5 inline-block h-3.5 w-1.5 bg-accent/80 align-middle motion-safe:animate-pulse" />
            </div>
          </div>

          {/* Réseaux */}
          <div className="flex flex-col gap-3">
            <a
              href="https://github.com/RyanElr"
              target="_blank"
              rel="noopener noreferrer"
              className="glass glass-hover group flex items-center gap-3 px-4 py-3"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-dim transition-colors group-hover:text-accent" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
              </svg>
              <span className="text-sm text-dim transition-colors group-hover:text-ink">GitHub</span>
              <span className="ml-auto text-faint transition-transform duration-300 group-hover:translate-x-1 group-hover:text-accent" aria-hidden="true">→</span>
            </a>
            <a
              href="https://www.linkedin.com/in/ryanelr/"
              target="_blank"
              rel="noopener noreferrer"
              className="glass glass-hover group flex items-center gap-3 px-4 py-3"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-dim transition-colors group-hover:text-accent" aria-hidden="true">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
              </svg>
              <span className="text-sm text-dim transition-colors group-hover:text-ink">LinkedIn</span>
              <span className="ml-auto text-faint transition-transform duration-300 group-hover:translate-x-1 group-hover:text-accent" aria-hidden="true">→</span>
            </a>
          </div>
        </GsapReveal>

        {/* DROITE — formulaire */}
        <GsapReveal y={50} delay={0.1}>
          <div
            ref={cardRef}
            className="glass-strong relative overflow-hidden px-5 py-6 sm:px-7 sm:py-7"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-70" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-accent/[0.08] via-violet/[0.03] to-transparent" />

            <div
              ref={fireworksRef}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            />

            <form onSubmit={handleSubmit(onSubmit)} className="relative space-y-4" noValidate>
              {/* Honeypot — invisible pour les humains, visible pour les robots */}
              <input
                {...register("_honey")}
                type="text"
                aria-hidden="true"
                tabIndex={-1}
                autoComplete="off"
                className="absolute -top-[9999px] -left-[9999px] opacity-0 h-0 w-0"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="user_name" className="mb-1 block text-xs font-medium text-dim">Nom</label>
                  <input
                    {...register("user_name")}
                    id="user_name"
                    aria-invalid={!!errors.user_name}
                    aria-describedby={errors.user_name ? "user_name-error" : undefined}
                    className="field"
                    placeholder="Ton nom"
                  />
                  {errors.user_name && (
                    <p id="user_name-error" role="alert" className="mt-1 text-[11px] text-danger">{errors.user_name.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="user_email" className="mb-1 block text-xs font-medium text-dim">Email</label>
                  <input
                    {...register("user_email")}
                    id="user_email"
                    aria-invalid={!!errors.user_email}
                    aria-describedby={errors.user_email ? "user_email-error" : undefined}
                    type="email"
                    className="field"
                    placeholder="tu@exemple.com"
                  />
                  {errors.user_email && (
                    <p id="user_email-error" role="alert" className="mt-1 text-[11px] text-danger">{errors.user_email.message}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="subject" className="mb-1 block text-xs font-medium text-dim">Sujet</label>
                <input
                  {...register("subject")}
                  id="subject"
                  aria-invalid={!!errors.subject}
                  aria-describedby={errors.subject ? "subject-error" : undefined}
                  className="field"
                  placeholder="Parlons de ton projet"
                />
                {errors.subject && (
                  <p id="subject-error" role="alert" className="mt-1 text-[11px] text-danger">{errors.subject.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="message" className="mb-1 block text-xs font-medium text-dim">Message</label>
                <textarea
                  {...register("message")}
                  id="message"
                  aria-invalid={!!errors.message}
                  aria-describedby={errors.message ? "message-error" : undefined}
                  rows={5}
                  className="field resize-none"
                  placeholder="Donne-moi quelques détails : objectifs, délais, budget…"
                />
                {errors.message && (
                  <p id="message-error" role="alert" className="mt-1 text-[11px] text-danger">{errors.message.message}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <Magnetic strength={0.25}>
                  <button
                    type="submit"
                    disabled={status === "sending"}
                    className="cta px-5"
                  >
                    {status === "sending" ? (
                      <>
                        <span className="led led-pulse" aria-hidden="true" />
                        Envoi...
                      </>
                    ) : (
                      <>
                        Envoyer
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m22 2-7 20-4-9-9-4Z" />
                          <path d="M22 2 11 13" />
                        </svg>
                      </>
                    )}
                  </button>
                </Magnetic>

                <p className="text-xs text-faint">
                  Ou directement :{" "}
                  <a href="mailto:ryan.elr@outlook.com" className="text-dim underline underline-offset-4 transition-colors hover:text-accent">
                    ryan.elr@outlook.com
                  </a>
                </p>
              </div>

              {status === "sent" && (
                <p role="status" className="flex items-center gap-2 pt-1 text-xs text-success">
                  <span className="led led-ok" aria-hidden="true" />
                  Message bien envoyé, merci !
                </p>
              )}
              {status === "error" && (
                <div role="alert" className="rounded-[10px] border border-danger/40 bg-danger/[0.06] px-4 py-3 text-xs leading-relaxed text-dim">
                  <p>{sendError || "L’envoi n’a pas abouti. Tu peux réessayer ou me joindre par email."}</p>
                  <a href="mailto:ryan.elr@outlook.com" className="mt-1 inline-block text-ink underline underline-offset-4 transition-colors hover:text-accent">
                    Me contacter par email
                  </a>
                </div>
              )}
            </form>
          </div>
        </GsapReveal>
      </div>

      {/* Mini pied de page */}
      <footer className="mt-auto border-t border-rim pb-4 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-faint">
          <span>© {new Date().getFullYear()} Ryan El R. — Tous droits réservés.</span>
          <div className="flex items-center gap-4">
            <a href="https://github.com/RyanElr" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-accent">GitHub</a>
            <a href="https://www.linkedin.com/in/ryanelr/" target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-accent">LinkedIn</a>
          </div>
        </div>
      </footer>
    </section>
  );
}
