import { permanentRedirect } from "next/navigation";

// Le contenu vit désormais dans la constellation : on ouvre le groupe Expériences.
export default function ExperiencesPage() {
  permanentRedirect("/?open=experience");
}
