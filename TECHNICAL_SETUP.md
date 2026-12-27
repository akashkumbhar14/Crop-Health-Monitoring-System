# AgroAssist technical study guide

Use this file to install AgroAssist, explain it in a viva and trace a feature from the phone to its data source. Examples use synthetic data. File links are relative to the repository root.

[AI and LangGraph](#1-which-ai-does-agroassist-use) · [NDVI and mapping](#2-how-a-field-becomes-a-reading) · [System design](#3-system-design-and-database) · [Algorithms](#4-data-structures-and-algorithms) · [Demonstration](#5-demonstration-and-viva) · [Installation](#new-laptop) · [Configuration](#environment-settings) · [Deployment](#deployment-and-verification)

## 1. Which AI does AgroAssist use?

| Task | Implementation | Runtime status |
|---|---|---|
| Answer a farmer's question | Groq hosts the language model. The default model ID is `openai/gpt-oss-20b`. The backend uses HTTPX to call Groq's chat completions endpoint. | Used by the API when configured. Deployment settings can override the model. |
| Recognize a sugarcane leaf | DenseNet201 classifier with locally stored HDF5 weights, CPU inference and a confidence check | Used by the scan API outside local mode. Independent accuracy evaluation is pending. |
| Explain a recognized class | Groq receives the preliminary label and the question. The API has a fallback explanation. | Optional after a confident prediction |
| Translate news | Groq translates public titles and summaries. A URL identifies each article. | Optional. Original content remains available on failure. |
| Translate menus, forms and notifications | JSON dictionaries and localized message templates | Works without a model call |
| Estimate vegetation change | Sentinel-2 band arithmetic, pixel filtering and a change threshold | Deterministic computation. No LLM decides field condition. |
| Route a request between specialized agents | LangGraph, LangChain and a typed shared state | Experimental code, separate from the normal FastAPI routes |
| Retrieve passages from agriculture PDFs | OpenAI embeddings, Chroma and similarity retrieval | Optional research pipeline requiring documents and separate dependencies |

### Trace one chatbot request

Suppose a farmer selects Marathi and asks why sugarcane leaves are yellow. Start at [chat.py](backend/app/api/v1/routes/chat.py) and follow the imports.

1. The phone calls `POST /api/v1/chat/message`. FastAPI authenticates the farmer. Pydantic limits the question to 1,500 characters. Local mode returns 503 for hosted AI.
2. [ConversationMemory](backend/app/memory/conversation_memory.py) looks up the farmer's MongoDB record. The default window is five question and answer pairs. Each answer in the summary is shortened to 300 characters. This is a text history assembled by code. The expiry index defaults to 24 hours. Two sessions for one farmer share this history because the lookup uses user ID.
3. [advise()](backend/app/services/advisor.py) combines the crop, previous turns and current question. A system prompt requests practical farming advice in the selected language, asks for missing details and discourages chemical dose recommendations. Prompt instructions alone cannot guarantee factual accuracy.
4. The server sends two messages to Groq using the server-side key. Default temperature is 0.2, completion limit 1,200 tokens and HTTPX timeout setting 25 seconds. Temperature controls sampling variability. It does not measure correctness. A missing answer becomes a service-unavailable response.
5. A successful turn updates memory. The app displays the answer and receives a session ID. The farmer can clear memory. The chat context includes the supplied crop and recent conversation. It does not automatically read live NDVI, weather or the PDF library.

**What I learned.** An LLM generates text from its input. Conversation history provides short-term context without retraining. Groq is the inference provider. The model name begins with `openai/` but this route authenticates with `GROQ_API_KEY`. An OpenAI API key is unnecessary for this path.

### Where LangGraph and LangChain fit

[The graph](backend/app/ai/graph/crop_pipeline.py) builds a directed workflow. A node executes a function. A conditional edge decides which function runs next. [AgentState](backend/app/services/agent_state.py) is a TypedDict that carries user input, crop, language, image references and intermediate results. The messages field uses the LangGraph `add_messages` reducer to merge message updates. [llm.py](backend/app/ai/llm.py) creates a reusable LangChain ChatGroq client on demand.

```mermaid
flowchart LR
  G[Guardrail] --> I[Query intent]
  I --> O[Orchestrator]
  O --> P[Planner]
  P --> S[Sugarcane agent]
  S --> R[Response builder]
  G --> R
  I --> R
  O --> R
  P --> R
  R --> E[End]
```

| Node | What to study |
|---|---|
| [Guardrail](backend/app/ai/agents/guardrial_agent.py) | Input checks and early response when a request cannot proceed |
| [Query intent](backend/app/ai/agents/query_intent.py) | Extracting the farmer's goal and deciding whether clarification is needed |
| [Orchestrator](backend/app/ai/agents/orchestrator.py) | Routing work to the appropriate processing path |
| [Planner](backend/app/ai/agents/planner.py) | Preparing analysis steps and optional retrieval context |
| [Sugarcane agent](backend/app/ai/agents/sugarcane_agent.py) | Combining crop-specific evidence and guidance |
| [Response builder](backend/app/ai/agents/response.py) | Converting shared state into the final answer |

**How to prove the distinction in a viva.** Open [main.py](backend/app/main.py), follow the registered chat router, then locate the call to `advise`. The live route does not invoke the compiled graph. Installing LangGraph alone will not change the route. A future integration needs a tested adapter, language coverage, timeouts and a comparison of answer quality, latency and cost.

### Retrieval-augmented generation (RAG)

[ingest.py](backend/app/ai/rag/ingest.py) loads PDF pages, splits text into overlapping chunks and adds metadata. Defaults are 500 characters per chunk and 50 characters of overlap. Overlap keeps context around a split. An embedding model maps each chunk to a numeric vector. The configured model is `text-embedding-3-small`. Chroma persists vectors and text in a named collection. [rag_pipeline.py](backend/app/ai/rag/rag_pipeline.py) requests the four most similar passages by default. Retrieved passages can ground a prompt, but similarity alone cannot validate an answer.

For optional research, create a separate Python environment in `backend` and install `requirements-training.txt`. Supply permitted PDFs in `backend/app/ai/rag/documents`. Configure `OPENAI_API_KEY` only if you intend to send document chunks to the embedding provider, which may charge for use. Review the files before running `python -m app.ai.rag.ingest` from backend. The standard installation skips this step. No experiment or ingestion was run as part of this guide.

### Computer vision from photo to prediction

Read [predictions.py](backend/app/api/v1/routes/predictions.py), [sugarcane_predictor.py](backend/app/ai/ml/sugarcane_predictor.py) and [cpu_model.py](backend/app/ai/ml/cpu_model.py) in that order.

1. The authenticated analysis route checks the active farm and sugarcane crop. The file must be JPEG, PNG or WebP, at most 8 MiB, at least 96 pixels on each side and at most 20 million pixels.
2. Pillow corrects camera orientation, converts to RGB and resizes to 224 × 224 by default. A convolution sharpens luminance in YUV space. [Normalization](backend/app/ai/ml/preprocessing.py) must match the selected weights.
3. The predictor loads a reusable CPU model. NumPy performs convolutions, dense feature concatenation, pooling and fully connected layers. Softmax converts outputs into three scores. Despite the filename `DenseNetSVM_Model.h5`, the current CPU prediction code uses a dense classification head and softmax. An independent SVM inference step is absent.
4. Argmax chooses Healthy, RedRot or RedRust. Below the default 0.60 cutoff the API returns an uncertain response before saving a diagnosis. For example, a highest score of 0.54 triggers uncertainty. A score of 0.82 is a model output, never a percentage of crop damage.
5. The successful result and explanation are stored with the farmer, farm, timestamp and language. The text advisor receives the class label. The image classifier does the visual analysis.

[Training code](backend/app/ai/ml/sugarcane_trainer.py) uses TensorFlow/Keras transfer learning. It starts with ImageNet weights, freezes the DenseNet201 feature extractor and trains a classification head. The training script expects a separate dataset under `backend/app/ai/ml/dataset` and writes a different v2 file. Training and inference are separate processes. Before switching weights, verify label order, normalization and CPU layer compatibility. Evaluate with independent farms and lighting conditions. Record per-class precision, recall, confusion matrix and fraction rejected as uncertain. Include non-leaf photos. The three-class model can otherwise choose a known class for an unrelated image.

## 2. How a field becomes a reading

1. The farmer enters acres and places ordered corners. Store coordinates as `[longitude, latitude]`. A reversed pair can point to another region. [FieldMap](mobile/src/screens/farms/FieldMap.jsx) draws the map and vector boundary. [Tile logic](mobile/src/screens/farms/mapTiles.js) enlarges available street tiles at high zoom. Enlargement cannot add physical detail.
2. [Area validation](mobile/src/screens/farms/area.js) checks 3–64 distinct corners, crossings and size limits. [Corners](mobile/src/screens/farms/corners.js) uses the shoelace formula with a local scale. The server independently checks projected geometry using Shapely. Mapped acres drive the saved area. The default warning threshold is 15% of mapped area. Entering 1.5 acres for 1 mapped acre triggers a warning. Entering 20 for 19 mapped acres differs by about 5.3%.
3. The selected field ID belongs to the authenticated farmer. [FarmerService](backend/app/services/farmer_service.py) uses an interior representative point for weather. The dashboard requests Open-Meteo forecasts. With no active farm it requests device permission. An unmapped selected farm prompts boundary editing.
4. `POST /api/v1/farms/{field_id}/monitor` invokes [refresh_field](backend/app/services/monitoring.py). The backend uses the whole saved polygon for statistics. [Copernicus integration](backend/app/integrations/copernicus.py) uses the Process API for a visual preview and the Statistical API for numeric readings.
5. The integration computes `NDVI = (B08 − B04) / (B08 + B04)` using near-infrared and red bands. For values 0.60 and 0.20 the result is 0.50. Valid data, scene classes 4 or 5 and a positive denominator are required. A reading needs at least 60% usable coverage and at least five usable samples. The masked mean is corrected by the usable fraction. This percentage measures usable area, not disease severity.
6. The app compares the latest two usable dates within the last 30 complete UTC days. A drop from 0.70 to 0.55 reaches the 0.15 alert threshold. The daily worker also labels a rise of 0.15 or more as improving. With one observation it reports an uncertain trend. With none it reports missing data. An empty result is never proof of a healthy crop.

**Troubleshooting an unexpected result.** Check active field ID and boundary first, then observation dates, coverage, cache age and provider response. A new request may reuse a check for 12 hours. A new check may still find the same satellite image. Small fields can contain too few usable samples. Compare the same polygon and dates before changing thresholds.

## 3. System design and database

The backend is a modular FastAPI application. Routes handle HTTP, schemas validate data, services implement decisions, repositories contain database operations and integrations talk to providers. Nodemailer runs as a Node subprocess. A separate scheduled process polls MongoDB for work. These are deployment boundaries a student can point to in code.

```mermaid
flowchart TD
  UI[Expo app] --> API[FastAPI routes and authentication]
  UI --> W[Open-Meteo and street tiles]
  API --> S[Services and repositories]
  S --> DB[(MongoDB)]
  S --> C[Copernicus]
  S --> M[CPU classifier]
  S --> L[Groq]
  API --> N[Nodemailer]
  N --> G[Gmail API or SMTP]
  API --> T[Twilio]
  A[Scheduled workflow] --> J[Daily report worker]
  J --> DB
  J --> C
  J --> N
  J --> T
```

| Design decision | Code example and why it matters |
|---|---|
| Dependency injection and ownership | [Auth dependency](backend/app/core/auth.py) resolves the signed-in farmer. [Farm repository](backend/app/repositories/farms.py) scopes operations by owner and field ID. Test that a second account cannot change the first account's boundary. |
| Concurrent work | [Dashboard](mobile/src/screens/dashboard/useDashboard.js) loads weather and news independently and cancels obsolete requests. CPU image inference uses a thread pool and process-local lock. The lock limits simultaneous classification within one process. |
| Cache and concurrency control | A 12-hour field cache avoids repeated provider work. A three-minute refresh claim, unique token and farm version protect writes when a farmer edits a boundary mid-request. A crash can delay the next refresh until the lease expires. |
| Authentication | [Auth routes](backend/app/api/v1/routes/auth_routes.py) issue signed access and refresh tokens. The login password path uses PBKDF2-SHA256 via Passlib. [Email codes](backend/app/core/email_otp.py) use keyed digests, expiry, attempt and resend limits. The API checks expiry even before MongoDB cleans up old documents. |
| Safe order retries | [Orders](backend/app/api/v1/routes/orders.py) validates product IDs and quantities against server prices. A unique farmer and request ID pair prevents retrying a checkout from creating another record with the same key. Inventory reservation and seller dispatch remain open work. |
| Roles and visibility | [Community](backend/app/api/v1/routes/community.py) uses expert IDs, review status and owner checks. The current feature is moderated Q&A. Real-time direct messages and a general admin panel remain planned. |
| Message delivery | [Python sender](backend/app/integrations/email_sender.py) passes private input to Node via stdin. [Nodemailer](workers/mail/login.js) composes localized text and HTML. [Gmail transport](workers/mail/gmail.js) exchanges a refresh token and sends base64url MIME over HTTPS. Twilio Verify handles provider-managed phone OTP. Direct SMS uses application templates. |
| Failure isolation | [News service](backend/app/services/news.py) caches feeds and ranks stories locally. [Translation](backend/app/services/news_translation.py) caches translated public text. [Mobile merge](mobile/src/screens/dashboard/news.js) matches articles by link, preserving the photo when language changes. Provider failure falls back to original text. |

### MongoDB schema and query design

| Collection | Data and access pattern |
|---|---|
| farmers | Account, language and active farm reference. Unique partial indexes apply to string email and phone values, allowing accounts with only one contact. |
| farms | Owner reference, boundary, area, alerts and bounded history. An owner can have several farms. The owner and normalized name combination is unique. |
| disease_detections | Separate growing history, queried by farmer and optionally farm in descending detection time. |
| conversation_memory | One bounded record per user, with a unique user index and expiry cleanup. |
| email_codes, email_limits, otp_store | Short-lived verification data and limits. TTL indexes delete expired records asynchronously. |
| questions, orders | Review status or farmer plus date supports listing. Orders store prices at checkout so historical totals remain meaningful. |
| daily_report_jobs | One document per India reporting day and owner. A state and due-time index helps locate runnable jobs. |

[Database initialization](backend/app/db/mongodb.py) creates indexes. A compound index groups fields for a query pattern. It adds write and storage cost. Check actual query plans before claiming a speedup. A legacy geospatial index on the profile location does not automatically index the separate farms collection.

### Scheduling and retries

[Workflow](.github/workflows/daily-farm-reports.yml) → [worker](backend/app/jobs/daily_reports.py) → [queue](backend/app/jobs/queue.py) → [localized digest](workers/mail/field-advice.js).

The first scheduled trigger targets 04:30 UTC, or 10 AM India time. Further triggers poll for due retries. The worker groups alert-enabled fields by owner and rechecks active accounts. It prefers verified email, otherwise a registered phone. It refreshes fields sequentially for each owner and sends a combined report. A farmer with three eligible fields has one daily job. There are no separate per-farm and per-email queues in this version.

Pending → running → done. A failure can return the job to pending after 1, 5, 15 or 60 minutes. After the final attempt it becomes dead. These are earliest retry times. The worker has to run again. An atomic claim and five-minute lease limit simultaneous work. Delivery is not guaranteed exactly once because a provider can accept a message before a worker crashes. A failure on one field can delay the whole owner's report. Provider acceptance does not prove inbox delivery.

## 4. Data structures and algorithms

The estimates below describe the code's in-memory work. They exclude database, network and inference latency.

| Structure or algorithm | Where it is used | Cost and trade-off |
|---|---|---|
| Ordered list of coordinate pairs | Farm polygon in [corners.js](mobile/src/screens/farms/corners.js). Preserve drawing order and wrap the last edge to the first. | Shoelace area and nearest-pin search each take O(n) time. Sorting by longitude would damage the boundary. |
| Set and segment intersection | [area.js](mobile/src/screens/farms/area.js) rejects repeated points, then checks nonadjacent edges for crossings using cross products. | Expected O(n) duplicate check and O(n²) intersection check. At 64 edges there are at most 1,952 nonadjacent pairs. |
| Dictionary keyed by date | [merge_readings](backend/app/services/monitoring.py) replaces an old observation when the same date is received again. | O(n) expected insertion followed by O(d log d) sorting for d unique days. Retain the latest 60. |
| Set of owners | [Daily reports](backend/app/jobs/daily_reports.py) deduplicates farm owners. | Expected O(f) scan and O(u) extra memory for f eligible farms and u owners. Per-owner lookups remain a scaling cost. |
| Map keyed by article URL | [News merge](mobile/src/screens/dashboard/news.js) looks up translated text. | Expected O(a + b) for a stories and b translation rows. Nested searches would take O(a × b). |
| Bounded ordered dictionary | [News translations](backend/app/services/news_translation.py) cache language, title and summary. | Expected O(1) lookup. Oldest inserted entries leave after 1,024 keys. This process-local cache resets on restart. |
| Cursor pagination | [read_page](backend/app/repositories/pagination.py) looks up the last visible record and compares the sort field plus ID. | Fetches at most page size + 1 rows. The extra row indicates another page. ID breaks ties. Database scan cost depends on indexes. |
| Tensors and vectors | [CPU inference](backend/app/ai/ml/cpu_model.py) operates on multidimensional arrays. Argmax selects the largest class score. | Argmax costs O(c) for c classes. Convolutions dominate computation. |
| Directed graph | Optional agent nodes linked by conditional edges. | One request follows a selected path. The framework handles state transitions. This is routing, not a shortest-path search. |
| Persistent work queue | MongoDB finds due jobs ordered by due time and ID. | A retry becomes eligible later. Leases recover stalled jobs. The ordering is by eligibility time rather than insertion alone. |

## 5. Demonstration and viva

1. Sign in with a test account. Show the selected language and explain why provider keys stay on the server.
2. Draw a field and enter an intentionally different area. Show the calculated acreage, then switch fields. Explain why weather uses a point and NDVI uses a polygon.
3. Check vegetation. Show the actual observation date, usable coverage and previous reading. If there is no valid image, explain the quality rule without inventing a score.
4. Submit a permitted sugarcane photo. Explain softmax, uncertainty and the difference between classification and the generated explanation. A low-confidence result is a valid demonstration of the fallback.
5. Ask a follow-up question. Show the chat route and its memory lookup. Open the experimental graph separately to explain conditional routing.
6. Change languages. Show the same article photo, localized labels and translated text. [LanguageContext](mobile/src/context/LanguageContext.js) maps the profile preference to a locale, saves the chosen language and looks up [translation keys](mobile/src/constants/translations.json). Missing keys fall back to their input text.
7. Demonstrate a moderated question and a sample cash-on-delivery order in a test database. Explain which operations still require admin and seller tooling.

**A concise project explanation.** I built a field monitoring prototype with three independent sources of information. Satellite reflectance indicates how vegetation changes across a boundary. A local classifier screens one sugarcane photo. A language model helps explain results and answer questions. I used MongoDB indexes, ownership checks, temporary job leases and bounded history to handle retries and multiple farmers. I would validate predictions against field observations before making accuracy claims.

## New laptop

Install Git, Python 3.12, Node.js 20 or newer, and a MongoDB server or Atlas account. For Android development install Android Studio, Android SDK and a compatible JDK as described in mobile/README.md. Web testing needs a browser.

```powershell
git clone https://github.com/akashkumbhar14/Crop-Health-Monitoring-System.git
cd Crop-Health-Monitoring-System
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm ci --prefix ../workers/mail
```

Edit backend/.env privately. Generate a secret with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and set SECRET_KEY. Use a dedicated test database. Start the backend from the backend directory with ` .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000`. Open http://localhost:8000/docs for API documentation.

In another terminal from the repository root:

```powershell
cd mobile
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Set EXPO_PUBLIC_API_URL=http://localhost:8000 for browser testing, or http://10.0.2.2:8000 for an Android emulator. For a physical phone use a reachable LAN address or deployed HTTPS backend. Run `npx expo start --web --port 8083` or follow mobile/README.md for Android.

## Environment settings

Copy backend/.env.example. Keep credentials out of Git and all EXPO_PUBLIC variables. Values depend on your accounts.

| Setting | Setup |
|---|---|
| APP_ENV | local for simulated OTP and disabled hosted features, development for live staging integrations, production for deployment. |
| SECRET_KEY | Random private signing key generated locally. |
| MONGODB_URL | Atlas Connect → Drivers URI or mongodb://localhost:27017. Allow the backend IP in Atlas Network Access. |
| MONGODB_DB_NAME | Dedicated database name, for example agroassist_staging. Names are case sensitive. |
| OTP_PROVIDER | twilio_verify for live phone OTP, disabled to turn it off. Local mode uses console OTP. |
| TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID | Twilio Console account credentials and Verify service SID. Direct SMS additionally requires TWILIO_PHONE_NUMBER. |
| EMAIL_OTP_TRANSPORT | gmail_api for HTTPS, smtp for hosts with SMTP access, disabled otherwise. |
| GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN | Sender Gmail and OAuth credentials for Gmail API. |
| MAIL_FROM, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS | Direct SMTP mode only. Use an app password when supported. Render Free blocks common SMTP ports. |
| COPERNICUS_CLIENT_ID, COPERNICUS_CLIENT_SECRET | Copernicus Data Space account and OAuth client for Sentinel-2 statistics. |
| GROQ_API_KEY, GROQ_MODEL | Groq Console API key and available model ID for the advisor and optional translation. |
| ML_MODEL_PATH, ML_IMAGE_SIZE, ML_CONFIDENCE_THRESHOLD | Backend-relative model file, matching input size and confidence cutoff. Default model is in backend/app/ai/ml/models. |
| EXPERT_FARMER_IDS | Comma-separated authorized reviewer IDs for community moderation. |
| ALLOWED_ORIGINS | Comma-separated browser origins allowed to access the API. |
| EXPO_PUBLIC_API_URL | Mobile public backend origin, configured in mobile/.env.local or build environment. |

Cloudinary, legacy weather and OpenAI settings are reserved or unused by the current main flow. Consult backend/app/config.py for defaults.

## Provider setup

### Gmail API

1. Create a project in [Google Cloud](https://console.cloud.google.com/projectcreate) and enable [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com).
2. Configure [Google Auth Platform](https://console.cloud.google.com/auth/overview) as External. Add the sender under Audience → Test users.
3. Create a Web application OAuth client in [Clients](https://console.cloud.google.com/auth/clients). Add https://developers.google.com/oauthplayground as a redirect URI.
4. In [OAuth Playground](https://developers.google.com/oauthplayground/), select your own credentials and offline access. Authorize https://www.googleapis.com/auth/gmail.send with the sender account, then exchange the code for tokens.
5. Set the four GMAIL variables and EMAIL_OTP_TRANSPORT=gmail_api in Render Environment. Testing-mode refresh tokens generally expire after seven days. Review Google's publishing requirements for continued use.

### Satellite and mapping

Register at [Copernicus Data Space](https://dataspace.copernicus.eu/) and create OAuth credentials for the Sentinel Hub services used by the backend. Check access and processing quotas. The app requests OpenStreetMap tiles and Open-Meteo place search and weather. Map tiles require attribution and compliance with provider usage policies. Small fields can exceed satellite pixel resolution.

The backend fetches field statistics for the selected polygon and stores dated readings. Compare usable observations and inspect cloud coverage. NDVI measures vegetation signals and cannot identify a disease by itself. Monitoring currently requires manual checks unless the daily worker is scheduled.

### Disease screening and AI

The bundled HDF5 sugarcane model runs through the CPU inference code with NumPy, SciPy, scikit-image and Pillow. Preprocessing must match training. Classes include Healthy, RedRot and RedRust. Validate with independent labeled photos and report uncertainty. Groq supplies text responses for the advisor when configured. Its output is guidance and requires expert verification.

### Messaging

Twilio Verify handles phone OTP. Check service permissions, trial restrictions and quotas. Gmail API delivers localized email codes and reset messages. See [Daily farm reports](#daily-farm-reports) for the optional report worker, scheduling and SMS requirements. Daily SMS uses a Twilio sending number and can incur charges.

## Deployment and verification

Render builds from the repository root using the build command in render.yaml. Set secrets in the service Environment page and deploy the latest commit. Check /health and test email OTP with a test account. Health alone does not verify external providers.

Run the tests in README.md. For staging acceptance, check farm ownership, usable NDVI observations, two-account community flow, disease uncertainty, cash-on-delivery orders, and login/reset delivery. Review PLAN.md for outstanding features.

## Configuration reference and deployment checklist

### Minimum local setup

Use a separate test database and a new signing secret. In PowerShell run the following from `backend` to print a fresh value. Copy the result into the private file. Do not include the output in screenshots.

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

```dotenv
APP_ENV=local
DEBUG=true
SECRET_KEY=replace_with_generated_value
MONGODB_URL=mongodb://localhost:27017
MONGODB_DB_NAME=agroassist_local
ALLOWED_ORIGINS=http://localhost:8083
OTP_PROVIDER=twilio_verify
EMAIL_OTP_TRANSPORT=disabled
```

Local mode uses console OTP for this configuration. Read the code in the private backend terminal. Keep local mode off public servers. API chat and image analysis are disabled in local mode even though the classifier runs on CPU. Use development mode on an isolated test database for integration tests and configure an actual sign-in method. Production uses live integrations and should set `DEBUG=false`. A shell environment variable can override the file. In particular verify the database name before any migration.

| Additional variable | Default or decision |
|---|---|
| APP_NAME, APP_PORT | AgroAssist and 8000. An explicit Uvicorn port argument controls the process. |
| ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES, REFRESH_TOKEN_EXPIRE_DAYS | HS256, 60 and 30. Keep a stable backend signing secret across restarts. |
| GROQ_MODEL, GROQ_TEMPERATURE | openai/gpt-oss-20b and 0.2. Check model availability in your account. |
| MEMORY_MAX_TURNS, MEMORY_TTL_SECONDS | 5 turns and 86400 seconds. TTL deletion is asynchronous. |
| ML_MODEL_PATH, ML_IMAGE_SIZE, ML_CONFIDENCE_THRESHOLD | app/ai/ml/models/DenseNetSVM_Model.h5, 224 and 0.60. The weights are tracked. The training dataset is separate. |
| CHROMA_DB_PATH, RAG_COLLECTION_NAME | app/ai/rag/chroma_db and sugarcane_knowledge for optional retrieval. |
| RAG_TOP_K, RAG_CHUNK_SIZE, RAG_CHUNK_OVERLAP | 4, 500 and 50 for optional retrieval. |
| CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_FOLDER | Reserved. Leave blank for this demo. |
| WEATHER_API_KEY, WEATHER_API_URL | Legacy settings. Open-Meteo requests use the mobile dashboard code. |
| EXPO_PUBLIC_FARM_AREA_WARNING_PERCENT | 15 by default. A positive percentage controls the area warning. |
| EXPO_PUBLIC_DEMO | Leave unset or false for normal operation. Demo UI flags do not isolate a real database. |
| DAILY_REPORTS_ENABLED | Keep unset for previews. The worker checks its process environment for the exact string true. |

### Where credentials come from

- [MongoDB Atlas](https://cloud.mongodb.com/) — create a project and cluster, a database user with access to the test database, and a network entry for the machine running the API. Choose Connect → Drivers. Replace the URI placeholders with the database user's credentials and URL-encode special characters in them. Copy the URI and explicitly choose a database name. The same cluster can contain multiple independent databases.
- [Twilio Console](https://console.twilio.com/) — copy account SID and auth token privately. Create a Verify service for its service SID. A separate SMS-capable sender is required for reports. Verify and direct messaging are different delivery paths.
- [Groq API keys](https://console.groq.com/keys) — create a backend key. Chat, optional explanations and public news translation share its quota. Static translations and local classifier weights need no Groq key.
- [Copernicus dashboard](https://shapps.dataspace.copernicus.eu/dashboard/) — create an OAuth client under user settings. Store its ID and secret in the Copernicus variables. These credentials are independent of Google OAuth.
- [Google OAuth client](https://console.cloud.google.com/auth/clients) — follow the Gmail section above. Enable the Gmail API in the same project that owns the client. The sender authorizes the app. Recipients need no OAuth setup.
- [OpenAI keys](https://platform.openai.com/api-keys) — only for the optional embedding experiment. Skip this for the normal demonstration.

### Deployment recipe

From the repository root on [Render](https://dashboard.render.com/), leave Root Directory empty, select main and use the following commands. The mail worker must be accessible alongside backend.

**Build**

```bash
pip install -r backend/requirements.txt && npm ci --prefix workers/mail --omit=dev && node workers/mail/check-runtime.js
```

**Start**

```bash
cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1
```

Set Python 3.12, Node 20 or newer, production mode, a generated secret, MongoDB credentials and the desired providers in Environment. Disable unused OTP channels explicitly. For Gmail use `EMAIL_OTP_TRANSPORT=gmail_api` and the four Gmail values. For a database upgraded from phone-only login, run `python migrate_login_indexes.py` from backend against the intended database for a read-only audit. Review the result and back up before any change. Startup requires compatible indexes.

For Android development, configure Android Studio, SDK and JDK, then run `npx expo run:android` from mobile. With the existing Windows build script, prepare native files using `npx expo prebuild --platform android` in a fresh checkout and run `.\build-phone.ps1 -ApiUrl https://your-api-host.example` with your actual server URL. Check the script's drive and signing configuration before distribution. A debug-signed test APK is unsuitable for store release. Rebuild when the embedded API origin changes.

For a new Render service, use [render.yaml](render.yaml) and start with OTP disabled. Add the service's [outbound IP ranges](https://render.com/docs/outbound-ip-addresses) to Atlas network access. Check database and index startup logs separately from the /health response. Verify private settings in the dashboard after Blueprint updates. Rebuild the APK if the public API URL changes.

### Daily farm reports

Run `python -m app.jobs.daily_reports` from backend for a read-only eligible-account count. It requires MongoDB. It does not validate satellite access or send mail. In GitHub Actions, set repository variables `REPORT_MONGODB_DB_NAME` and `EMAIL_OTP_TRANSPORT`, private secrets `REPORT_MONGODB_URL`, `REPORT_SECRET_KEY`, the Copernicus credentials and required Gmail or SMTP and Twilio secrets. Render variables do not transfer to GitHub. Ensure the runner can reach MongoDB. Keep `DAILY_REPORTS_ENABLED` off until you have tested on isolated accounts. Enabling it permits scheduled delivery and provider charges.

For a real delivery test, use isolated staging accounts. Install mail dependencies with `npm ci --prefix workers/mail` from the repository root. Set `APP_ENV=development` or `production` and `DAILY_REPORTS_ENABLED=true` in the worker environment. From backend, run `python -m app.jobs.daily_reports --send`. Daily SMS requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and an SMS-capable `TWILIO_PHONE_NUMBER`. Check delivery logs before retrying to avoid duplicate messages. Disable delivery after testing. For daily delivery at 10 AM India time, schedule one worker at 04:30 UTC.

### Verify a fresh installation

Run each command group from the repository root in PowerShell.

```powershell
node workers/mail/check-runtime.js
npm test --prefix workers/mail
Set-Location backend
.\.venv\Scripts\python.exe -m unittest discover -s tests
Set-Location ../mobile
node --test tests/*.test.mjs
```

| Symptom | First check |
|---|---|
| API cannot start | Check SECRET_KEY, current directory, database name, network access and indexes. |
| Web works but phone cannot connect | Check the API origin. A physical phone's localhost points to itself. Use HTTPS for a hosted backend. |
| Login succeeds but chat or scan returns 503 | Inspect APP_ENV, model path, Groq configuration and the specific API response. |
| No new NDVI reading | Check whether the last check is cached, then inspect the boundary, quality filters and observation date. |
| Missing article photo | Confirm the publisher supplied an accessible image. The labeled illustration is a fallback. |
| Report did not arrive | Check opt-in, verified contact, workflow run, job state and provider status. A passing health check cannot establish delivery. |

### What remains to validate

A classroom demonstration should distinguish measured results from plans. Automated tests exercise selected paths with simulated services. Validate real-device mapping and location permissions, independent disease accuracy, satellite readings against a reference polygon and real message receipt separately. Admin inventory, fulfillment and private messaging are future work. Keep a dated test log with anonymized inputs, expected behavior and actual results.
