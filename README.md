# AgroAssist Crop Health Monitoring

AgroAssist is an Expo mobile app backed by FastAPI and MongoDB. It provides phone OTP sign-in, farmer profiles, sugarcane image analysis, and crop-advisor chat.

## Backend

Start MongoDB, then run these commands from the repository root on Windows.

```powershell
Set-Location backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set a strong random `SECRET_KEY` in `backend/.env` before starting the API. Configure Groq for the advisory workflow. OpenAI embeddings and an ingested Chroma collection enable document retrieval. Configure Cloudinary if you want remote image storage and Twilio for SMS outside local development.

```powershell
.venv/Scripts/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Development OTP codes appear in the backend logs. API docs are at `/docs` when debugging is enabled.

From `backend/`, run `.venv/Scripts/python -m unittest discover -s tests -v` to check startup and mobile API routes with external services mocked.

## Mobile

From the repository root, open `mobile`, run `npm ci`, and copy `.env.example` to `.env`. The example points to the host machine from the Android emulator. For a physical device, set the API URL to the computer's LAN address. Use HTTPS for deployed environments.

Run `npm run android` or, on macOS, `npm run ios` to build the native app. Camera and gallery access use a native image picker. The included model supports sugarcane. Community and marketplace screens are prototypes.
