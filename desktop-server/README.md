# GlassDrop for Windows

Run Start-GlassDrop.bat or node server.js in an interactive Windows session with Node 25 and Windows PowerShell. No install step is needed. Stop with Ctrl+C. Open http://localhost:47474 for live status.

Set PORT to change TCP 47474. UDP discovery stays on 47475. Allow both inbound ports on the private Windows Firewall profile only. The server listens on all IPv4 interfaces. Send GLASSDROP_DISCOVER to UDP 47475 or listen for GLASSDROP_PC broadcasts every four seconds. Broadcasts may be blocked by router isolation or VPNs.

## Pairing and privacy

Copy the console token into the client. It rotates at startup unless you supply a private, high-entropy GLASSDROP_TOKEN environment variable. Every API call except GET /api/ping requires the following header.

    Authorization: Bearer <token>

Connect to ws://HOST:47474/ws using that header or append ?token=<URL-encoded token> for browser clients. Query strings can appear in logs. Clients must answer WebSocket pings. Events are JSON text messages with type clipboard or file_received. Send commands over HTTP.

Use only on trusted private networks or through an encrypted VPN with firewall restrictions. HTTP and WebSocket traffic is unencrypted. Never expose these ports to the internet. The public status page, ping and discovery expose machine metadata including Desktop location via ping and discovery. Anyone with the token can read files and clipboard text, capture the screen, upload arbitrary files and invoke PC actions. Treat received files as untrusted.

History is stored in plaintext in history.json beside the server. It includes up to 4096 characters per clipboard change, potentially including secrets. Stop the server and delete history.json to clear it. Windows may suppress notification balloons.

## API

Use JSON for request bodies unless noted. Timestamps are Unix milliseconds.

- GET /api/ping returns machine details, uptime in seconds and WebSocket count.
- GET /api/clipboard returns cached text. updatedAt is null until the first successful read or write. Polling runs every 800 ms when idle.
- POST /api/clipboard accepts {"text":"Hello","source":"mobile","notify":true}. Empty text clears the clipboard.
- POST /api/upload accepts raw bytes with a percent-encoded X-Filename and optional X-Mime-Type and X-Reveal headers. Use true to select the file in Explorer. Raw uploads stream up to 2 GiB subject to HTTP timeouts.
- Alternatively send one multipart file and optional reveal field, or {"filename":"hello.txt","base64":"SGk=","mimeType":"text/plain","reveal":false}. Omit X-Filename for these formats. The entire encoded request must fit in 64 MiB. Other JSON requests have a 1 MiB limit.
- GET /api/history returns the latest 100 clipboard and upload records.
- GET /api/desktop-files returns the latest 40 top-level files by modification time.
- GET /api/download?name=hello.txt streams a file. Percent-encode its basename.
- POST /api/open-url accepts {"url":"https://example.org/"}.
- POST /api/pc-action accepts {"action":"mute"}. Supported actions are lock, mute, play_pause, vol_up, vol_down, screenshot and reveal_desktop. Screenshots require an accessible interactive display and return base64 PNG data as well as a saved Desktop file.
