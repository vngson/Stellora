# Stellora implementation

1. Preserve the supplied HTML, logo, palette, typography and layouts.
2. Supabase migrations: closed registration, profiles, account controls, family invitations, opt-in sharing, devices, location history, RLS, retention and audit.
3. Next.js: real authentication, map/history, family, devices, privacy/settings, account administration and audit. No mock data in the application.
4. Android: Compose login/settings, explicit location consent, foreground location service, Room queue, batch synchronization, Keystore sessions, retries and stop/revoke behavior.
5. Run web lint/typecheck/tests/build, local database authorization tests, Android build/tests and browser checks where environment allows.
6. Document bootstrap, credentials, Supabase/Vercel deployment, APK build, hardware testing and remaining limitations.

External credentials are configured by the operator. No public deployment or remote database changes are implied by local implementation.
