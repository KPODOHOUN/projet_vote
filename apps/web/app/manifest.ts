import type { MetadataRoute } from "next";

// Manifest PWA : marque SHADOMA. Icône SVG vectorielle (onglet) + PNG app
// (badge orange, bouton power) en 192/512, dont une version « maskable »
// pour l'écran d'accueil Android. theme_color = orange de la marque.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SHADOMA",
    short_name: "SHADOMA",
    description: "Concours à votes payants en FCFA, paiement par Mobile Money.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#FF5A1F",
    lang: "fr",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
}
