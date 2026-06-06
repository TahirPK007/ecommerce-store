import "server-only";
import { stripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type RecordResult = { ok: boolean; reason?: string };

// Records a paid Stripe Checkout Session as an order. Idempotent: re-running
// with the same session id won't create duplicates (stripe_session_id is
// unique + we ignore conflicts). Called by both the webhook and the success
// page so orders are captured reliably with or without the Stripe CLI running.
export async function recordOrderFromSession(
  sessionId: string
): Promise<RecordResult> {
  if (!stripe) return { ok: false, reason: "stripe-not-configured" };

  const admin = createAdminClient();
  if (!admin) return { ok: false, reason: "service-role-not-configured" };

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["line_items"],
  });

  if (session.payment_status !== "paid") {
    return { ok: false, reason: "not-paid" };
  }

  const items = (session.line_items?.data ?? []).map((li) => ({
    name: li.description,
    quantity: li.quantity ?? 1,
    amount_total: (li.amount_total ?? 0) / 100,
  }));

  const { error } = await admin.from("orders").upsert(
    {
      stripe_session_id: session.id,
      user_id: session.client_reference_id || null,
      email: session.customer_details?.email ?? null,
      amount_total: (session.amount_total ?? 0) / 100,
      currency: session.currency ?? "usd",
      status: "paid",
      items,
    },
    { onConflict: "stripe_session_id", ignoreDuplicates: true }
  );

  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
