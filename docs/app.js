(() => {
  'use strict';

  const DEFAULT_WHITELIST = [
    'Integrated Camera',
    'Intel(R) Wireless Bluetooth(R)',
    'USB Root Hub',
    'USB Input Device',
    'VendorCo ProductCode USB Device',
  ];

  const SAMPLE_EVENTS = [
    {
      timestamp: formatNowOffset(-420),
      deviceName: 'Integrated Camera',
      deviceId: 'USB\\VID_04F2&PID_B6D9&MI_00\\6&1A2B3C',
      status: 'ALLOWED',
    },
    {
      timestamp: formatNowOffset(-310),
      deviceName: 'VendorCo ProductCode USB Device',
      deviceId: 'USBSTOR\\DISK&VEN_VENDORCO&PROD_PRODUCTCODE\\123456',
      status: 'ALLOWED',
    },
    {
      timestamp: formatNowOffset(-185),
      deviceName: 'SanDisk Cruzer Blade',
      deviceId: 'USBSTOR\\DISK&VEN_SANDISK&PROD_CRUZER_BLADE\\0009A8',
      status: 'FLAGGED - UNTRUSTED DEVICE',
    },
    {
      timestamp: formatNowOffset(-90),
      deviceName: 'USBSTOR\\DISK&VEN_SANDISK&PROD_CRUZER_BLADE\\0009A8',
      deviceId: '',
      status: 'DISCONNECTED',
    },
  ];

  let whitelist = [...DEFAULT_WHITELIST];
  let events = [...SAMPLE_EVENTS];
  let detectionMode = 'name'; // 'name' | 'id'
  let activeFilter = 'ALL'; // 'ALL' | 'ALLOWED' | 'FLAGGED' | 'DISCONNECTED'
  let searchQuery = '';

  const els = {
    kpiTotal: document.getElementById('kpi-total'),
    kpiAllowed: document.getElementById('kpi-allowed'),
    kpiFlagged: document.getElementById('kpi-flagged'),
    kpiDisconnected: document.getElementById('kpi-disconnected'),

    modeNameBtn: document.getElementById('mode-name-btn'),
    modeIdBtn: document.getElementById('mode-id-btn'),
    presetGrid: document.getElementById('preset-grid'),
    customForm: document.getElementById('custom-event-form'),
    deviceNameInput: document.getElementById('device-name-input'),
    deviceIdInput: document.getElementById('device-id-input'),
    simulateDisconnectBtn: document.getElementById('simulate-disconnect-btn'),
    simToast: document.getElementById('sim-toast'),

    webusbBtn: document.getElementById('webusb-scan-btn'),
    webusbNote: document.getElementById('webusb-note'),

    logTbody: document.getElementById('log-tbody'),
    logCountLabel: document.getElementById('log-count-label'),
    logSearchInput: document.getElementById('log-search-input'),
    filterTabs: document.querySelectorAll('.filter-tab'),

    heroImportCsv: document.getElementById('hero-import-csv'),
    uploadCsvBtn: document.getElementById('upload-csv-btn'),
    exportCsvBtn: document.getElementById('export-csv-btn'),
    clearLogBtn: document.getElementById('clear-log-btn'),
    csvFileInput: document.getElementById('csv-file-input'),
    dropZone: document.getElementById('drop-zone'),

    whitelistForm: document.getElementById('whitelist-add-form'),
    whitelistInput: document.getElementById('whitelist-input'),
    whitelistList: document.getElementById('whitelist-list'),
    whitelistCode: document.getElementById('whitelist-code'),
    resetWhitelistBtn: document.getElementById('reset-whitelist-btn'),
    copyWhitelistBtn: document.getElementById('copy-whitelist-btn'),

    copySetupBtn: document.getElementById('copy-setup-btn'),
    setupCode: document.getElementById('setup-code'),
  };

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function formatTimestamp(date) {
    return (
      `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
      `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    );
  }

  function formatNowOffset(secondsOffset) {
    return formatTimestamp(new Date(Date.now() + secondsOffset * 1000));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isTrusted(deviceName, deviceId) {
    if (detectionMode === 'id') {
      if (!deviceId) return false;
      const needle = deviceId.trim().toLowerCase();
      return whitelist.some((entry) => entry.trim().toLowerCase() === needle);
    }
    if (!deviceName) return false;
    const hay = deviceName.toLowerCase();
    return whitelist.some((entry) => hay.includes(entry.toLowerCase()));
  }

  function showToast(message, kind) {
    els.simToast.textContent = message;
    els.simToast.className = `toast-banner show ${kind}`;
  }

  function addEvent(deviceName, deviceId, isDisconnect = false) {
    let status;
    let displayName = deviceName.trim();

    if (isDisconnect) {
      status = 'DISCONNECTED';
      displayName = deviceId.trim() || displayName;
      showToast(`[INFO] Device disconnected: ${displayName}`, 'info');
    } else if (isTrusted(displayName, deviceId)) {
      status = 'ALLOWED';
      showToast(`[OK] Trusted device allowed: ${displayName}`, 'ok');
    } else {
      status = 'FLAGGED - UNTRUSTED DEVICE';
      const hint =
        detectionMode === 'id'
          ? ' (Exact PNP ID not in whitelist)'
          : ' (Name not matched in whitelist)';
      showToast(`[ALERT] Untrusted device flagged: ${displayName}${hint}`, 'alert');
    }

    events.unshift({
      timestamp: formatTimestamp(new Date()),
      deviceName: displayName,
      deviceId: isDisconnect ? '' : deviceId.trim(),
      status,
    });

    renderAll();
  }

  function statusBucket(status) {
    const s = status.toUpperCase();
    if (s.includes('FLAGGED')) return 'FLAGGED';
    if (s.includes('DISCONNECTED')) return 'DISCONNECTED';
    return 'ALLOWED';
  }

  function renderKPIs() {
    const total = events.length;
    let allowed = 0;
    let flagged = 0;
    let disconnected = 0;

    for (const ev of events) {
      const bucket = statusBucket(ev.status);
      if (bucket === 'ALLOWED') allowed++;
      else if (bucket === 'FLAGGED') flagged++;
      else disconnected++;
    }

    els.kpiTotal.textContent = total;
    els.kpiAllowed.textContent = allowed;
    els.kpiFlagged.textContent = flagged;
    els.kpiDisconnected.textContent = disconnected;
  }

  function renderLogTable() {
    const q = searchQuery.trim().toLowerCase();
    const filtered = events.filter((ev) => {
      const bucket = statusBucket(ev.status);
      if (activeFilter !== 'ALL' && bucket !== activeFilter) return false;
      if (!q) return true;
      return (
        ev.deviceName.toLowerCase().includes(q) ||
        (ev.deviceId && ev.deviceId.toLowerCase().includes(q)) ||
        ev.status.toLowerCase().includes(q) ||
        ev.timestamp.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      els.logTbody.innerHTML =
        '<tr><td colspan="3" class="empty-state">No matching events yet. Simulate a USB device or import a CSV log.</td></tr>';
    } else {
      els.logTbody.innerHTML = filtered
        .map((ev) => {
          const bucket = statusBucket(ev.status);
          const badgeClass = bucket.toLowerCase();
          const idHtml = ev.deviceId
            ? `<span class="cell-id">${escapeHtml(ev.deviceId)}</span>`
            : '';
          return `
            <tr>
              <td class="cell-time">${escapeHtml(ev.timestamp)}</td>
              <td class="cell-device">${escapeHtml(ev.deviceName)}${idHtml}</td>
              <td><span class="status-badge ${badgeClass}">${escapeHtml(ev.status)}</span></td>
            </tr>
          `;
        })
        .join('');
    }

    els.logCountLabel.textContent = `Showing ${filtered.length} of ${events.length} events`;
  }

  function renderWhitelist() {
    if (whitelist.length === 0) {
      els.whitelistList.innerHTML =
        '<li class="whitelist-item" style="color: var(--text-muted);">Whitelist is empty — all connected devices will be flagged.</li>';
    } else {
      els.whitelistList.innerHTML = whitelist
        .map(
          (entry, idx) => `
          <li class="whitelist-item">
            <code>${escapeHtml(entry)}</code>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-remove-idx="${idx}" aria-label="Remove ${escapeHtml(entry)}">Remove</button>
          </li>
        `
        )
        .join('');
    }

    const pyEntries = whitelist
      .map((item) => {
        const escaped = item.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        return `    <span class="str">"${escapeHtml(escaped)}"</span>,`;
      })
      .join('\n');

    els.whitelistCode.innerHTML =
      `<span class="cmt"># Paste into usb_threat_detector.py</span>\n` +
      `<span class="kw">WHITELIST</span> = [\n` +
      (pyEntries ? `${pyEntries}\n` : '') +
      `]`;
  }

  function getPlainWhitelistSnippet() {
    const lines = whitelist.map((item) => {
      const escaped = item.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
      return `    "${escaped}",`;
    });
    return ['WHITELIST = [', ...lines, ']'].join('\n');
  }

  function renderAll() {
    renderKPIs();
    renderLogTable();
    renderWhitelist();
  }

  // CSV parsing (handles quoted fields)
  function parseCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells.map((c) => c.trim());
  }

  function importCsvText(text, fileName) {
    const lines = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim().length > 0);

    if (lines.length === 0) {
      showToast('CSV file is empty.', 'alert');
      return;
    }

    const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const startIdx = header.includes('timestamp') || header.includes('status') ? 1 : 0;

    const parsed = [];
    for (let i = startIdx; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 3) continue;
      parsed.push({
        timestamp: cols[0] || formatTimestamp(new Date()),
        deviceName: cols[1] || 'Unknown Device',
        deviceId: '',
        status: cols[2] || 'ALLOWED',
      });
    }

    if (parsed.length === 0) {
      showToast(
        'Could not parse rows. Expected columns: Timestamp, Device Name, Status',
        'alert'
      );
      return;
    }

    events = parsed.reverse();
    renderAll();
    showToast(`Loaded ${parsed.length} events from ${fileName}.`, 'info');
  }

  function csvCell(val) {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportCsv() {
    const header = 'Timestamp,Device Name,Status';
    const rows = [...events]
      .reverse()
      .map((ev) => [csvCell(ev.timestamp), csvCell(ev.deviceName), csvCell(ev.status)].join(','));
    const csv = [header, ...rows].join('\n') + '\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'usb_activity_log.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => importCsvText(String(reader.result || ''), file.name);
    reader.readAsText(file);
  }

  async function copyText(text, btn, defaultLabel) {
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied!';
      setTimeout(() => {
        btn.textContent = defaultLabel;
      }, 1500);
    } catch {
      btn.textContent = 'Select manually';
      setTimeout(() => {
        btn.textContent = defaultLabel;
      }, 1500);
    }
  }

  // Event bindings
  els.modeNameBtn.addEventListener('click', () => {
    detectionMode = 'name';
    els.modeNameBtn.classList.add('active');
    els.modeIdBtn.classList.remove('active');
    showToast('Switched to Name Substring mode (matches current Python script).', 'info');
  });

  els.modeIdBtn.addEventListener('click', () => {
    detectionMode = 'id';
    els.modeIdBtn.classList.add('active');
    els.modeNameBtn.classList.remove('active');
    showToast('Switched to Exact PNP ID mode (hardened against name spoofing).', 'info');
  });

  els.presetGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.preset-btn');
    if (!btn) return;
    const name = btn.dataset.name || '';
    const id = btn.dataset.id || '';
    els.deviceNameInput.value = name;
    els.deviceIdInput.value = id;
    addEvent(name, id, false);
  });

  els.customForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.deviceNameInput.value.trim();
    const id = els.deviceIdInput.value.trim();
    if (!name) return;
    addEvent(name, id, false);
  });

  els.simulateDisconnectBtn.addEventListener('click', () => {
    const name = els.deviceNameInput.value.trim() || 'Unknown USB Device';
    const id = els.deviceIdInput.value.trim();
    addEvent(name, id, true);
  });

  els.webusbBtn.addEventListener('click', async () => {
    if (!('usb' in navigator)) {
      els.webusbNote.textContent =
        'WebUSB is not supported in this browser. Use Chrome or Edge over HTTPS/localhost, or test with the simulator presets above.';
      showToast('WebUSB API is unavailable in this browser.', 'info');
      return;
    }
    try {
      const device = await navigator.usb.requestDevice({ filters: [] });
      const name = device.productName || device.manufacturerName || 'Unnamed WebUSB Device';
      const vid = device.vendorId.toString(16).toUpperCase().padStart(4, '0');
      const pid = device.productId.toString(16).toUpperCase().padStart(4, '0');
      const pnp = `USB\\VID_${vid}&PID_${pid}\\${device.serialNumber || 'NO_SERIAL'}`;
      els.deviceNameInput.value = name;
      els.deviceIdInput.value = pnp;
      addEvent(name, pnp, false);
    } catch (err) {
      if (err && err.name === 'NotFoundError') {
        showToast('No USB device selected.', 'info');
      } else {
        showToast(`WebUSB error: ${err?.message || err}`, 'alert');
      }
    }
  });

  els.filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeFilter = tab.dataset.filter || 'ALL';
      els.filterTabs.forEach((t) => t.classList.toggle('active', t === tab));
      renderLogTable();
    });
  });

  els.logSearchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value || '';
    renderLogTable();
  });

  els.heroImportCsv.addEventListener('click', () => els.csvFileInput.click());
  els.uploadCsvBtn.addEventListener('click', () => els.csvFileInput.click());
  els.csvFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    handleFile(file);
    e.target.value = '';
  });

  els.exportCsvBtn.addEventListener('click', exportCsv);

  els.clearLogBtn.addEventListener('click', () => {
    events = [];
    renderAll();
    showToast('Audit log cleared.', 'info');
  });

  els.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  els.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  els.whitelistForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = els.whitelistInput.value.trim();
    if (!value) return;
    if (!whitelist.some((item) => item.toLowerCase() === value.toLowerCase())) {
      whitelist.push(value);
      renderWhitelist();
      showToast(`Added "${value}" to active whitelist.`, 'ok');
    } else {
      showToast(`"${value}" is already in the whitelist.`, 'info');
    }
    els.whitelistInput.value = '';
  });

  els.whitelistList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeIdx);
    const removed = whitelist.splice(idx, 1)[0];
    renderWhitelist();
    if (removed) {
      showToast(`Removed "${removed}" from whitelist.`, 'info');
    }
  });

  els.resetWhitelistBtn.addEventListener('click', () => {
    whitelist = [...DEFAULT_WHITELIST];
    renderWhitelist();
    showToast('Whitelist reset to repository defaults.', 'info');
  });

  els.copyWhitelistBtn.addEventListener('click', () => {
    copyText(getPlainWhitelistSnippet(), els.copyWhitelistBtn, 'Copy Code');
  });

  els.copySetupBtn.addEventListener('click', () => {
    copyText(els.setupCode.textContent, els.copySetupBtn, 'Copy Commands');
  });

  renderAll();
})();
