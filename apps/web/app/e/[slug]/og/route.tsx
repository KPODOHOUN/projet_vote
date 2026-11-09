import { ImageResponse } from "next/og";
import { buildEventTheme } from "../../../../lib/brand";
import { fetchPublicEvent } from "../../../../lib/public-event-fetch";

// Carte de partage typographique (7.11-g) : titre de l'événement sur l'accent
// lisible, texte blanc, SHADOMA en pied. Aucune illustration.
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await fetchPublicEvent(slug);
  const title = data?.event.title ?? "SHADOMA";
  const theme = buildEventTheme(data?.event.branding.brandColor ?? null);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: theme.accentStrong,
          color: "#ffffff"
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: "0.3em", textTransform: "uppercase" }}>Vote</div>
        <div style={{ display: "flex", fontSize: title.length > 40 ? 64 : 88, fontWeight: 300, lineHeight: 1, textTransform: "uppercase", letterSpacing: "0.04em" }}>
          {title}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* Symbole bouton power en blanc (satori n'accepte pas next/image : data-URI inline). */}
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse (satori) ne supporte pas next/image */}
          <img
            width={34}
            height={34}
            src={
              "data:image/svg+xml;utf8," +
              "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>" +
              "<path fill='%23ffffff' fill-rule='evenodd' d='M32 2a30 30 0 1 0 0.01 0zM32 9.5a22.5 22.5 0 1 1-0.01 0zM32 12.5a19.5 19.5 0 1 0 0.01 0zM28 21a4 4 0 0 1 8 0v22a4 4 0 0 1-8 0z'/></svg>"
            }
            alt=""
          />
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700, letterSpacing: "-0.01em" }}>SHADOMA</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=3600" }
    }
  );
}
