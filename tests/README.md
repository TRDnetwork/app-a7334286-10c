# SubFlow Tests

## How to Run
1. Install dependencies:
```bash
npm install vitest jsdom @testing-library/dom
```

2. Run tests:
```bash
npm test
```

## Test Coverage

### `app.test.js`
- Tests frontend authentication flow (sign in, sign up, sign out)
- Verifies dashboard rendering based on auth state
- Mocks Supabase client to test data fetching and updates
- Covers plan selection and subscription update flow
- Ensures UI elements respond correctly to user actions

### `api.test.js`
- Tests Stripe webhook event handling (checkout completed, payment failed, subscription canceled)
- Mocks Supabase database operations for subscription status updates
- Validates RLS policy enforcement through proper query construction
- Tests welcome email function logic and Resend integration
- Ensures error handling and proper response codes

All tests validate that the application meets the acceptance criteria for secure authentication, subscription management, and automated communications.