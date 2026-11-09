import path from "node:path";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const isDev = process.env.NODE_ENV !== "production";

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const imageHosts = [
  "https://res.cloudinary.com",
  "https://lh3.googleusercontent.com",
  "https://platform-lookaside.fbsbx.com",
  "https://graph.facebook.com"
];

// Collecteur optionnel des rapports de violation (voir security-headers.md).
// Valeur figée au build, comme toute la config Next.
const cspReportUri = (() => {
  const raw = process.env.CSP_REPORT_URI?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).toString();
  } catch {
    return null;
  }
})();

// CSP appliquée en production, Report-Only en développement (HMR, outils).
// CSP_REPORT_ONLY=true repasse en observation sans changer le code (voir
// docs/deployment/security-headers.md). Next injecte des scripts inline sans
// nonce, d'où 'unsafe-inline' tant qu'aucun nonce n'est en place.
const cspReportOnly = isDev || process.env.CSP_REPORT_ONLY === "true";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Les photos importées peuvent être servies par l'API (stockage en base).
  ["img-src 'self' data: blob:", ...imageHosts, originOf(process.env.NEXT_PUBLIC_API_BASE_URL)].filter(Boolean).join(" "),
  "font-src 'self' data:",
  [
    "connect-src 'self'",
    originOf(process.env.NEXT_PUBLIC_API_BASE_URL),
    "https://api.cloudinary.com",
    "https://*.ingest.sentry.io",
    "https://*.ingest.de.sentry.io",
    isDev ? "ws:" : null
  ]
    .filter(Boolean)
    .join(" "),
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // Toute ressource chargée en http:// est basculée en https:// par le
  // navigateur. Jusqu'ici seul le CDN Hostinger l'injectait ; on le pose
  // nous-mêmes pour que la protection suive l'app sur tout hébergement.
  "upgrade-insecure-requests",
  cspReportUri ? `report-uri ${cspReportUri}; report-to csp` : null
]
  .filter(Boolean)
  .join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // HSTS : le navigateur ne reparlera plus jamais au domaine en clair pendant
  // deux ans, ce qui ferme la fenêtre de downgrade HTTP->HTTPS au premier
  // contact. Posé seulement en production : en développement, un max-age sur
  // localhost forcerait le HTTPS sur tous les projets locaux du port. `preload`
  // est volontairement omis (inscription difficilement réversible) ; voir
  // docs/deployment/security-headers.md pour l'activer.
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
  // Caméra : seulement pour le site lui-même (scanner des entrées), jamais pour un contenu tiers intégré.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  // L'éditeur d'apparence affiche la page publique dans une iframe du même site.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: cspReportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", value: contentSecurityPolicy },
  ...(cspReportUri ? [{ key: "Reporting-Endpoints", value: `csp="${cspReportUri}"` }] : [])
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Image Docker (deploy/hostinger) : serveur autonome sans node_modules complet.
  ...(process.env.NEXT_OUTPUT_STANDALONE === "true"
    ? { output: "standalone" as const, outputFileTracingRoot: path.join(__dirname, "../..") }
    : {}),
  experimental: {
    // Évite d'embarquer tout le paquet parapluie radix-ui sur chaque page.
    optimizePackageImports: ["radix-ui", "framer-motion"]
  },
  // Polices lues à l'exécution par le rendu des billets : à embarquer explicitement.
  outputFileTracingIncludes: {
    "/t/[ticketId]/image": ["./assets/fonts/*.ttf"]
  },
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    const apiOrigin =
      (process.env.API_BASE_URL && process.env.API_BASE_URL.trim() !== "")
        ? process.env.API_BASE_URL
        : "http://127.0.0.1:3001";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`
      }
    ];
  },
  images: {
    // Optimiseur d'images Next DÉSACTIVÉ sur l'hébergement mutualisé Hostinger :
    // son cache disque y plante (« LRUCache: calculateSize returned 0 ») en
    // unhandledRejection, ce qui tue le process web qui relaie l'API → 502. Les
    // images sont déjà pré-dimensionnées (logo, maquettes) ou servies par
    // Cloudinary, donc l'optimiseur n'apporte rien ici.
    unoptimized: true,
    // Les images optimisées restent en cache 30 jours au lieu d'être recalculées.
    minimumCacheTTL: 2_592_000,
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "platform-lookaside.fbsbx.com" },
      { protocol: "https", hostname: "graph.facebook.com" }
    ]
  },
  async redirects() {
    return [
      { source: "/admin.html", destination: "/admin", permanent: false },
      { source: "/dashboard/admin/:path*", destination: "/admin/:path*", permanent: true },
      { source: "/dashboard/payments", destination: "/dashboard/events", permanent: true },
      { source: "/admin/payments", destination: "/admin", permanent: true }
    ];
  }
};

// Sans DSN, Sentry n'est pas branché au build : aucun poids inutile côté navigateur.
export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(nextConfig, { silent: true })
  : nextConfig;
