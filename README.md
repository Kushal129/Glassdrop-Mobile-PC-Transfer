# GlassDrop

> **Instant Mobile-to-PC & PC-to-Mobile File Transfer, Photo Drop & Universal Clipboard Sync over Local Wi-Fi.**  
> A minimal, true OLED pure-black (`#000000`) Android + Windows AirDrop alternative with zero cloud uploads, zero accounts, and zero external server dependencies.

---

## Features

- **Mobile-to-PC File & Photo Transfer**: Send full-quality photos, videos, and any file from Android directly to your Windows **Desktop** folder — either from inside the app or via Android's **Share → GlassDrop** sheet.
- **PC-to-Mobile File Download**: Browse recent files on your PC Desktop from your phone and download them straight to your phone's `Downloads` folder in one tap.
- **Universal Clipboard Sync (Phone ↔ PC)**: Copy text on mobile and paste directly on PC (`Ctrl+V`) — or copy on PC and sync back to mobile — over a live WebSocket connection.
- **Apple-Style Particle Radar Discovery**: Automatic LAN discovery (UDP port `47475`) with a 3-second border-ring scan animation that morphs into a glowing orb once your PC is detected.
- **One-Time Pairing + Disconnect**: Pair once to jump straight into the main Drop screen on future launches; switch or disconnect anytime from Settings or the menu.
- **PC Remote Controls**: Live 0–100% **PC Volume Slider**, Mute, Play/Pause, Screenshot (saves PNG to Desktop), Open URL in PC browser, Reveal Desktop in Explorer, Lock PC, and **Power Off / Shutdown PC** (2-tap confirm + 15s cancelable delay).
- **Live Android Transfer Notifications**: Real-time progress bar while sending, completion notification when landed on Desktop, and clean error alerts.
- **Manual IP Connect (Optional)**: Subtle, tucked-away *"Connect via IP"* option for office Wi-Fi / Tailscale / VPN networks where UDP broadcast may be blocked.
- **True OLED Black UI**: Pure `#000000` background with Crisp White (`#FFFFFF`) and Emerald Green (`#22C55E`) accents, GPU-composited 60–90 FPS animations, and zero-lag floating tab bar & pill toasts.

---

## Project Structure

```text
glassdrop/
├── desktop-server/          # Zero-dependency Node.js Windows PC companion server
│   ├── server.js            # HTTP + WebSocket (47474) + UDP discovery (47475)
│   ├── clipboard.js         # Safe Windows PowerShell UTF-8 clipboard bridge
│   ├── websocket.js         # Native RFC 6455 WebSocket server
│   ├── Start-GlassDrop.bat  # One-click Windows launcher
│   ├── package.json
│   └── README.md
├── mobile-app/              # React + TypeScript + Vite + Tailwind + Capacitor Android app
│   ├── src/
│   │   ├── App.tsx          # 2-step pairing flow + workspace shell
│   │   ├── components/      # ParticleRadar, DropView, ClipboardView, PcView, SettingsView
│   │   ├── components/liquid-glass/  # TabBar, ActionButton, Switch, RangeSlider, Menu, Toast
│   │   └── lib/             # bridge.ts, storage.ts, sweep-fx.ts, types.ts
│   └── android/             # Capacitor Android project + GlassDropNativePlugin.java
├── GlassDrop.apk            # Ready-to-install Android APK (optional release artifact)
└── GlassDrop-PC-Server.zip  # Portable Office PC server bundle (optional release artifact)
```

---

## Setup Guide — PC (Windows)

