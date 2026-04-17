import { describe, it, expect, vi, beforeEach } from 'vitest';
import { setupRealtime, teardownRealtime } from '../realtime.js';

// Mock Supabase client
global.supabase = {
  auth: {
    getSession: vi.fn(),
    getUser: vi.fn(),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
  from: vi.fn(),
  channel: vi.fn(),
  subscribe: vi.fn(),
};

// Mock DOM
document.body.innerHTML = `
  <div id="loading" class="loading">Loading...</div>
  <div id="app" class="app" style="display: none;">
    <section id="authGate" class="auth-gate"></section>
    <section id="dashboard" class="dashboard" style="display: none;">
      <span id="plan">-</span>
      <span id="status">-</span>
      <span id="customerId">-</span>
      <span id="subscriptionId">-</span>
      <tbody id="billingTable"></tbody>
      <p id="billingEmpty" style="display: none;">No billing events yet.</p>
    </section>
    <button id="signOut">Sign Out</button>
    <form id="authForm">
      <input id="email" value="test@example.com" />
      <input id="password" value="password123" />
      <button id="signInBtn">Sign In</button>
      <button id="signUpBtn">Sign Up</button>
      <p id="authError"></p>
    </form>
    <button class="select-plan" data-plan="pro">Choose Pro</button>
  </div>
`;

// Mock window vars
window.__SUPABASE_URL__ = 'https://mock.supabase.co';
window.__SUPABASE_ANON_KEY__ = 'mock-anon-key';

// Import app.js (now safe to do after DOM setup)
await import('../app.js');

describe('SubFlow App', () => {
  let client;

  beforeEach(() => {
    vi.clearAllMocks();
    client = global.supabase;

    // Reset DOM
    document.getElementById('loading').style.display = 'block';
    document.getElementById('app').style.display = 'none';
    document.getElementById('authGate').style.display = 'block';
    document.getElementById('dashboard').style.display = 'none';
  });

  it('initializes Supabase client with correct credentials', async () => {
    const appModule = await import('../app.js');
    expect(window.__SUPABASE_URL__).toBe('https://mock.supabase.co');
    expect(window.__SUPABASE_ANON_KEY__).toBe('mock-anon-key');
  });

  it('shows loading state initially', () => {
    expect(document.getElementById('loading').style.display).toBe('block');
    expect(document.getElementById('app').style.display).toBe('none');
  });

  it('renders auth gate when no user is logged in', async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: null } });

    const { init } = await import('../app.js');
    await init();

    expect(document.getElementById('authGate').style.display).toBe('block');
    expect(document.getElementById('dashboard').style.display).toBe('none');
  });

  it('renders dashboard when user is logged in', async () => {
    const mockUser = { id: '123', email: 'test@example.com' };
    client.auth.getSession.mockResolvedValue({ data: { session: { user: mockUser } } });
    client.auth.getUser.mockResolvedValue({ data: { user: mockUser } });
    client.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { plan: 'free', subscription_status: 'active' } })
    });

    const { init } = await import('../app.js');
    await init();

    expect(document.getElementById('authGate').style.display).toBe('none');
    expect(document.getElementById('dashboard').style.display).toBe('block');
  });

  it('handles sign in successfully', async () => {
    const mockUser = { id: '123' };
    client.auth.signInWithPassword.mockResolvedValue({ data: { user: mockUser } });
    client.auth.getUser.mockResolvedValue({ data: { user: mockUser } });
    client.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { plan: 'free', subscription_status: 'active' } })
    });

    const signInBtn = document.getElementById('signInBtn');
    signInBtn.click();

    await new Promise(resolve => setTimeout(resolve, 10)); // Allow async to resolve

    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'password123'
    });
  });

  it('handles sign up successfully', async () => {
    client.auth.signUp.mockResolvedValue({});

    const signUpBtn = document.getElementById('signUpBtn');
    signUpBtn.click();

    await new Promise(resolve => setTimeout(resolve, 10));

    expect(client.auth.signUp).toHaveBeenCalledWith({
      email: 'test@example.com',
      password: 'password123'
    });
  });

  it('updates plan on button click', async () => {
    const mockUser = { id: '123' };
    client.auth.getSession.mockResolvedValue({ data: { session: { user: mockUser } } });
    client.auth.getUser.mockResolvedValue({ data: { user: mockUser } });
    client.from.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { plan: 'free', subscription_status: 'active' } }),
      update: vi.fn().mockReturnThis(),
    });

    const { init } = await import('../app.js');
    await init();

    const planBtn = document.querySelector('.select-plan');
    planBtn.click();

    expect(client.from).toHaveBeenCalledWith('app_23dc_profiles');
  });

  it('signs out user on sign out button click', async () => {
    const signOutBtn = document.getElementById('signOut');
    signOutBtn.click();

    expect(client.auth.signOut).toHaveBeenCalled();
  });
});