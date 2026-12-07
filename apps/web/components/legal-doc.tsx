import type { ReactNode } from "react";
import { AppHeader } from "./app-header";

export type LegalSection = { id: string; title: string; body: ReactNode };

/**
 * Mise en page commune des pages légales (CGU, confidentialité, mentions,
 * cookies) : en-tête du site, sommaire, sections numérotées, même marge que
 * le reste du site.
 */
export function LegalDoc({
  eyebrow,
  title,
  updated,
  intro,
  sections,
  tocLabel
}: {
  eyebrow: string;
  title: string;
  updated: string;
  intro?: ReactNode;
  sections: LegalSection[];
  tocLabel: string;
}) {
  return (
    <>
      <AppHeader />
      <main id="main-content" className="mx-auto w-[min(760px,100%-2.5rem)] pb-20 pt-12 md:pt-16">
        <header className="text-center">
          <p className="text-sm font-semibold text-brand-700">{eyebrow}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 md:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">{updated}</p>
          {intro ? <div className="mt-4 text-base leading-relaxed text-slate-700">{intro}</div> : null}
        </header>
        <nav aria-label={tocLabel} className="mt-8">
          <ol className="flex flex-wrap justify-center gap-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="inline-flex min-h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
                >
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="mt-12">
          <div className="space-y-10">
            {sections.map((s, i) => (
              <section key={s.id} aria-labelledby={s.id} className="space-y-3">
                <h2 id={s.id} className="scroll-mt-24 text-xl font-extrabold tracking-tight text-slate-900">
                  {i + 1}. {s.title}
                </h2>
                <div className="space-y-3 text-base leading-relaxed text-slate-700 [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:space-y-1.5">
                  {s.body}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
