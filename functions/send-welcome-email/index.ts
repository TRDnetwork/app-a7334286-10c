import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { resend } from "https://esm.sh/resend@2.1.0";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const resendClient = resend(Deno.env.get("RESEND_API_KEY")!);

serve(async (req) => {
  const { user } = await req.json();

  if (!user || !user.id) {
    return new Response(JSON.stringify({ error: "Invalid payload" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const { data: profile, error: fetchError } = await supabase
      .from("app_23dc_profiles")
      .select("full_name, email, plan")
      .eq("id", user.id)
      .single();

    if (fetchError) throw fetchError;

    await resendClient.emails.send({
      from: "SubFlow <onboarding@resend.dev>",
      to: [profile.email],
      subject: "Welcome to SubFlow!",
      html: `
        <h1>Welcome, ${profile.full_name || "there"}!</h1>
        <p>Thank you for signing up to SubFlow. Your <strong>${profile.plan}</strong> plan is now active.</p>
        <p>Start exploring your dashboard and unlock the full power of our platform.</p>
        <p>— The SubFlow Team</p>
      `,
    });

    return new Response(JSON.stringify({ sent: true }), {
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