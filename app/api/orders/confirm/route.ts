import { NextResponse, type NextRequest } from "next/server";
import { recordOrderFromSession } from "@/lib/orders";

// Called by the success page so an order is recorded even when the Stripe
// webhook isn't running locally. Safe because the order is built entirely from
// data Stripe returns for the session (the client can't forge a paid session).
export async function POST(request: NextRequest) {
  let body: { session_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  if (!body.session_id) {
    return NextResponse.json({ error: "Missing session_id." }, { status: 400 });
  }

  const result = await recordOrderFromSession(body.session_id);
  return NextResponse.json(result, { status: result.ok ? 200 : 202 });
}
