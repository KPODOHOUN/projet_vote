// Appelle chaque jour la purge de rétention, signée comme le worker Cloudflare
// (HMAC sur « chemin\ncorps aux clés triées »).
import { createHmac } from "node:crypto";

const PATH = "/api/v1/maintenance/cron/purge";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

async function purge() {
  const payload = {
    auditLogsRetentionDays: 365,
    idempotencyRetentionDays: 30,
    revokedSessionsRetentionDays: 30,
    runAtIso: new Date().toISOString(),
    tenantSlug: process.env.TENANT_SLUG
  };
  const body = JSON.stringify(payload); // clés déjà triées
  const signature = createHmac("sha256", process.env.API_MAINTENANCE_CRON_SECRET).update(`${PATH}\n${body}`).digest("hex");
  const response = await fetch(`${process.env.API_BASE_URL}${PATH}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-maintenance-cron-signature": signature },
    body
  });
  console.log(new Date().toISOString(), "purge", response.status, await response.text());
  return response.ok;
}

// Réessaie après 1 h en cas d'échec (ex. API en cours de préparation au premier
// démarrage), sinon la purge suivante n'aurait lieu que le lendemain.
for (;;) {
  const ok = await purge().catch((error) => {
    console.error("purge échouée", error);
    return false;
  });
  await new Promise((resolve) => setTimeout(resolve, ok ? DAY_MS : HOUR_MS));
}
