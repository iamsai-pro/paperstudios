# Login & Sign Up with Supabase

Login and sign up are wired to **Supabase Auth**. Use your Supabase project URL and keys so the app can create sessions and the backend can verify JWTs.

## Frontend (Login / Sign up)

1. In the **frontend** project, create or edit `.env` (or `.env.local`) and set:
   - `VITE_SUPABASE_URL` — your Supabase project URL (e.g. `https://xxxx.supabase.co`)
   - `VITE_SUPABASE_ANON_KEY` — the **anon/public** key from Supabase Dashboard → Project Settings → API

2. Restart the dev server after changing env (`npm run dev`).

If these are not set, the Login and Sign up forms will show: *"Auth not configured"* when you submit.

## Backend (JWT verification)

The backend identifies the user from the **Bearer** token sent by the frontend. It supports:

- **Supabase JWT**: If you set a JWT secret, the backend verifies the token and uses the user id from the JWT.
- **Legacy**: `Authorization: Bearer <uuid>` or `X-User-Id: <uuid>` still work for development.

1. In the **backend** `.env`, set the **Supabase JWT Secret** (same as in Dashboard → Project Settings → API → JWT Secret):
   - `SUPABASE_JWT_SECRET=<your-jwt-secret>`
   - Or re-use your existing secret: `JWT_SECRET=<same-value>` (backend will use it when `SUPABASE_JWT_SECRET` is not set).

2. Restart the backend so it picks up the new env.

Without a JWT secret, the backend cannot verify Supabase JWTs and will treat requests as anonymous (shared system user).

## Flow

1. **Sign up**: User submits name, email, password → `supabase.auth.signUp()` → session created (or email confirmation, if enabled in Supabase).
2. **Login**: User submits email, password → `supabase.auth.signInWithPassword()` → session stored (e.g. in localStorage).
3. **API requests**: Frontend calls `getAuthHeaders()` from `@/lib/supabase` and sends `Authorization: Bearer <access_token>` on requests (e.g. Projects page). Backend verifies the JWT and uses `payload.sub` as the user id for scoping data.

## Enabling Auth in Supabase

In Supabase Dashboard → Authentication → Providers, ensure **Email** is enabled. Optionally configure email confirmation (then sign up may require confirming before sign-in).
