import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { PaymentProvider } from "@prisma/client";
import { env } from "../../config/env";
import type {
  PspCredentials,
  PspGateway,
  PspNormalizedStatus,
  PspPayinInitInput,
  PspPayinInitResult,
  PspStatusResult
} from "./psp.types";

const SANDBOX_BASE_URL = "https://api.sandbox.sebpay.bj/api/v1";
const LIVE_BASE_URL = "https://newapi.sebpay.africa/api/v1";

/**
 * Statut SebPay → tri-état normalisé. Le checkout hébergé n'expose que
 * `transaction_status` : `approved` (payé) / `rejected` (échoué). Tant que le
 * payeur n'a pas terminé, la session reste à un état intermédiaire (pending,
 * processing, requires_action…) : on le ramène à PENDING plutôt que d'échouer,
 * et le verify-by-pull repasse. Inconnu ⇒ PENDING (jamais un faux SUCCEEDED).
 */
function normalize(raw: unknown): PspNormalizedStatus {
  switch (String(raw).toLowerCase()) {
    case "approved":
    case "succeeded":
    case "success":
      return "SUCCEEDED";
    case "rejected":
    case "declined":
    case "failed":
    case "canceled":
    case "cancelled":
    case "expired":
      return "FAILED";
    default:
      return "PENDING";
  }
}

