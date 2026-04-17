import { describe, it, expect, vi } from 'vitest';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

// Mock Supabase client
const mockSupabase = {
  from: vi.fn(),
};

vi.mock('https://esm.sh/@supabase/supabase-js@2.39.3', () => ({
  createClient: vi.fn(() => mockSupabase),
}));

// Mock Stripe
global.stripe = vi.fn(() => ({
  webhooks: {
    constructEvent: vi.fn(),
  },
}));

// Mock Resend
global.resend = vi.fn(() => ({
  emails: {
    send: vi.fn(),
  },
}));

describe('Stripe Webhook Function', () => {
  it('verifies webhook signature', async () => {
    const { serve } = await import('../../functions/stripe-webhook/index.ts');

    const req = new Request('http://localhost:8000', {
      method: 'POST',
      headers: {
        'stripe-signature': 'valid-sig',
      },
      body: JSON.stringify({}),
    });

    global.Deno = {
      env: {
        get: vi.fn((key) => {
          if (key === 'STRIPE_WEBHOOK_SECRET') return 'whsec_test';
          return null;
        }),
      },
    };

    await serve(req);

    expect(global.stripe().webhooks.constructEvent).toHaveBeenCalled();
  });

  it('handles checkout.session.completed event', async () => {
    mockSupabase.from.mockImplementation((table) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { plan: 'free' } }),
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
    }));

    const event = {
      type: 'checkout.session.completed',
      data: {
        object: {
          customer: 'cus_123',
          subscription: 'sub_123',
          client_reference_id: 'user_123',
          metadata: { plan: 'pro' },
          amount_total: 1900,
          currency: 'usd',
          id: 'cs_123',
        },
      },
    };

    const { handleWebhookEvent } = await import('../../functions/stripe-webhook/index.ts');
    await handleWebhookEvent(event);

    expect(mockSupabase.from).toHaveBeenCalledWith('app_23dc_profiles');
    expect(mockSupabase.from().update).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_status: 'active',
        plan: 'pro',
      })
    );
  });

  it('handles invoice.payment_failed event', async () => {
    mockSupabase.from.mockImplementation((table) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'user_123' } }),
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
    }));

    const event = {
      type: 'invoice.payment_failed',
      data: {
        object: {
          subscription: 'sub_123',
          amount_due: 1900,
          currency: 'usd',
          id: 'in_123',
        },
      },
    };

    const { handleWebhookEvent } = await import('../../functions/stripe-webhook/index.ts');
    await handleWebhookEvent(event);

    expect(mockSupabase.from().update).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_status: 'past_due',
      })
    );
  });

  it('handles customer.subscription.deleted event', async () => {
    mockSupabase.from.mockImplementation((table) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'user_123' } }),
      update: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
    }));

    const event = {
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_123',
        },
      },
    };

    const { handleWebhookEvent } = await import('../../functions/stripe-webhook/index.ts');
    await handleWebhookEvent(event);

    expect(mockSupabase.from().update).toHaveBeenCalledWith(
      expect.objectContaining({
        subscription_status: 'canceled',
        stripe_subscription_id: null,
      })
    );
  });
});

describe('Send Welcome Email Function', () => {
  it('sends welcome email to new user', async () => {
    const mockProfile = {
      full_name: 'Test User',
      email: 'test@example.com',
      plan: 'pro',
    };

    mockSupabase.from.mockImplementation((table) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockProfile }),
    }));

    const { serve } = await import('../../functions/send-welcome-email/index.ts');

    const req = new Request('http://localhost:8001', {
      method: 'POST',
      body: JSON.stringify({ user: { id: 'user_123' } }),
    });

    const response = await serve(req);
    const json = await response.json();

    expect(json).toEqual({ sent: true });
    expect(global.resend().emails.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ['test@example.com'],
        subject: 'Welcome to SubFlow!',
      })
    );
  });
});