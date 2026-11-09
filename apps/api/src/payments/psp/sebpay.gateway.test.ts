import "reflect-metadata";
import { test, beforeEach, afterEach } from "node:test";
import * as assert from "node:assert/strict";
import { SebpayGateway } from "./sebpay.gateway";
import type { PspCredentials } from "./psp.types";

// SebPay : apiKey = clé secrète (X-Secret-Key), shop = clé publique (X-Public-Key).
const creds: PspCredentials = { apiKey: "sk_test_secret_123456", shop: "pk_test_public_123456" };
const liveCreds: PspCredentials = { apiKey: "sk_live_secret_123456", shop: "pk_live_public_123456" };
const originalFetch = globalThis.fetch;

type Handler = (url: string, init: RequestInit) => { status: number; body: unknown };

function mockSequence(handlers: Handler[]) {
  let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const h = handlers[Math.min(i, handlers.length - 1)] as Handler;
    i += 1;
    const { status, body } = h(String(url), init);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
}

function headers(init: RequestInit): Record<string, string> {
  return (init.headers as Record<string, string>) ?? {};
}

beforeEach(() => {
  delete process.env.SEBPAY_BASE_URL;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("initPayin crée une session checkout et renvoie la redirectUrl + notre référence", async () => {
  const calls: { url: string; method: string; hdr: Record<string, string>; body: Record<string, unknown> }[] = [];
  mockSequence([
    (url, init) => {
      calls.push({ url, method: init.method!, hdr: headers(init), body: JSON.parse(String(init.body)) });
      return { status: 200, body: { success: true, data: { checkout_url: "https://pay.sebpay.bj/s/abc", external_reference: "tx1" } } };
    }
  ]);

  const gw = new SebpayGateway();
  let boundRef: string | null = null;
  const res = await gw.initPayin(
    { amountCfa: 500, phoneNumber: "+2290166000000", operator: "", customId: "tx1", onReference: async (r) => { boundRef = r; } },
    creds
  );

  // Endpoint + sandbox (clé sk_test_) + en-têtes à deux clés.
  assert.equal(calls[0]!.method, "POST");
  assert.equal(calls[0]!.url, "https://api.sandbox.sebpay.bj/api/v1/checkout/sessions");
  assert.equal(calls[0]!.hdr["X-Public-Key"], "pk_test_public_123456");
  assert.equal(calls[0]!.hdr["X-Secret-Key"], "sk_test_secret_123456");
  // external_reference = notre id de transaction (clé du verify-by-pull).
  assert.equal(calls[0]!.body.external_reference, "tx1");
  assert.equal(calls[0]!.body.currency, "XOF");
  assert.equal(calls[0]!.body.amount, 500);
  // Résultat : référence = notre id, PENDING, redirection vers checkout_url.
  assert.equal(res.reference, "tx1");
  assert.equal(res.status, "PENDING");
  assert.equal(res.redirectUrl, "https://pay.sebpay.bj/s/abc");
  // providerRef lié AVANT la redirection.
  assert.equal(boundRef, "tx1");
});

test("initPayin refuse sans customId (pas de référence pour le verify-by-pull)", async () => {
  mockSequence([() => ({ status: 200, body: { success: true, data: { checkout_url: "x" } } })]);
  const gw = new SebpayGateway();
  await assert.rejects(
    () => gw.initPayin({ amountCfa: 500, phoneNumber: "+229016", operator: "" }, creds),
    /customId/
  );
});

test("initPayin échoue si checkout_url absent", async () => {
  mockSequence([() => ({ status: 200, body: { success: true, data: { external_reference: "tx1" } } })]);
  const gw = new SebpayGateway();
  await assert.rejects(
    () => gw.initPayin({ amountCfa: 500, phoneNumber: "+229016", operator: "", customId: "tx1" }, creds),
    /checkout_url/
  );
});

test("fetchPayinStatus mappe approved→SUCCEEDED et lit montant/devise", async () => {
  mockSequence([
    (url) => {
      assert.equal(url, "https://api.sandbox.sebpay.bj/api/v1/checkout/sessions/tx1");
      return { status: 200, body: { success: true, data: { transaction_status: "approved", amount: 500, currency: "XOF", external_reference: "tx1" } } };
    }
  ]);
  const gw = new SebpayGateway();
  const res = await gw.fetchPayinStatus("tx1", creds);
  assert.equal(res.status, "SUCCEEDED");
  assert.equal(res.amountCfa, 500);
  assert.equal(res.providerAmount, 500);
  assert.equal(res.currency, "XOF");
});

test("fetchPayinStatus mappe rejected→FAILED et pending/inconnu→PENDING", async () => {
  mockSequence([() => ({ status: 200, body: { success: true, data: { transaction_status: "rejected", amount: 500 } } })]);
  let gw = new SebpayGateway();
  assert.equal((await gw.fetchPayinStatus("tx1", creds)).status, "FAILED");

  mockSequence([() => ({ status: 200, body: { success: true, data: { transaction_status: "pending", amount: 500 } } })]);
  gw = new SebpayGateway();
  assert.equal((await gw.fetchPayinStatus("tx1", creds)).status, "PENDING");

  mockSequence([() => ({ status: 200, body: { success: true, data: { transaction_status: "whatever", amount: 500 } } })]);
  gw = new SebpayGateway();
  assert.equal((await gw.fetchPayinStatus("tx1", creds)).status, "PENDING");
});

test("clé sk_live_ vise l'hôte de production", async () => {
  const seen: string[] = [];
  mockSequence([(url) => { seen.push(url); return { status: 200, body: { success: true, data: { transaction_status: "approved", amount: 1 } } }; }]);
  const gw = new SebpayGateway();
  await gw.fetchPayinStatus("tx1", liveCreds);
  assert.equal(seen[0], "https://newapi.sebpay.africa/api/v1/checkout/sessions/tx1");
});

test("SEBPAY_BASE_URL explicite prime sur le préfixe de clé", async () => {
  process.env.SEBPAY_BASE_URL = "http://localhost:8000/api/v1";
  const seen: string[] = [];
  mockSequence([(url) => { seen.push(url); return { status: 200, body: { success: true, data: { transaction_status: "approved", amount: 1 } } }; }]);
  const gw = new SebpayGateway();
  await gw.fetchPayinStatus("tx1", liveCreds);
  assert.equal(seen[0], "http://localhost:8000/api/v1/checkout/sessions/tx1");
});

test("enveloppe success=false → erreur", async () => {
  mockSequence([() => ({ status: 200, body: { success: false, message: "boom" } })]);
  const gw = new SebpayGateway();
  await assert.rejects(() => gw.fetchPayinStatus("tx1", creds), /success=false/);
});

test("4xx → ServiceUnavailable (terminal, pas de rejeu)", async () => {
  let n = 0;
  mockSequence([() => { n += 1; return { status: 404, body: { success: false } }; }]);
  const gw = new SebpayGateway();
  await assert.rejects(() => gw.fetchPayinStatus("tx1", creds), /statut 404/);
  assert.equal(n, 1); // un GET 4xx ne se rejoue pas
});
