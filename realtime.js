let channels = [];

export function setupRealtime(supabase, onChange) {
  // Clean up any existing channels
  teardownRealtime();

  // Subscribe to profiles table
  const profileChannel = supabase
    .channel('app_23dc_profiles-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'app_23dc_profiles'
      },
      (payload) => {
        onChange(payload);
      }
    )
    .subscribe();

  // Subscribe to billing events table
  const billingChannel = supabase
    .channel('app_23dc_billing_events-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'app_23dc_billing_events'
      },
      (payload) => {
        onChange(payload);
      }
    )
    .subscribe();

  channels.push(profileChannel, billingChannel);
}

export function teardownRealtime() {
  channels.forEach(channel => {
    channel.unsubscribe();
  });
  channels = [];
}