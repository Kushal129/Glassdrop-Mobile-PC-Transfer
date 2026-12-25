<div align="center">
  <img src="assets/logo.png" width="96" height="96" alt="GlassDrop logo" />
  <h1>GlassDrop</h1>
  <p><strong>Send photos, files, and clipboard text between your Android phone and Windows PC over Wi-Fi.</strong></p>
  <p>Fast, private, pure black OLED design - no cloud, no login, no cables.</p>
</div>

<p align="center">
  <img src="assets/showcase.png" alt="GlassDrop app screens" width="100%" />
</p>

## What You Can Do

- **Send Photos, Videos & Files to PC** - Pick anything on your phone and drop it straight onto your PC Desktop in full quality.
- **Share Directly from Gallery** - Tap **Share -> GlassDrop** from any app on your phone.
- **Copy on Mobile, Paste on PC** - Sync your clipboard both ways in real time over Wi-Fi.
- **Download Files from PC** - Browse recent Desktop files from your phone and save them with one tap.
- **Control Your PC** - Adjust PC volume, mute, play/pause media, take a screenshot, open links, lock, or safely shut down your PC.
- **Connect via IP (Optional)** - Handy option tucked away in Settings when your office Wi-Fi blocks auto discovery.

---

## Quick Setup

### 1. On Your Windows PC
1. Make sure [Node.js](https://nodejs.org) (LTS) is installed on your PC.
2. Open the `desktop-server` folder (or unzip `GlassDrop-PC-Server.zip`).
3. Double-click **`Start-GlassDrop.bat`**.
4. If Windows Firewall asks for access, click **Allow** on Private networks.

### 2. On Your Android Phone
1. Download or copy **`GlassDrop.apk`** to your phone and install it.
2. Connect your phone and PC to the **same Wi-Fi network**.
3. Open **GlassDrop** - it finds your PC automatically inside the glowing particle ring.
4. Tap your PC name to connect and start sharing.

*(Next time you open the app, it goes straight to the main Drop screen. To switch PCs, use **Settings -> Disconnect** or the top-right menu.)*

---

## Using on an Office PC

1. Copy **`GlassDrop-PC-Server.zip`** to your office PC and extract it.
2. Double-click **`Start-GlassDrop.bat`**.
3. On your phone, disconnect from your home PC and connect to your office PC (automatically, or via **Connect via IP**).

---

## Build from Source (Optional)

**PC Server**
```powershell
cd desktop-server
node server.js
```

**Android App**
```powershell
cd mobile-app
npm install
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

---

## License

MIT - built for fast, private local sharing between mobile and PC.
