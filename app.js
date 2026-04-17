import { setupRealtime, teardownRealtime } from './realtime.js';

// Initialize Supabase client
const supabase = window.__SUPABASE_URL__ && window.__SUPABASE_ANON_KEY__
  ? window.supabase = import('https://esm.sh/@supabase/supabase-js@2').then(m => m.createClient(window.__SUPABASE_URL__, window.__SUPABASE_ANON_KEY__))
  : null;

// DOM Elements
const loadingEl = document.getElementById('loading');
const appEl = document.getElementById('app');
const authGate = document.getElementById('authGate');
const dashboard = document.getElementById('dashboard');
const signOutBtn = document.getElementById('signOut');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const signInBtn = document.getElementById('signInBtn');
const signUpBtn = document.getElementById('signUpBtn');
const authError = document.getElementById('authError');
const planDisplay = document.getElementById('plan');
const statusDisplay = document.getElementById('status');
const customerIdDisplay = document.getElementById('customerId');
const subscriptionIdDisplay = document.getElementById('subscriptionId');
const billingTableBody = document.querySelector('#billingTable tbody');
const billingEmpty = document.getElementById('billingEmpty');
const selectPlanButtons = document.querySelectorAll('.select-plan');

// Show error if credentials are missing
if (!window.__SUPABASE_URL__ || !window.__SUPABASE_ANON_KEY__) {
  document.body.innerHTML = '<div class="error-banner">Supabase credentials not injected</div>';
  throw new Error('Missing Supabase credentials');
}

async function init() {
  let client;
  try {
    client = await supabase;
  } catch (err) {
    console.error('Failed to initialize Supabase client:', err);
    document.body.innerHTML = '<div class="error-banner">Failed to connect to database</div>';
    return;
  }

  let currentUser = null;

  try {
    const { data: { session } } = await client.auth.getSession();
    if (session) {
      const { data: { user } } = await client.auth.getUser();
      currentUser = user;
    }
  } catch (err) {
    // SecurityError likely due to sandbox restrictions — treat as no session
    console.warn('Auth session check failed (possible sandbox):', err);
  } finally {
    // Always ensure loading is hidden and app is shown
    loadingEl.style.display = 'none';
    appEl.style.display = 'block';
  }

  function render() {
    if (currentUser) {
      authGate.style.display = 'none';
      dashboard.style.display = 'block';
      fetchUserData();
      setupRealtime(client, handleRealtimeChange);
    } else {
      authGate.style.display = 'block';
      dashboard.style.display = 'none';
      teardownRealtime();
    }
  }

  async function fetchUserData() {
    try {
      const { data: profile, error } = await client
        .from('app_23dc_profiles')
        .select('*')
        .eq('id', currentUser.id)
        .single();

      if (error) throw error;

      planDisplay.textContent = profile.plan;
      statusDisplay.textContent = profile.subscription_status;
      customerIdDisplay.textContent = profile.stripe_customer_id || '—';
      subscriptionIdDisplay.textContent = profile.stripe_subscription_id || '—';

      await fetchBillingHistory();
    } catch (err) {
      console.error('Failed to fetch user data:', err);
      alert('Failed to load user data: ' + err.message);
    }
  }

  async function fetchBillingHistory() {
    try {
      const { data: events, error } = await client
        .from('app_23dc_billing_events')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      billingTableBody.innerHTML = '';
      if (events.length === 0) {
        billingEmpty.style.display = 'block';
        return;
      }
      billingEmpty.style.display = 'none';

      events.forEach(event => {
        const row = document.createElement('tr');
        row.innerHTML = `
          <td>${new Date(event.created_at).toLocaleDateString()}</td>
          <td>${event.type}</td>
          <td>${event.description || '—'}</td>
          <td>${event.amount_cents ? (event.amount_cents / 100).toFixed(2) : '—'}</td>
        `;
        billingTableBody.appendChild(row);
      });
    } catch (err) {
      console.error('Failed to fetch billing history:', err);
      alert('Failed to load billing history: ' + err.message);
    }
  }

  async function handlePlanSelect(plan) {
    if (!currentUser) return;

    try {
      // In a real app, this would redirect to Stripe Checkout
      // For demo, we simulate successful subscription
      const { error } = await client
        .from('app_23dc_profiles')
        .update({
          plan,
          subscription_status: 'active',
          updated_at: new Date().toISOString()
        })
        .eq('id', currentUser.id);

      if (error) throw error;

      alert(`Subscription updated to ${plan}! (In demo mode, no actual payment)`);
      await fetchUserData();
    } catch (err) {
      console.error('Failed to update plan:', err);
      alert('Failed to update subscription: ' + err.message);
    }
  }

  // Event Listeners
  signOutBtn.addEventListener('click', async () => {
    try {
      const client = await supabase;
      await client.auth.signOut();
      currentUser = null;
      render();
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  });

  signInBtn.addEventListener('click', async () => {
    try {
      const client = await supabase;
      const { error } = await client.auth.signInWithPassword({
        email: emailInput.value,
        password: passwordInput.value
      });

      if (error) throw error;

      const { data: { user } } = await client.auth.getUser();
      currentUser = user;
      render();
    } catch (err) {
      authError.textContent = 'Sign in failed: ' + err.message;
    }
  });

  signUpBtn.addEventListener('click', async () => {
    try {
      const client = await supabase;
      const { error } = await client.auth.signUp({
        email: emailInput.value,
        password: passwordInput.value
      });

      if (error) throw error;

      authError.textContent = 'Check your email to confirm your account!';
      // Do not auto-sign in on sign up — wait for email confirmation
    } catch (err) {
      authError.textContent = 'Sign up failed: ' + err.message;
    }
  });

  selectPlanButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const plan = btn.dataset.plan;
      handlePlanSelect(plan);
    });
  });

  // Listen for auth changes
  try {
    client.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN') {
        const { data: { user } } = await client.auth.getUser();
        currentUser = user;
        render();
      } else if (event === 'SIGNED_OUT') {
        currentUser = null;
        render();
      }
    });
  } catch (err) {
    console.warn('Failed to set up auth listener:', err);
  }

  render();
}

// Wrap init in try/catch to ensure app loads
try {
  init();
} catch (err) {
  console.error('App initialization failed:', err);
  loadingEl.style.display = 'none';
  appEl.style.display = 'block';
  appEl.innerHTML = '<div class="error-banner">Application failed to start</div>';
}

function handleRealtimeChange(payload) {
  console.log('Realtime update:', payload);
  // In a real app, you might selectively refresh based on payload.table
  // For now, just refetch all data
  init(); // Re-init will refetch
}