# Free staging API on Render

This [Blueprint](../render.yaml) runs FastAPI in production mode on a single free Singapore instance. It disables OTP login to prevent SMS charges. Use this stage to test HTTPS and database startup. Keep local preview and console OTP off the public internet.

1. Prepare a dedicated Atlas test database and a user with readWrite only on `agroassist_staging`. Startup creates indexes including TTL indexes. Never use production credentials or real farmer data here.
2. Once the staging changes are on GitHub, connect the repository to Render and create a [Blueprint](https://render.com/docs/blueprint-spec) from main. Confirm the preview contains one **Free** web service. Enter the test connection URI in the private `MONGODB_URL` field. Render generates the signing key. Leave Twilio and other paid credentials unset.
3. In the service dashboard, copy the [outbound IP ranges](https://render.com/docs/outbound-ip-addresses) into the Atlas network access list. These ranges are shared with other services. Restrict database permissions and avoid allowing all IPs. If the first startup timed out before access was configured, redeploy the same commit.
4. Open the assigned HTTPS URL with `/health` appended. Expect HTTP 200, status healthy and env production. Check startup logs for successful database connection and index setup. Health alone does not recheck MongoDB. Confirm `/docs` returns 404. OTP requests should return 503 while disabled.
5. For a phone connectivity check set `EXPO_PUBLIC_API_URL` to the HTTPS origin without a path and restart Expo. Only the public URL belongs in mobile settings. Full sign-in and farm tests require a separately approved login setup.

[Free services](https://render.com/docs/free) sleep after 15 idle minutes. Wake the API through the health endpoint before a demo. Verify memory use during a real leaf scan separately. Use manual deploys for reviewed commits and suspend the service when testing ends.
