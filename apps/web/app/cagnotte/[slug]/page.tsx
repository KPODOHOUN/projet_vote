import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerLocale } from "@/lib/locale-server";
import { openGraphLocale } from "@/lib/public-meta";
import { ogImageUrl } from "@/lib/og-image-url";
import { fetchPublicApi } from "@/lib/server-api";
import { SITE_NAME } from "@/lib/site";
import { publicCagnottePath, type PublicCagnotte } from "@/lib/cagnottes";
import { CagnotteClient } from "./cagnotte-client";

type PageProps = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  return fetchPublicApi<PublicCagnotte>(`/public/cagnottes/${encodeURIComponent(slug)}`);
}

/** Aperçu soigné quand le lien est partagé sur WhatsApp ou les réseaux sociaux. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getServerLocale();
  const data = await load(slug);
  if (!data) {
    return { title: `${locale === "en" ? "Money pot not found" : "Cagnotte introuvable"} · ${SITE_NAME}`, robots: { index: false, follow: false } };
  }
  const title = `${data.title} · ${locale === "en" ? "Money pot" : "Cagnotte"} SHADOMA`;
  const description = data.description.length > 160 ? `${data.description.slice(0, 157).trimEnd()}…` : data.description;
  const url = publicCagnottePath(data.slug);
  const image = ogImageUrl(data.coverImageUrl);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      type: "website",
      locale: openGraphLocale(locale),
      ...(image ? { images: [{ url: image, width: 1200, height: 630, alt: data.title }] } : {})
    },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, ...(image ? { images: [image] } : {}) }
  };
}

export default async function CagnottePage({ params }: PageProps) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  return <CagnotteClient initial={data} />;
}
