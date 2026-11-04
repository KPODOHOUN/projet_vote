type SentryModule = typeof import("@sentry/nextjs");

// Chargé à part et seulement si un DSN est configuré : le SDK (~100 kB gzip) ne
// ralentit pas le premier affichage. Une erreur survenue avant la fin de ce
// chargement n'est pas remontée.
let sentry: SentryModule | null = null;

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  void import("@sentry/nextjs").then((Sentry) => {
    sentry = Sentry;
    Sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NODE_ENV,
      tracesSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
      replaysSessionSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE ?? 0),
      replaysOnErrorSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE ?? 1)
    });
  });
}

export function onRouterTransitionStart(href: string, navigationType: "push" | "replace" | "traverse") {
  sentry?.captureRouterTransitionStart(href, navigationType);
}
