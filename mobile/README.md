# AgroAssist mobile

## Clean Android debug build

Use a clean checkout with Node.js 22, JDK 17, Android Studio, Android SDK Platform 36, Build Tools 36.0.0 and platform-tools. Set `ANDROID_HOME` to the SDK and add its `platform-tools` and `emulator` folders to PATH. Use a short Windows path if native build tools report long filenames. The stable application ID is `com.agroassist.crophealth`. Keep it unchanged for updates.

1. Follow the [backend setup](../README.md#1-prepare-the-backend) with local OTP and a disposable local MongoDB. Verify the API health endpoint on the computer. Local mode still uses the configured database. Check the database target first.
2. Start one Android virtual device in Android Studio. For a phone, use the USB steps below instead. Check that `adb devices` lists the intended target as `device`.
3. In a fresh PowerShell terminal from the repository root, run the following. Check that no mobile environment file overrides the intended URL.

```powershell
Set-Location mobile
npm.cmd ci
Remove-Item Env:EXPO_PUBLIC_API_URL -ErrorAction SilentlyContinue
npx.cmd expo prebuild --platform android --no-install
npm.cmd run android -- --device
```

Choose your target if prompted. Metro must stay running for this debug app. The Android emulator reaches the computer's loopback API at `http://10.0.2.2:8000`. Use a native build for the camera and gallery. Expo Go lacks this project's native image picker.

The generated `android/` directory is ignored. Edit `app.json` for native settings. After native changes, regenerate in a clean checkout or use `npx.cmd expo prebuild --platform android --clean --no-install` only after saving any manual native changes elsewhere. The clean flag replaces the generated directory. Rebuild the app afterward.

## Physical Android phone

Enable USB debugging on a trusted test phone, connect it and accept the computer's prompt. With just that device connected, run these commands from `mobile` after installing dependencies and before starting Metro.

```powershell
adb devices
adb reverse tcp:8000 tcp:8000
adb reverse tcp:8081 tcp:8081
$env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:8000"
npm.cmd run android -- --device
```

USB reverse lets FastAPI stay bound to loopback. Reapply the mappings after reconnecting. To remove them, use `adb reverse --remove tcp:8000` and `adb reverse --remove tcp:8081`. For a hosted API set the variable to its HTTPS origin. Restart Metro when switching endpoints. Debug HTTP is for local testing only. Expo public variables are bundled into the client.

## Verify on the device

- Tap the phone field, check the dial pad, request a local OTP and enter the six digits from the backend terminal using the numeric keyboard. A network alert before OTP means you should check the API address and port mapping. If the emulator shows handwriting, switch its input method to a keyboard.
- On an unmapped profile, tap **Use my location**. Deny once and check that the screen offers recovery. Retry with foreground location allowed and a simulated GPS fix on the emulator. Weather and news need separate network access.
- Open the crop scanner. Use **Camera**, accept a test image and check the preview. Clear it, use **Gallery** and choose a nonprivate test photo. Cancel once and confirm the screen stays usable. The system camera and picker supply individual photos without broad storage or direct camera permissions. No classification request is needed.
- Run `node --test tests/*.test.mjs` from `mobile` for the automated checks. These do not operate a device.

## Verify local authentication

Rebuild the native app after installing `expo-secure-store`. A JavaScript reload alone cannot add the native module. To test an upgrade, install the new build over a disposable test installation with the same package ID and signing key. Keep the app data intact.

1. Use `APP_ENV=local` with an isolated database. For a short refresh test, set `$env:ACCESS_TOKEN_EXPIRE_MINUTES="1"` in a disposable backend terminal before starting FastAPI. Close that terminal after testing. Keep local OTP logs private.
2. Request a code. A repeat within 30 seconds should return HTTP 429. A wrong, expired (10 minutes) or consumed code should return 400. The challenge allows five attempts. Sign in with a valid local code and finish the profile.
3. Force-stop the app and reopen it with Metro and the API running. Check that the same farmer appears. After the access token expires, repeat. Expect a 401 on the profile request, a successful refresh and a successful profile retry. Check status codes only.
4. Choose **Profile → Log Out**, confirm, force-stop and reopen. Expect the phone screen. This clears this installation's session. Previously issued JWTs are not revoked server-side.

Native startup migrates a complete legacy AsyncStorage pair to one SecureStore record and verifies the write before removing the old keys. If both stores contain credentials, the secure record wins. Language and checklist preferences stay in AsyncStorage. Web retains the existing localStorage keys. Keep real SMS delivery disabled for these checks. Mock delivery and verification failures return 503 in the backend tests.

## Test the application locally

Use two PowerShell terminals in the repository root. Use synthetic details for accounts, farms, questions and orders. Choose one API option below. No cloud deployment is needed.

**Terminal 1 — disposable preview without MongoDB**

```powershell
Set-Location backend
.\.venv\Scripts\python.exe preview.py
```

The [preview](../backend/preview.py) needs the backend and test dependencies, including mongomock. On a fresh checkout install both `requirements.txt` and `requirements-test.txt` into the same virtual environment. The server binds to loopback, prints local OTPs in this terminal and discards server data when stopped with Ctrl+C. A restart requires a fresh login. The client still stores device preferences and may request external weather, news and tiles. Use this for UI testing only. Never expose it publicly.

**Alternative for Terminal 1 — persistent local MongoDB**

Use this option only with MongoDB listening on the computer and the [backend setup](../README.md#1-prepare-the-backend) complete.

```powershell
Set-Location backend
$env:APP_ENV = "local"
$env:MONGODB_URL = "mongodb://127.0.0.1:27017"
$env:MONGODB_DB_NAME = "agroassist_ui_test"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Check [API health](http://127.0.0.1:8000/health) for `healthy` and `local`. If startup fails, inspect Terminal 1 for a MongoDB connection or missing configuration error. A debug APK alone cannot serve the API.

**Terminal 2 — Android emulator**

Start an emulator. If Metro is already serving the correct project and API address, keep it running and reopen AgroAssist. Otherwise, after the initial native build, run the following.

```powershell
Set-Location mobile
$env:EXPO_PUBLIC_API_URL = "http://10.0.2.2:8000"
npm.cmd run android -- --device
```

For desktop web, use a separate terminal in `mobile`, set `$env:EXPO_PUBLIC_API_URL = "http://localhost:8000"` and run `npx.cmd expo start --web --port 8083`. The [USB phone setup](#physical-android-phone) uses a different address.

| Screen | Action | Expected result |
|---|---|---|
| Sign in and Profile | Use the local OTP, finish a test profile, edit the name and reopen the app. | The saved name appears. Logout returns to phone entry. |
| Home and Alerts | Tick a check, reload and open Alerts. Deny a location request. | Progress persists for the day. The inbox opens. Denial shows a retry message. |
| My Farms | Register two fields, try a duplicate name, switch fields and reopen. | Duplicate rejected. The selected field remains active. |
| Map field | Paste three or more distinct test corners, preview and save. Reopen, preview an alert and check vegetation. | Saved outline returns. The sample is labeled. Local mode reports satellite checks disabled. |
| Scan Crop and AI Assistant | Choose a test photo, clear it, try analysis and send a question. | Photo selection works. Local mode explains AI is disabled. The advisor header makes no availability claim. |
| Community and Market | Submit a test question, search for it, add a product, review a dummy address and place a cash order. | The question awaits review. The order appears under My orders. No actual shipment or payment occurs. |
| Display and connection | Try English, Marathi and Hindi in each theme. Stop the test API, reopen My Farms, restart the API and tap Retry. | Labels and controls remain usable. Retry loads the fields without another signup. |

Weather, news and map tiles require external network access. Successful local failure messages do not verify live AI, satellite imagery, SMS or mail delivery.
