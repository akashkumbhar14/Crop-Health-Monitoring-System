# AgroAssist — Crop Health Monitoring System

AgroAssist is a mobile-first prototype for farmers to map fields, review satellite vegetation readings, screen sugarcane leaf photos and get farming guidance.

**Start here for a project presentation** — [One-file technical study guide](TECHNICAL_SETUP.md). It explains which AI paths run, how satellite measurements work, where the data structures are used, and how to reproduce the prototype on another laptop.

## Demonstration

1. Sign in with email or phone OTP and complete your profile.
2. Add a farm in My Farms. Search for the location and mark at least three boundary points.
3. Select the farm and choose **Check vegetation**. Review the observation date, score and available coverage.
4. Open Crop Scan and submit a clear sugarcane leaf photo. Review the preliminary result and save the report.
5. Ask the AI Assistant a farming question. Select a language in the app header.
6. Explore Community questions and Market cash-on-delivery orders.

## Features and current limits

| Feature | What it does |
|---|---|
| Dashboard | Weather for the selected farm or device location, daily checks and news. |
| Farm mapping | Multiple boundaries and calculated area. Map detail depends on the tile source. |
| NDVI | On-demand Sentinel-2 vegetation statistics through Copernicus. Clouds and small fields can limit usable observations. |
| Crop scan | Sugarcane image classification with confidence screening. Results need field confirmation. |
| AI assistant | Groq text model for farming questions in the selected language, when configured. |
| Community | Moderated questions and replies. Private real-time farmer chat needs further work. |
| Market | Fixed catalog and cash-on-delivery order records. Admin inventory and fulfillment need further work. |
| Email and SMS | Gmail API through Nodemailer for email; Twilio for phone OTP. Availability depends on provider configuration. |
| Languages | English, Marathi, Hindi, Telugu, Kannada and Punjabi interface options. Dynamic content depends on available translations. |
| Daily reports | Worker and optional scheduler exist. Delivery is disabled until configured. |

## Architecture

```mermaid
flowchart LR
  A[Expo React Native app] --> B[FastAPI]
  A --> C[Map tiles and Open-Meteo]
  B --> D[(MongoDB)]
  B --> E[Copernicus Sentinel-2]
  B --> F[Local sugarcane model]
  B --> G[Groq]
  B --> H[Nodemailer and Gmail API]
  B --> I[Twilio Verify]
```

## Run locally

See [TECHNICAL_SETUP.md](TECHNICAL_SETUP.md) for installation, credentials and deployment. Use separate terminals from the repository root.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
npm ci --prefix ../workers/mail
# Set SECRET_KEY and MongoDB in .env before starting the next command.
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Configure backend/.env before starting. MongoDB must be reachable. Local mode uses console codes and disables live satellite checks, chatbot requests and image analysis. For live integration testing use development mode and valid credentials.

```powershell
cd mobile
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
$env:EXPO_PUBLIC_API_URL = "http://localhost:8000"
npx expo start --web --port 8083
```

For Android use an emulator or the [mobile setup guide](mobile/README.md). Set EXPO_PUBLIC_API_URL to a reachable backend origin.

## Tests and project status

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests
cd ../workers/mail
npm test
cd ../../mobile
node --test tests/*.test.mjs
```

Automated tests cover isolated behavior. Verify live provider access separately. See [PLAN.md](PLAN.md) for known issues and acceptance criteria, [TECHNICAL_SETUP.md](TECHNICAL_SETUP.md) for setup, and [DAILY_REPORTS.md](DAILY_REPORTS.md) for scheduling.
