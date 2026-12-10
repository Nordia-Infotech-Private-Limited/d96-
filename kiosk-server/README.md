# Stall D96 – iPad kiosk

A full-screen, touch-first version of the D96 site for the iPad at the front of the stall.
Visitors tap a check (KLAR-DI Foundry Loss Check or PIVO Procurement Health Check),
get their score on the spot, then leave their details.

* Kiosk page: `kiosk/` → **https://nordia-infotech-private-limited.github.io/d96-/kiosk/**
* Optional laptop server: `kiosk-server/` (this folder)

## 1. Hosted (recommended, nothing to keep running)

Open **https://nordia-infotech-private-limited.github.io/d96-/kiosk/** on the iPad.

Every lead goes straight to the Google Sheet in `config.js` (`formEndpoint`), the same sheet
and email alert the public site uses. If the iPad loses Wi-Fi, leads are kept on the iPad and sent
automatically when it's back online ("N saved on this iPad · will sync" shows bottom-left).
Don't clear Safari's website data until that message has gone.

## 2. Laptop server (optional: local SQLite copy + team page)

```
node kiosk-server/server.mjs      # or double-click kiosk-server/start-kiosk.bat
```

Needs Node 22.5+ (uses the built-in `node:sqlite`, so there's nothing to `npm install`).

* Kiosk: `http://<laptop-ip>:8096/kiosk/`
* Team page: `http://<laptop-ip>:8096/kiosk/admin.html`. On the iPad, **hold the NORDIA logo for 3 seconds**.
  The PIN is printed at start-up and saved in `kiosk-server/data/admin-pin.txt`.
* Leads are saved to `kiosk-server/data/leads.db` (SQLite) plus a `leads.jsonl` backup, and forwarded
  to the Google Sheet (retried every 30 s if offline). If the iPad can't reach the laptop, it sends
  the lead to the Google Sheet directly.
* Team page → **Download CSV (Excel)**.

| Env var | Default | |
|---|---|---|
| `PORT` | `8096` | |
| `ADMIN_PIN` | random, saved in `data/admin-pin.txt` | PIN for the team page |
| `SHEET_SYNC` | on | set `0` to keep leads only on this laptop |
| `SHEET_ENDPOINT` | from `config.js` | override the Apps Script URL |
| `DATA_DIR` | `kiosk-server/data` | |

`kiosk-server/data/` is git-ignored, so lead data is never committed.

## iPad setup (do once)

1. Open the kiosk URL in Safari → Share → **Add to Home Screen**, then launch it from the home screen icon (full screen, no address bar).
2. Settings → Accessibility → **Guided Access** → on. Open the kiosk, triple-click the side/top button → Start.
   Visitors can't leave the app.
3. Settings → Display & Brightness → **Auto-Lock: Never**. Keep the iPad on its charger.

## Kiosk behaviour

* Any screen left untouched for 60 s asks "Still there?", then resets after 15 s.
* The thank-you screen resets to the start after 20 s, ready for the next visitor.
* Answers and form fields are cleared on every reset.
