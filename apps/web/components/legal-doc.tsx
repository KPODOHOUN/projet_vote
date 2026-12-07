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
      <main id="main-content" className="mx-auto w-[min(1160px,100%-2rem)] pb-20 pt-10 md:pt-14">
        <header className="max-w-3xl">
          <p className="text-sm font-semibold text-brand-700">{eyebrow}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 md:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">{updated}</p>
          {intro ? <div className="mt-4 text-base leading-relaxed text-slate-700">{intro}</div> : null}
        </header>
        <div className="mt-10 grid gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav aria-label={tocLabel} className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold text-slate-600">{tocLabel}</p>
            <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 lg:block lg:space-y-1">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="inline-flex min-h-9 items-center text-sm font-medium text-slate-700 hover:text-brand-700 hover:underline">
                    {i + 1}. {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="max-w-3xl space-y-10">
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
