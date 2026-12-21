# AgroAssist Crop Health Monitoring

AgroAssist is an Expo mobile app backed by FastAPI and MongoDB. It provides phone OTP sign-in, farmer profiles, sugarcane image analysis, and crop-advisor chat.

See the [implementation plan](PLAN.md) for the sequence of small, testable milestones.

## Backend

Use a local MongoDB server or an Atlas cluster. Run these commands from the repository root on Windows.

```powershell
Set-Location backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Keep credentials in the ignored `backend/.env`. Generate a random `SECRET_KEY` for a new installation and keep it stable. Do not overwrite an existing file. Restart the backend after changing settings.

If you already maintain a private backend `.env` in another checkout, you can put its absolute path on one line in the ignored `backend/.env.path`. Leave the local `backend/.env` empty or absent and skip the template copy. A nonempty local file takes priority. Neither file belongs in Git.

1. For free local OTP testing use `APP_ENV=development` and `OTP_PROVIDER=console`. Codes appear only in the private backend terminal. Keep this mode on a trusted development machine.
2. For SMS testing fill `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID` from Twilio Verify. Use a six-digit service and verify the trial recipient. Set `OTP_PROVIDER=twilio_verify` only when ready to use trial units or pay for delivery. A sender number is only used by the alternative `twilio_sms` mode.
3. Set `MONGODB_URL` to the complete Atlas Drivers URI with a database user and URL-encoded password. Allow your backend IP and grant read/write access to `MONGODB_DB_NAME`. Both OTP modes need MongoDB for challenge state and farmer profiles.
4. Cloudinary image storage and Groq chat are optional for sign-in. Leave `OPENAI_API_KEY` empty to avoid paid embeddings. The Copernicus fields are reserved for a future integration.

```powershell
.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

API docs are at `/docs` when debugging is enabled. For local web testing, use `EXPO_PUBLIC_API_URL=http://localhost:8000` and turn off demo mode. For a physical phone, bind the API to a reachable interface on a trusted network. Never put backend secrets in Expo variables.

From `backend/`, install test dependencies with `.venv/Scripts/python -m pip install -r requirements-test.txt`. Run `.venv/Scripts/python -m unittest discover -s tests -v` to check startup, mobile API routes, and authentication with external services mocked.

## Mobile

From the repository root, open `mobile`, run `npm ci`, and copy `.env.example` to `.env`. The example points to the host machine from the Android emulator. For a physical device, set the API URL to the computer's LAN address. Use HTTPS for deployed environments.

Run `npm run android` or, on macOS, `npm run ios` to build the native app. Camera and gallery access use a native image picker. The included model supports sugarcane. Community posts are sample content.

The market supports cash on delivery only. The authenticated orders API validates prices and stores receipts and delivery addresses in MongoDB. My Orders shows the latest 50 orders for the signed-in farmer. Seller dispatch, shipment tracking and payment collection are not connected.
