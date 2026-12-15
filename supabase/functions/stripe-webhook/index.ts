// Rare Air — Stripe webhook.
// Records an Unlimited unlock when a Stripe Payment Link checkout completes.
// Needs one secret set in Supabase: STRIPE_WEBHOOK_SECRET (whsec_...).
// The checkout's client_reference_id is "<supabase user id>__<product>".

const PRICES: Record<string, number> = { all: 500, fb: 200, bb: 200, bk: 200, soc: 200 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function verify(body: string, header: string | null, secret: string) {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // 5-minute tolerance
  const expected = await hmacHex(secret, `${t}.${body}`);
  return sigs.some((s) => safeEqual(s, expected));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return new Response("webhook secret not set", { status: 500 });

  const body = await req.text();
  if (!(await verify(body, req.headers.get("stripe-signature"), secret))) {
    return new Response("bad signature", { status: 400 });
  }

  const event = JSON.parse(body);
  if (event.type !== "checkout.session.completed" &&
      event.type !== "checkout.session.async_payment_succeeded") {
    return new Response(JSON.stringify({ ignored: event.type }));
  }

  const s = event.data.object;
  if (s.payment_status !== "paid") return new Response(JSON.stringify({ pending: true }));

  const [userId, product] = String(s.client_reference_id || "").split("__");
  if (!UUID.test(userId || "") || !(product in PRICES)) {
    console.error("unrecognised checkout", s.id, s.client_reference_id);
    return new Response(JSON.stringify({ skipped: "no user/product" }));
  }
  if (s.currency !== "usd" || Number(s.amount_total) < PRICES[product]) {
    console.error("amount mismatch", s.id, s.amount_total, s.currency, product);
    return new Response(JSON.stringify({ skipped: "amount" }));
  }

  const res = await fetch(
    `${Deno.env.get("SUPABASE_URL")}/rest/v1/entitlements?on_conflict=stripe_session`, {
      method: "POST",
      headers: {
        apikey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
      body: JSON.stringify({
        user_id: userId, product, stripe_session: s.id,
        amount_cents: s.amount_total, livemode: !!s.livemode,
      }),
    });
  if (!res.ok) {
    console.error("insert failed", res.status, await res.text());
    return new Response("db error", { status: 500 }); // Stripe will retry
  }
  return new Response(JSON.stringify({ ok: true }));
});
