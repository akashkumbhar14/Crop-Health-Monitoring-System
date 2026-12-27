# Daily farm reports

The worker is a one-pass command. An external scheduler must invoke it for automatic reports. It groups alert-enabled farms by account, refreshes NDVI through the existing monitoring service, and queues one report per account per India calendar day after 10 AM. Verified email is preferred, otherwise a registered phone receives SMS. Accounts without a deliverable contact are skipped.

## Preview

From backend, run `python -m app.jobs.daily_reports`. Preview reads the database and prints only an account count. It does not send or enqueue. Use a staging database and configured backend environment.

## Delivery

Set APP_ENV=development or production, DAILY_REPORTS_ENABLED=true, MongoDB and Copernicus credentials. For Gmail API set EMAIL_OTP_TRANSPORT=gmail_api and configure GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN. In GitHub Actions use a repository variable for the transport and secrets for the four Gmail values. For direct SMTP set EMAIL_OTP_TRANSPORT=smtp and configure MAIL_FROM and SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS for Nodemailer. SMS requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER with permission to send SMS. Twilio messaging and satellite calls may incur charges. Gmail SMTP connectivity depends on the hosting plan.

Install Node dependencies with `npm ci --prefix workers/mail` from the repository root. From backend run `python -m app.jobs.daily_reports --send` only when ready to deliver real messages. Configure a scheduler for 04:30 UTC (10 AM India time). Run the same command periodically afterward if retry delays should be honored. A single daily invocation leaves retries pending until the next invocation. Render Cron Jobs have a minimum charge. GitHub Actions schedules can be delayed and require private secrets and adequate quota.

The queue uses leases and bounded retries. A provider timeout after acceptance can cause a duplicate on retry. Review dead jobs and delivery logs before manually retrying. Disable DAILY_REPORTS_ENABLED to stop delivery. No scheduler is enabled automatically.

Twilio Verify OTP wording is controlled by the Verify service configuration. Application-managed SMS and Nodemailer templates support the six app languages. Review translations with native speakers before production use.
