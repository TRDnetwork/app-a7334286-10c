import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { stripe } from "https://esm.sh/stripe@14.1.0?no-check";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const stripeClient = stripe(Deno.env.get("STRIPE_SECRET_KEY")!);

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const sig = req.headers.get("stripe-signature");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

  let event;
  try {
    const body = await req.text();
    event = stripeClient.webhooks.constructEvent(body, sig!, webhookSecret!);
  } catch (err: any) {
    return new Response(JSON.stringify({ error: `Webhook signature verification failed: ${err.message}` }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { data, type } = event;

  try {
    switch (type) {
      case "checkout.session.completed": {
        const session = data.object;
        const customerId = session.customer as string;
        const subscriptionId = session.subscription as string;
        const userId = session.client_reference_id;

        if (!userId) {
          throw new Error("No user ID found in checkout session");
        }

        const { data: profile, error: fetchError } = await supabase
          .from("app_23dc_profiles")
          .select("plan")
          .eq("id", userId)
          .single();

        if (fetchError) throw fetchError;

        await supabase.from("app_23dc_profiles").update({
          subscription_status: "active",
          stripe_customer_id: customerId,
          stripe_subscription_id: subscriptionId,
          plan: session.metadata?.plan || profile.plan,
          updated_at: new Date().toISOString(),
        }).eq("id", userId);

        await supabase.from("app_23dc_billing_events").insert({
          user_id: userId,
          type: "payment_success",
          description: "Checkout session completed",
          amount_cents: session.amount_total,
          currency: session.currency,
          metadata: { session_id: session.id },
        });
        break;
      }

      case "invoice.payment_failed": {
        const invoice = data.object;
        const subscriptionId = invoice.subscription as string;

        const { data: profile, error: fetchError } = await supabase
          .from("app_23dc_profiles")
          .select("id")
          .eq("stripe_subscription_id", subscriptionId)
          .single();

        if (fetchError) break;

        await supabase.from("app_23dc_profiles").update({
          subscription_status: "past_due",
          updated_at: new Date().toISOString(),
        }).eq("id", profile.id);

        await supabase.from("app_23dc_billing_events").insert({
          user_id: profile.id,
          type: "payment_failed",
          description: "Invoice payment failed",
          amount_cents: invoice.amount_due,
          currency: invoice.currency,
          metadata: { invoice_id: invoice.id },
        });
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = data.object;
        const subscriptionId = subscription.id;

        const { data: profile, error: fetchError } = await supabase
          .from("app_23dc_profiles")
          .select("id")
          .eq("stripe_subscription_id", subscriptionId)
          .single();

        if (fetchError) break;

        await supabase.from("app_23dc_profiles").update({
          subscription_status: "canceled",
          stripe_subscription_id: null,
          updated_at: new Date().toISOString(),
        }).eq("id", profile.id);

        await supabase.from("app_23dc_billing_events").insert({
          user_id: profile.id,
          type: "subscription_canceled",
          description: "Subscription was canceled",
          metadata: { subscription_id: subscriptionId },
        });
        break;
      }

      default:
        console.log(`Unhandled event type: ${type}`);
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});