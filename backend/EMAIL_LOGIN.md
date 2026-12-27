# Phone and email sign-in

The app sends either phone or email to the existing send-otp and verify-otp endpoints. Phone uses the existing Twilio configuration. Email uses the local Node.js Nodemailer worker. Login with a new verified email creates a separate farmer with no phone. There is no implicit link to a phone account. Continue using Mobile to access existing phone-based farms.

## Sign-in and recovery

- New users choose Email or Mobile, request a code, verify it and complete their name and language. Returning users can use the same code flow. Phone numbers with the Indian country code are normalized before lookup.
- A verified email user may choose a 12 to 128 character password during setup. Passwords are salted and hashed with PBKDF2-SHA256. The password login endpoint limits requests by email and client IP.
- Existing email users can choose Sign in with password, then Forgot password to create or change a password. A reset code only works on the reset form. Wait 60 seconds after a recent code request. A successful reset invalidates all prior access and refresh tokens and triggers a best-effort Nodemailer security notice. Sign in again with the new password.
- Mobile accounts use SMS codes only. A restricted SMS account may need the destination verified with Twilio. Signing in with a different email will not recover an existing phone account.

## Gmail setup

Turn on Google 2-Step Verification and create a Google app password named AgroAssist at https://myaccount.google.com/apppasswords. Keep it only in your private backend environment. Do not paste it into chat or commit it.

Use EMAIL_OTP_TRANSPORT=smtp, SMTP_HOST=smtp.gmail.com and SMTP_PORT=587. Set both SMTP_USER and MAIL_FROM to the sender address. Set SMTP_PASS to the app password without spaces. Use Node 20.6 or newer for this check from the repository root.

    node --env-file=backend/.env workers/mail/check-smtp.js

The check authenticates without sending email. Restart the regular backend in development or production for real delivery. A successful SMTP check does not prove inbox delivery.

## Run with the configured MongoDB

From backend, run the following with the project virtual environment active. Use APP_ENV=development for real providers and check that the database and sender in backend/.env are correct.

    python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

From mobile, set EXPO_PUBLIC_API_URL to http://localhost:8000 and run the web app with npx expo start --web --port 8083. The installed Android build uses its own configured API URL.

## Authentication integration test

From backend, run the following against a database where the test can create and drop its own collections.

    python check_login_flow.py

The check uses MongoDB collections with a random check_auth_ prefix, a separate signing secret and simulated delivery. It waits for the resend cooldown. To exercise actual Nodemailer delivery, append --send-to followed by a test email address you control. This sends a login code, reset code and password change notice. The test consumes the codes automatically. It does not create a permanent user or change the password of any real account. SMS is simulated in both modes. Never use the integration test as a server.

## Preview

Run python preview.py in backend and start Expo from mobile with EXPO_PUBLIC_API_URL=http://localhost:8000. Both tabs use the preview-only code 123456. This is a loopback development server with a disposable database. Never deploy preview.py. A standard APP_ENV=local API instead generates random codes and logs them to the backend terminal. Neither mode sends external messages.

## Server delivery

Install backend requirements and run npm ci --prefix workers/mail from the project root. The Render blueprint uses repository root, a Python service, Node 20 or newer on PATH and cd backend before launching uvicorn. Check these settings on any existing service before deployment. Restart after updating private environment variables.

- Keep OTP_PROVIDER=twilio_verify and the existing Twilio account, token and Verify service settings for phone OTP. OTP_PROVIDER=disabled can disable SMS independently.
- Render Free blocks outbound SMTP on ports 25, 465 and 587. Run the backend on a host that permits your mailbox SMTP port. No external email API is used.
- For a host allowing SMTP, set EMAIL_OTP_TRANSPORT=smtp, MAIL_FROM, SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS. Use encrypted transport and an app password where required. Never use the mobile environment for secrets.
- For Gmail on Render Free, use EMAIL_OTP_TRANSPORT=gmail_api and set GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN in Render Environment. Use the sender account to grant only https://www.googleapis.com/auth/gmail.send with offline access. Nodemailer composes the email and Gmail delivers via HTTPS. Keep all secrets outside Git and mobile builds. External OAuth apps in Testing usually require a new token after seven days.
- The email transport defaults to disabled. Check sending quotas, sender approval and service availability before relying on it. Email codes expire in five minutes and allow five attempts. Resends require 60 seconds. Current limits allow ten requests per client IP per ten-minute window and 100 per UTC day across the deployment. Confirm trusted proxy settings before public use.

## Existing MongoDB rollout

1. Back up the database. Rehearse on an isolated restore with the same indexes. Audit duplicate contact values and ensure existing phone accounts remain accessible.
2. Deploy with email disabled first. Confirm farmers has unique_phone_string and unique_email_string, both unique partial indexes on string values. These allow multiple accounts with an absent contact field.
3. From backend, run python migrate_login_indexes.py for a read-only preflight. A legacy unique, non-sparse farmers.phone_1 index prevents multiple email-only registrations. During a reviewed maintenance window, stop old writers and run python migrate_login_indexes.py --apply. The migration verifies both replacement indexes before dropping only the redundant farmers.phone_1. Startup never drops indexes. Do not change otp_store.phone.
4. Enable the transport and restart. The API refuses to start with live email and a known incompatible phone index. Verify two email accounts and an existing phone account before rollout. To disable delivery set EMAIL_OTP_TRANSPORT=disabled. Keep compatible indexes and readers for existing email accounts.

Test login on Android after rebuilding the app. Protect any real credentials and OTPs from chat, logs and screenshots.
