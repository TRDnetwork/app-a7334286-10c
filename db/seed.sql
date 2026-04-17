INSERT INTO auth.users (
  id, email, encrypted_password, email_confirmed_at, raw_user_meta_data
) VALUES (
  'a1b2c3d4-1234-5678-9012-abcdef123456',
  'user@example.com',
  crypt('password123', gen_salt('bf')),
  NOW(),
  '{"full_name": "Test User"}'
);

INSERT INTO app_23dc_profiles (
  id, email, full_name, plan, subscription_status, stripe_customer_id, stripe_subscription_id
) VALUES (
  'a1b2c3d4-1234-5678-9012-abcdef123456',
  'user@example.com',
  'Test User',
  'pro',
  'active',
  'cus_test123',
  'sub_test456'
);