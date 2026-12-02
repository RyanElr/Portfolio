"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import emailjs from "@emailjs/browser";
import gsap from "gsap";

import Magnetic from "@/components/fx/Magnetic";
import { burstCore, getNexusVersion, nexusSignal, onNexusChange, setContactOpen, showToast } from "@/lib/nexusSignal";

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

/**
 * Formulaire de contact (logique EmailJS + react-hook-form + zod reprise telle quelle
 * de l'ancienne section contact). Un envoi réussi fait pulser le noyau et affiche un toast.
 */
export default function ContactForm() {
  const sendingRef = useRef(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const fireworksRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [sendError, setSendError] = useState("");

  // À la réouverture de la modale, la confirmation d'un envoi précédent ne réapparaît pas
  // (un brouillon en cours, lui, est conservé).
  useSyncExternalStore(onNexusChange, getNexusVersion, () => 0);
  const contactOpen = nexusSignal.contactOpen;
  useEffect(() => {
    if (contactOpen) setStatus((s) => (s === "sent" ? "idle" : s));
  }, [contactOpen]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    mode: "onBlur", // validate on blur for a smooth UX
  });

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
      // Le noyau de la constellation pulse et un message confirme l'envoi.
      // La modale (top layer) masquerait l'onde et le toast : on la ferme après un court instant
      // (le statut « Message bien envoyé » reste lisible pendant ce délai), puis on les affiche.
      window.setTimeout(() => {
        setContactOpen(false);
        burstCore();
        showToast("Message bien envoyé, merci ! Je reviens vers toi rapidement.");
      }, 900);

      // Success card pulse
      if (cardRef.current) {
        gsap.fromTo(
          cardRef.current,
          { scale: 1, boxShadow: "0 0 0 0 rgba(52,245,197,0)" },
          {
            scale: 1.02,
            boxShadow: "0 0 80px -10px rgba(52,245,197,0.55)",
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
    <div ref={cardRef} className="relative">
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
  );
}
