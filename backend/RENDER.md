# Free staging API on Render

See [Email and phone login](EMAIL_LOGIN.md) for the Node.js worker, sender settings and existing MongoDB index rollout before enabling email.

This [Blueprint](../render.yaml) runs FastAPI in production mode on a single free Singapore instance. Set OTP_PROVIDER in the Render dashboard. Use `disabled` during initial setup to prevent SMS charges. Keep local preview and console OTP off the public internet.

1. Prepare a dedicated Atlas test database and a user with readWrite only on `agroassist_staging`. Startup creates indexes including TTL indexes. Never use production credentials or real farmer data here.
2. Connect the repository to Render and create a [Blueprint](https://render.com/docs/blueprint-spec) from main. Confirm the preview contains one **Free** web service. Enter the test connection URI in the private `MONGODB_URL` field and set `OTP_PROVIDER` to `disabled`. Render generates the signing key.
3. In the service dashboard, copy the [outbound IP ranges](https://render.com/docs/outbound-ip-addresses) into the Atlas network access list. These ranges are shared with other services. Restrict database permissions and avoid allowing all IPs. If the first startup timed out before access was configured, redeploy the same commit.
4. Open the assigned HTTPS URL with `/health` appended. Expect HTTP 200, status healthy and env production. Check startup logs for successful database connection and index setup. Health alone does not recheck MongoDB. Confirm `/docs` returns 404. OTP requests should return 503 while disabled.
5. Set `EXPO_PUBLIC_API_URL=https://agroassist-api-staging.onrender.com` in the ignored mobile/.env.local for this deployment. Check for shell overrides and leave EXPO_PUBLIC_DEMO unset. Restart Metro for development. Rebuild the standalone APK after changing this URL. Redeploying backend code at the same address does not require a new APK.

## Existing service settings

Open the web service's Environment page. Add only the backend variables needed for the features being tested. Existing Blueprints ignore `sync: false` entries on updates, so verify both dashboard values manually. Keep credentials out of mobile, Git, logs and screenshots.

| Feature | Render variables |
| --- | --- |
| SMS login | Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID together before selecting OTP_PROVIDER=twilio_verify. No sender number is needed for Verify. |
| Satellite | COPERNICUS_CLIENT_ID and COPERNICUS_CLIENT_SECRET |
| Chat | GROQ_API_KEY. GROQ_MODEL is optional. |
| Weather | None. Mobile sends coordinates rounded to three decimal places directly to Open-Meteo. |

Before enabling billable SMS, check Twilio Fraud Guard, destination permissions and trial recipient eligibility. The per-phone cooldown does not cap requests across many numbers. For a private pilot, restrict recipients before public testing. Test one authorized login after redeploying. Health checks do not validate provider credentials.

The current chat route uses Groq. Cloudinary and OpenAI credentials are unnecessary for the current mobile API paths. For Gmail over HTTPS, configure EMAIL_OTP_TRANSPORT=gmail_api and the four Gmail variables in the [technical guide](../TECHNICAL_SETUP.md).

[Free services](https://render.com/docs/free) sleep after 15 idle minutes. Wake the API through the health endpoint before a demo. Verify memory use during a real leaf scan separately. Use manual deploys for reviewed commits and suspend the service when testing ends.
