import { permanentRedirect } from "next/navigation";

// Le contenu vit désormais dans la constellation : on ouvre le groupe Projets.
export default function ProjectsPage() {
  permanentRedirect("/?open=project");
}