function toInt(raw: unknown, fallback: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.trunc(raw);
  if (typeof raw === "string") {
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

/**
 * Passerelle SebPay (checkout hébergé). À la différence de FeexPay/FedaPay
 * (push USSD serveur), SebPay héberge la page de paiement : `initPayin` crée une
 * session et renvoie `redirectUrl` (checkout_url) vers laquelle le front
 * redirige le payeur. Le statut fait autorité via verify-by-pull sur
 * `GET /checkout/sessions/{reference}`, où `reference` = notre identifiant de
 * transaction (envoyé comme `external_reference`), que SebPay accepte en
 * recherche — inutile de capturer son propre id de session.
 *
 * Identifiants : SebPay authentifie par DEUX en-têtes. On réutilise le port
 * `PspCredentials` { apiKey, shop } → apiKey = clé secrète (X-Secret-Key),
 * shop = clé publique (X-Public-Key).
 */
@Injectable()
export class SebpayGateway implements PspGateway {
  readonly provider = PaymentProvider.SEBPAY;
  private readonly logger = new Logger(SebpayGateway.name);

  /** Base explicite si fournie, sinon déduite du préfixe de la clé secrète. */
  private baseUrl(secretKey: string): string {
    const explicit = env.SEBPAY_BASE_URL ?? process.env.SEBPAY_BASE_URL;
    if (explicit) return explicit.replace(/\/+$/, "");
    return secretKey.startsWith("sk_live_") ? LIVE_BASE_URL : SANDBOX_BASE_URL;
  }

  private get timeoutMs(): number {
    const raw = process.env.SEBPAY_HTTP_TIMEOUT_MS;
    const parsed = raw ? Number.parseInt(raw, 10) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : env.SEBPAY_HTTP_TIMEOUT_MS;
  }

  private defaultReturnUrl(): string {
    return `${env.APP_PUBLIC_URL.replace(/\/+$/, "")}/`;
  }
  private defaultCallbackUrl(): string {
    return `${env.APP_PUBLIC_URL.replace(/\/+$/, "")}/api/v1/payments/webhooks/sebpay`;
  }

  /**
   * Crée une session de paiement hébergée et renvoie l'URL de redirection.
   * `external_reference` = notre id de transaction (customId) : indispensable
   * pour que le verify-by-pull retrouve la session par notre propre référence.
   */
  async initPayin(input: PspPayinInitInput, creds: PspCredentials): Promise<PspPayinInitResult> {
    const externalReference = input.customId;
    if (!externalReference) {
      // Sans notre référence, le verify-by-pull ne pourrait jamais résoudre la
      // transaction : on refuse plutôt que de créer une session orpheline.
      throw new ServiceUnavailableException("Sebpay: référence de transaction (customId) manquante.");
    }

    const customerName = [input.firstName, input.lastName].filter(Boolean).join(" ").trim();
    const body: Record<string, unknown> = {
      amount: input.amountCfa,
      currency: "XOF",
      redirect_url: input.returnUrl ?? this.defaultReturnUrl(),
      callback_url: input.callbackUrl ?? this.defaultCallbackUrl(),
      external_reference: externalReference,
      metadata: { transactionId: externalReference }
    };
    if (customerName) body.customer_name = customerName;
    if (input.phoneNumber) body.customer_phone = input.phoneNumber;

    const data = await this.requestJson<Record<string, unknown>>(
      "POST",
      `${this.baseUrl(creds.apiKey)}/checkout/sessions`,
      creds,
      body
    );

    const checkoutUrl = data.checkout_url;
    if (!checkoutUrl || typeof checkoutUrl !== "string") {
      throw new ServiceUnavailableException("Sebpay: checkout_url absent de la réponse.");
    }

    // La session est créée et rattachée à notre référence : on la lie comme
    // providerRef AVANT la redirection, pour que la réconciliation tranche même
    // si le payeur abandonne la page SebPay.
    await input.onReference?.(externalReference);

    return {
      reference: externalReference,
      status: "PENDING",
      amountCfa: input.amountCfa,
      redirectUrl: checkoutUrl
    };
  }

  async fetchPayinStatus(reference: string, creds: PspCredentials): Promise<PspStatusResult> {
    const data = await this.requestJson<Record<string, unknown>>(
      "GET",
      `${this.baseUrl(creds.apiKey)}/checkout/sessions/${encodeURIComponent(reference)}`,
      creds
    );
    // Statut de la transaction : `transaction_status` (retrieve) ou `status`
    // (certains retours/webhooks). Montant : `amount`, sinon `amount_cfa`.
    const rawStatus = data.transaction_status ?? data.status;
    const rawAmount = (data.amount ?? data.amount_cfa) as string | number | undefined;
    const status = normalize(rawStatus);
    return {
      status,
      amountCfa: toInt(rawAmount, 0),
      providerAmount: rawAmount ?? undefined,
      currency: typeof data.currency === "string" && data.currency ? data.currency : "XOF",
      reason: typeof rawStatus === "string" ? rawStatus : undefined
    };
  }

  /** Solde non exposé par l'API publique SebPay : map vide (jamais d'URL inventée). */
  async getBalance(_creds: PspCredentials): Promise<Record<string, number>> {
    return {};
  }

  /**
   * HTTP partagé : en-têtes X-Public-Key/X-Secret-Key, timeout borné, un seul
   * rejeu de GET (jamais de POST — recréer une session après un délai dépassé
   * pourrait doubler un encaissement), 4xx terminal, clés masquées dans les
   * logs. L'enveloppe SebPay { success, data, message, errors } est dépliée ici.
   */
  private async requestJson<T>(
    method: "GET" | "POST",
    url: string,
    creds: PspCredentials,
    body?: unknown
  ): Promise<T> {
    const headers: Record<string, string> = {
      "X-Public-Key": creds.shop,
      "X-Secret-Key": creds.apiKey,
      Accept: "application/json"
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";

    class TerminalError extends Error {
      constructor(public readonly inner: ServiceUnavailableException) {
        super(inner.message);
      }
    }

    const unwrap = (text: string): T => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new TerminalError(new ServiceUnavailableException("Sebpay: réponse non-JSON."));
      }
      if (parsed && typeof parsed === "object") {
        const env_ = parsed as Record<string, unknown>;
        if (env_.success === false) {
          throw new TerminalError(new ServiceUnavailableException("Sebpay: réponse en échec (success=false)."));
        }
        if (env_.data && typeof env_.data === "object") return env_.data as T;
      }
      // Pas d'enveloppe : on rend le corps tel quel (tolérance de format).
      return parsed as T;
    };

    let lastErr: unknown;
    const maxAttempts = method === "GET" ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const init: RequestInit = { method, headers, signal: controller.signal };
        if (body !== undefined) init.body = JSON.stringify(body);
        const response = await fetch(url, init);
        if (response.status >= 200 && response.status < 300) {
          const text = await response.text();
          if (!text) throw new TerminalError(new ServiceUnavailableException("Sebpay: réponse vide."));
          return unwrap(text);
        }
        if (response.status >= 400 && response.status < 500) {
          this.logger.warn({
            msg: "sebpay.client_error",
            method,
            status: response.status,
            keyPrefix: creds.apiKey.length > 8 ? `${creds.apiKey.slice(0, 7)}…` : "***"
          });
          throw new TerminalError(new ServiceUnavailableException(`Sebpay: statut ${response.status} (${method}).`));
        }
        lastErr = new ServiceUnavailableException(`Sebpay: statut ${response.status}.`);
      } catch (err) {
        if (err instanceof TerminalError) throw err.inner;
        lastErr = err;
      } finally {
        clearTimeout(timer);
      }
      if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, 50 + Math.floor(Math.random() * 200)));
    }
    throw lastErr instanceof Error ? lastErr : new ServiceUnavailableException("Sebpay: échec après retry.");
  }
}
