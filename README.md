# AgroAssist · Crop Health Monitoring System

AgroAssist helps farmers track changes across a whole field and examine individual sugarcane leaves. A farmer can draw a field on a map, compare satellite readings, scan a leaf photo and ask a crop question in English, Marathi or Hindi.

**Example** — A farmer notices that the field’s vegetation index fell from 0.78 to 0.58. AgroAssist flags the drop for inspection. The farmer can then take a close-up leaf photo or ask an expert. A satellite reading alone cannot identify a disease.

[Run locally](#run-locally) · [Map a field](#map-a-field) · [Understand alerts](#understand-alerts) · [Configure services](#configure-services) · [Run tests](#run-tests)

## What you can do

| Screen | What happens |
| --- | --- |
| Sign in | Verify a phone number with a one-time code and save a farmer profile. |
| Dashboard | Check local weather, daily tasks and the latest scan. |
| Profile → My Farms | Register multiple fields, mark boundaries and request Sentinel-2 checks. |
| Crop scan | Screen a sugarcane leaf, revisit saved results and share a dated report. |
| Advisor | Ask farming questions in the selected language. |
| Community | Submit a question for expert review. Only approved replies become public. |
| Market | Place cash-on-delivery orders and review your receipts. |

This is a development project. Satellite checks run on demand. Background monitoring, automatic SMS alerts, live inventory and shipment tracking are outside the current implementation. Model accuracy still needs evaluation on labeled field photographs.

## How it works

```mermaid
flowchart TD
  A[Expo app on web, Android or iOS] --> B[FastAPI]
  A --> C[OpenStreetMap tiles and Open-Meteo place search]
  B --> D[(MongoDB)]
  B --> E[Twilio Verify for sign-in]
  B --> F[Copernicus Sentinel-2 field statistics]
  B --> G[CPU sugarcane classifier]
  B --> H[Groq text advisor]
```

| Directory | Contents |
| --- | --- |
| [mobile/src/screens](mobile/src/screens) | User interface, field map, advisor and checkout |
| [mobile/src/services](mobile/src/services) | API requests and session renewal |
| [backend/app/api/v1/routes](backend/app/api/v1/routes) | Authentication, farms, scans, chat, community and orders |
| [backend/app/services](backend/app/services) | Field measurements, satellite filtering and advisor requests |
| [backend/app/ai/ml](backend/app/ai/ml) | Sugarcane model weights, preprocessing and CPU inference |
| [backend/tests](backend/tests) and [mobile/tests](mobile/tests) | Automated checks |

## Run locally

Use Python 3.12, Node.js 22 with npm, Git, and either a running MongoDB server or an Atlas database. The commands below use PowerShell. The repository includes the trained model, so the first download is about 80 MB.

### 1. Prepare the backend

```powershell
git clone https://github.com/akashkumbhar14/Crop-Health-Monitoring-System.git
Set-Location Crop-Health-Monitoring-System/backend
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.venv/Scripts/python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Paste the generated value into `SECRET_KEY` in `backend/.env`. Keep it private and stable. Leave `APP_ENV=local` for the first run. The defaults use `mongodb://localhost:27017` and the database `agroassist`. For Atlas, replace `MONGODB_URL` with the complete driver URI, allow the backend IP and grant the database user read/write access.

```powershell
.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Check [API health](http://127.0.0.1:8000/health). [Interactive API docs](http://127.0.0.1:8000/docs) are available in local mode with debugging enabled.

### 2. Start the web app

Open a second PowerShell window in the cloned repository root.

```powershell
Set-Location mobile
npm ci
$env:EXPO_PUBLIC_API_URL="http://localhost:8000"
npx expo start --web --port 8083
```

Open [localhost:8083](http://localhost:8083). Request a sign-in code and read it in the backend terminal. Complete your profile, then open **Profile → My Farms**. You can test field editing and preview an alert without paid credentials.

For native Android, follow the [clean build and device checks](mobile/README.md). Android defaults to `http://10.0.2.2:8000` for the emulator. Web and iOS default to `http://localhost:8000`. An explicit `EXPO_PUBLIC_API_URL` overrides both. The web command above sets that variable in the current terminal, so use a fresh terminal for Android. For iOS, use `npm run ios` on macOS with Xcode. Use HTTPS for deployment. Never put private keys in Expo variables.

## Map a field

1. Open **My Farms** on the dashboard. Register a field with its name, crop and area in acres or select **Use this farm** on an existing field. The selection persists across logins. A first field on an empty profile is selected automatically.

   Older profile data is retained separately. Selecting a field does not copy soil or irrigation details from an unrelated plot. Use **Profile → Edit** to enter them for the selected field. Daily checks and new scans follow the selected field. Older unassigned scans remain under **All scans**. Weather uses a point inside the mapped field. Until a boundary exists, device weather is optional.
2. Select **Map field**. Search for a village or town, optionally adding a district or state after a comma. You can also enter decimal latitude and longitude or use GPS.
3. Select a search result and zoom in. Drag or tap to position the red target, then press **Add corner**. Repeat around the perimeter in order. Alternatively paste one latitude, longitude pair per line.
4. Select **Find corners** to review the outline. Enable **Show NDVI decline alerts** if desired, then **Save boundary**.
5. Use **Check vegetation** with Copernicus configured. The app displays the latest six usable dates.

Tap to zoom until level 15, then tap directly to drop numbered pins. Drag pins to adjust. Vegetation displays higher NDVI in green, lower in tan and masked pixels in gray. NDVI history plots up to 12 saved dates. Undo restores the previous outline. Live acreage, guntha and hectares are approximate. At zoom 13 or closer, **Satellite** sends the map center to Copernicus and requests a Sentinel-2 true-color mosaic from the last 60 days. This uses provider quota. The image stays anchored to that area. To load another area, switch to Street map, move and request a new image. Clouds and limited resolution can obscure boundaries. This preview is independent of the dated NDVI observations.

A field can be far from your phone. The size limits apply to the polygon itself. Use 3–64 distinct corners, avoid crossing edges, and keep the area between 100 square metres and 400 hectares. Area estimates are approximate. The API stores coordinates in longitude, latitude order. Changing the outline resets its satellite history. Toggling alerts preserves it.

## Understand alerts

**Preview alert** shows an example on your device. It does not send an SMS or change the farm’s data.

> Sample only
>
> East field · NDVI 0.78 → 0.58
>
> Vegetation declined. Inspect the field.

**Real warnings** appear in My Farms when alerts are enabled and NDVI falls by at least 0.15 between the two most recent usable dates in the last 30 complete UTC days. Press **Check vegetation** to request readings. The backend reuses results for 12 hours. There is no scheduled daily scan or guaranteed delivery time.

NDVI measures greenness using near-infrared and red light. The calculation is `(B08 − B04) / (B08 + B04)`. AgroAssist requests Sentinel-2 L2A statistics for the polygon, keeping vegetation and bare soil pixels. A day needs at least five usable pixels and 60% usable coverage. Clouds and tiny plots can leave too little data. Check recent harvests, irrigation, weather and crop stage before interpreting a drop.

## Configure services

See [backend/.env.example](backend/.env.example) for all settings. Restart the API after changes. An optional ignored `backend/.env.path` can point to an existing private .env file when the local one is empty.

| Setting | When you need it |
| --- | --- |
| `APP_ENV=local` | Terminal OTP. Hosted chat, leaf analysis and fresh satellite requests are disabled. MongoDB still uses the configured database. Map and weather requests can still use the internet. |
| `APP_ENV=development` or `production` | Enables live integrations. Both modes require a working OTP provider. Provider quotas and charges may apply. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` | Twilio Verify for login codes. A trial may require verified recipients. |
| `OTP_PROVIDER=twilio_sms`, `TWILIO_PHONE_NUMBER` | Alternative direct OTP delivery. Use an SMS-capable Twilio sender, never the recipient’s personal number. |
| `COPERNICUS_CLIENT_ID`, `COPERNICUS_CLIENT_SECRET` | Copernicus Data Space OAuth credentials for satellite statistics. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Text advisor and optional explanations of leaf screening results. |
| `EXPERT_FARMER_IDS` | Comma-separated MongoDB farmer IDs for trusted reviewers. Without a reviewer, questions stay pending. Reviewers cannot publish their own submissions. |

### Data and model limitations

- Place names go to Open-Meteo and map tiles come from OpenStreetMap. Satellite checks send field polygons to Copernicus. The database keeps up to 60 readings per boundary.
- Upload a clear sugarcane leaf photo in JPEG, PNG or WebP format, up to 8 MB. The bundled DenseNet201 classifier supports Healthy, RedRot and RedRust. It cannot reliably identify unrelated plants. Low-confidence results prompt another photo.
- The API processes the image in memory. MongoDB stores successful reports. Select **Load more** to see older scans, orders, farms and community discussions. The app loads 20 at a time. Community search filters loaded discussions only. Groq receives text context and preliminary labels, not the image. Avoid personal information in questions.
- Cloudinary and OpenAI are unused by the current routes. Optional experimental training dependencies are in [requirements-training.txt](backend/requirements-training.txt).
- The dashboard checklist is stored on the device. Order receipts and delivery addresses are stored in MongoDB. Payment is collected offline.

## Run tests

From the repository root after setup, run the following commands.

```powershell
Set-Location backend
.venv/Scripts/python -m pip install -r requirements-test.txt
.venv/Scripts/python -m unittest discover -s tests -v
Set-Location ../mobile
node --test tests/*.test.mjs
npx expo export --platform all
```

Automated checks cover authentication, field ownership and persistence, map coordinates, satellite filtering, alert thresholds, session renewal, community moderation and order validation. A successful export does not verify physical-device gestures, live OTP delivery or the classifier’s accuracy.

Follow the [working prototype checklist](PROTOTYPE_PLAN.md) for current findings, remaining work and verification steps. [PLAN.md](PLAN.md) records the original milestones.


### Leaf model training

The bundled weights still use the original normalization. The new training path uses ImageNet normalization and writes DenseNet201_v2.h5 separately. Run python -m app.ai.ml.sugarcane_trainer from backend with training dependencies and labeled dataset folders. Validate on held-out field photos before selecting the new file with ML_MODEL_PATH. An uncertain score is not evidence of poor lighting.
