# USB Threat Detector

A real-time USB device monitoring tool for Windows that detects connect/disconnect events as they happen, flags any device not on a trusted whitelist, and logs every event to a timestamped CSV audit trail.

The repository also includes a **companion web console** in [`docs/`](docs/) for simulating USB detections, inspecting real `usb_activity_log.csv` logs locally in the browser, generating Python `WHITELIST` snippets, and reviewing planned security upgrades.

## Features

- **Event-Driven Monitoring (No Polling):** Uses Windows Management Instrumentation (WMI) `Win32_DeviceChangeEvent` to detect USB plug-in and unplug events immediately.
- **Trusted Whitelist Checking:** Compares newly connected `Win32_PnPEntity` USB device names against a configurable `WHITELIST` list.
- **CSV Audit Logging:** Writes `Timestamp`, `Device Name`, and `Status` (`ALLOWED`, `FLAGGED - UNTRUSTED DEVICE`, or `DISCONNECTED`) to `usb_activity_log.csv`.
- **Interactive Companion Website (`docs/`):**
  - Simulate trusted, untrusted, and spoofed HID/BadUSB plug-in events.
  - Compare **Name Substring** matching (current script) vs. **Exact PNP Device ID** matching (hardened approach).
  - Upload and filter real `usb_activity_log.csv` files 100% client-side, or export logs as CSV.
  - Build and copy your `WHITELIST = [...]` Python configuration snippet.
  - Optional **WebUSB** inspection button for Chromium browsers over HTTPS or `localhost`.

## How It Works

1. Subscribes to `Win32_DeviceChangeEvent` via `wmi` on Windows.
2. Queries active USB entities (`Win32_PnPEntity(ConfigManagerErrorCode=0)`) and diffs current device IDs against the previous snapshot.
3. Marks new devices as `ALLOWED` if they match `WHITELIST`, otherwise `FLAGGED - UNTRUSTED DEVICE`.
4. Records removals as `DISCONNECTED` and appends every event to `usb_activity_log.csv`.

## Setup

### Requirements

- Windows 10 or Windows 11
- Python 3.8+
- `pywin32` and `wmi`

### Run the Monitor

```bash
git clone https://github.com/varunsampath77-web/USB-Threat-Detector.git
cd USB-Threat-Detector
pip install -r requirements.txt
python usb_threat_detector.py
```

> Run your terminal as **Administrator** for best results, as some WMI device change events require elevated access.

### Configure the Whitelist

Edit the `WHITELIST` list in [`usb_threat_detector.py`](usb_threat_detector.py) with the names (or device identifiers) of USB devices you trust:

```python
WHITELIST = [
    "Integrated Camera",
    "Intel(R) Wireless Bluetooth(R)",
    "USB Root Hub",
    "USB Input Device",
    "VendorCo ProductCode USB Device",
]
```

You can also use the **Trusted Whitelist Builder** in the companion website (`docs/index.html`) to generate this snippet.

### Sample Audit Log (`usb_activity_log.csv`)

```csv
Timestamp,Device Name,Status
2026-12-25 10:12:04,Integrated Camera,ALLOWED
2026-12-25 10:14:22,SanDisk Cruzer Blade,FLAGGED - UNTRUSTED DEVICE
2026-12-25 10:15:01,USBSTOR\DISK&VEN_SANDISK&PROD_CRUZER_BLADE\0009A8,DISCONNECTED
```

## Companion Website

Open [`docs/index.html`](docs/index.html) directly in a browser, or serve it locally:

```bash
python -m http.server 8000 --directory docs
```

To host it with **GitHub Pages**, go to **Settings → Pages**, choose **Deploy from a branch**, and select `main` with the `/docs` folder.

## Planned Feature Roadmap

### Security Hardening
- **VID/PID & Serial Pinning:** Match exact `PNPDeviceID` (`VID_xxxx&PID_xxxx` + serial) instead of partial device names to prevent name spoofing.
- **BadUSB / HID Anomaly Detection:** Flag composite storage + keyboard devices or suspicious rapid keystroke injection.
- **Auto-Disable / Quarantine:** Optionally disable untrusted devices automatically via `pnputil /disable-device` or PowerShell `Disable-PnpDevice`.
- **Autorun & File Scanner:** Check newly mounted drives for `autorun.inf`, double-extension executables, and suspicious `.lnk` shortcuts.

### Alerting & Visibility
- **Windows Desktop Toast Notifications:** Native pop-up alerts (`winotify`) when an untrusted USB device connects.
- **Webhook Alerts:** Forward flagged events to Slack, Discord, Microsoft Teams, or email.
- **External Config File:** Move `WHITELIST` and alert settings into `config.yaml` or `whitelist.json` with hot-reload.
- **SQLite / JSONL Logging:** Structured log storage with rotation and richer device metadata.

### UX & Cross-Platform
- **System Tray Daemon:** Quiet background tray icon (`pystray`) with quick trust/pause actions.
- **Live Local WebSocket Bridge:** Stream real-time WMI events from Python into the `docs/` web console over `localhost`.
- **Linux & macOS Support:** Platform adapters using `pyudev` (Linux) and `IOKit`/`system_profiler` (macOS).
- **Automated Tests & CI:** `pytest` suite mocking WMI snapshots for whitelist and logging verification.

## Limitations

- The core Python monitor is **Windows-only** due to WMI (`pywin32` / `wmi`).
- Current matching checks partial device names (case-insensitive substring), which can be spoofed by malicious hardware until upgraded to exact `PNPDeviceID`/VID/PID pinning.
- On disconnect, the script logs the device ID rather than the friendly name.

## Status

Actively used and tested with live connect/disconnect cycles on Windows 11.
