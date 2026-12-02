import { permanentRedirect } from "next/navigation";

// Le formulaire de contact s'ouvre en modale sur la constellation.
export default function ContactPage() {
  permanentRedirect("/?open=contact");
}