### Prerequisites
- **Windows 10 / 11**
- **Node.js 18+** (tested on Node v25) — download from [nodejs.org](https://nodejs.org)

### Steps
1. Open the `desktop-server/` folder (or extract `GlassDrop-PC-Server.zip` on any office/home PC).
2. Double-click **`Start-GlassDrop.bat`** (or run in terminal):
   ```powershell
   cd desktop-server
   node server.js
   ```
3. If Windows Firewall prompts you, allow access on **Private networks** (TCP `47474`, UDP `47475`).
4. You will see:
   ```text
   GlassDrop PC Server is running!
   PC Name : YourPC
   LAN IPs : 192.168.x.x
   Port    : 47474 (UDP discovery: 47475)
   Desktop : C:\Users\You\Desktop
   ```
5. Verify anytime in a browser at `http://localhost:47474`.

> **Optional Security Token**: By default, the server allows zero-friction access on trusted home/local Wi-Fi. To require bearer token auth on shared networks, set the environment variable:
> ```powershell
> $env:GLASSDROP_TOKEN = "your-secret-token"
> node server.js
> ```

---

## Setup Guide — Mobile (Android)

### Option A: Install Prebuilt APK (Fastest)
1. Copy `GlassDrop.apk` to your Android phone and tap it to install (allow *"Install unknown apps"* if prompted).
   - Or via USB (`adb`):
     ```powershell
     adb push GlassDrop.apk /data/local/tmp/GlassDrop.apk
     adb shell pm install -r /data/local/tmp/GlassDrop.apk
     adb shell rm -f /data/local/tmp/GlassDrop.apk
     ```
2. Make sure your phone and PC are on the **same Wi-Fi network**.
3. Open **GlassDrop** → wait ~3s while the border ring scans → tap your PC name inside the glowing particle orb → you're connected!

### Option B: Build APK from Source
#### Prerequisites
- **Node.js 18+**
- **Java JDK 17 or 21**
- **Android SDK** (via Android Studio or `android` CLI)

#### Steps
```powershell
cd mobile-app
npm install
npm run build
npx cap sync android
```
Set your Android SDK path in `mobile-app/android/local.properties`:
```properties
sdk.dir=C\:\\Users\\<YourUser>\\AppData\\Local\\Android\\Sdk
```
Build the debug APK:
```powershell
cd android
.\gradlew.bat assembleDebug --no-daemon
```
Output APK:
```text
mobile-app/android/app/build/outputs/apk/debug/app-debug.apk
```

---

## How to Use

| Action | Steps |
| --- | --- |
| **Send Photo / Video / File** | Open **Drop** tab → pick **Photos & Video** or **Any File** → tap **Send to PC**. |
| **Share from Gallery / Apps** | In Gallery or File Manager, tap **Share → GlassDrop** → tap **Send**. |
| **Copy Mobile → Paste PC** | Copy text on phone → tap **Send Clipboard** (or enable **Auto-sync Clipboard**) → press `Ctrl+V` on PC. |
| **Open Link on PC** | Paste URL in **Drop** or **Clipboard** tab → tap **Open URL on PC**. |
| **Control PC Audio & Power** | Open **PC** tab → drag the **Volume Slider**, toggle **Mute**, take a **Screenshot**, **Lock**, or double-tap **Power Off**. |
| **Download File from PC** | Open **PC** tab → **Desktop Files** → tap download icon. |
| **Manual IP Connect** | Tap the subtle **Connect via IP** link on the radar screen or bottom of **Settings** → enter PC IP (e.g. `192.168.0.102`). |
| **Switch / Disconnect PC** | Open **Settings** → tap **Disconnect**, or tap top-right menu → **Switch PC / Radar**. |

---

## Using on an Office PC

1. Copy **`GlassDrop-PC-Server.zip`** to your office PC (only ~12 KB, zero npm install required).
2. Extract it anywhere.
3. Double-click **`Start-GlassDrop.bat`** (requires Node.js installed on that PC).
4. On your phone, open **Settings → Disconnect** (or menu → **Switch PC / Radar**) and connect to your office PC — either automatically over Wi-Fi or via **Connect via IP**.

---

## Troubleshooting

- **PC not found on radar**: Ensure both phone and PC are on the same Wi-Fi (not Guest isolation), Windows Firewall allows ports `47474` (TCP) and `47475` (UDP), or use **Connect via IP** with the IP printed in the PC server console.
- **Notifications not showing on Android 13+**: Allow the notification permission when prompted, or enable it in Android *Settings → Apps → GlassDrop → Notifications*.
- **Xiaomi / MIUI USB install error (`abb_exec closed`)**: Enable **Install via USB** in Developer Options, or install using `adb push` + `adb shell pm install -r`.

---

## Tech Stack

- **Mobile**: React 19, TypeScript, Vite, Tailwind CSS v4, Capacitor Android (custom Java plugin for UDP discovery, Share Sheet, ClipboardManager, DownloadManager, Notifications, Haptics)
- **Desktop**: Node.js (zero external npm dependencies), native HTTP, UDP (`dgram`), RFC 6455 WebSocket, PowerShell UTF-8 clipboard & Windows Core Audio bridge

## License

MIT — built for fast, private local device-to-device sharing.
