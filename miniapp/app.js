const API_BASE = "https://vynora-shadow.vercel.app";
const tg = window.Telegram.WebApp;
tg.expand();
tg.ready();
tg.setHeaderColor('#050810');

let peerConnection = null;
let currentDeviceId = null;
let icePollTimer = null;
let iceSlowdownTimer = null;
let watchdogTimer = null;
let currentDevices = [];
let currentSource = 'screen';
let switching = false;

let audioCtx = null;
let audioNodes = null;

let batteryCache = JSON.parse(localStorage.getItem('vynora_battery') || '{}');

function getHeaders() {
    return { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg.initData };
}

function toast(msg, type = 'info') {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.color = type === 'error' ? '#ef4444' : (type === 'success' ? '#10b981' : '#f8fafc');
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
    try { tg.HapticFeedback.impactOccurred(type === 'error' ? 'rigid' : 'light'); } catch (e) {}
}

function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ==========================================
// BRAND DETECTION
// ==========================================
function getBrandInfo(deviceName) {
    const name = (deviceName || '').toLowerCase();
    if (name.includes('samsung') || name.includes('galaxy'))
        return { color: '#1428A0', label: 'Samsung', initial: 'S' };
    if (name.includes('xiaomi') || name.includes('redmi') || name.includes('poco') || name.includes('mi '))
        return { color: '#FF6900', label: 'Xiaomi', initial: 'X' };
    if (name.includes('oppo'))
        return { color: '#1A6B3C', label: 'OPPO', initial: 'O' };
    if (name.includes('vivo'))
        return { color: '#415FFF', label: 'Vivo', initial: 'V' };
    if (name.includes('realme'))
        return { color: '#FFC915', label: 'Realme', initial: 'R' };
    if (name.includes('oneplus') || name.includes('one plus'))
        return { color: '#F5010C', label: 'OnePlus', initial: '1' };
    if (name.includes('google') || name.includes('pixel'))
        return { color: '#4285F4', label: 'Pixel', initial: 'G' };
    if (name.includes('huawei'))
        return { color: '#C7000B', label: 'Huawei', initial: 'H' };
    if (name.includes('infinix'))
        return { color: '#00B5A5', label: 'Infinix', initial: 'I' };
    if (name.includes('tecno'))
        return { color: '#0D5EAF', label: 'Tecno', initial: 'T' };
    if (name.includes('motorola') || name.includes('moto'))
        return { color: '#5C92FA', label: 'Motorola', initial: 'M' };
    if (name.includes('asus'))
        return { color: '#00539B', label: 'Asus', initial: 'A' };
    if (name.includes('nokia'))
        return { color: '#124191', label: 'Nokia', initial: 'N' };
    if (name.includes('sony'))
        return { color: '#111111', label: 'Sony', initial: 'S' };
    if (name.includes('lg'))
        return { color: '#A50034', label: 'LG', initial: 'L' };
    return { color: '#3b82f6', label: 'Android', initial: 'A' };
}

function getSourceInfo(source) {
    switch(source) {
        case 'screen': return { icon: 'desktop_windows', label: 'Screen' };
        case 'camera_front': return { icon: 'photo_camera_front', label: 'Front Cam' };
        case 'camera_back': return { icon: 'photo_camera_back', label: 'Back Cam' };
        default: return { icon: 'devices', label: 'Screen' };
    }
}

function getRelativeTime(isoString) {
    if (!isoString) return '';
    try {
        const then = new Date(isoString).getTime();
        if (isNaN(then)) return '';
        const now = Date.now();
        const diff = Math.floor((now - then) / 1000);
        if (diff < 5) return 'Just now';
        if (diff < 60) return `${diff}s ago`;
        if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
        return `${Math.floor(diff/86400)}d ago`;
    } catch(e) { return ''; }
}

// ==========================================
// PROFILE
// ==========================================
function initProfile() {
    const nameEl = document.getElementById('tg-name');
    const userEl = document.getElementById('tg-username');
    const idEl = document.getElementById('tg-id');
    const photoEl = document.getElementById('tg-photo');

    if (tg.initDataUnsafe && tg.initDataUnsafe.user) {
        const user = tg.initDataUnsafe.user;
        const fullName = user.first_name + (user.last_name ? ' ' + user.last_name : '');

        if (nameEl) nameEl.textContent = fullName;
        if (userEl) userEl.textContent = user.username ? '@' + user.username : 'No Username';
        if (idEl) idEl.textContent = user.id;

        if (photoEl) {
            if (user.photo_url) {
                photoEl.innerHTML = `<img src="${user.photo_url}" style="width:100%; height:100%; border-radius:14px; object-fit:cover;">`;
            } else {
                photoEl.textContent = user.first_name.charAt(0).toUpperCase();
            }
        }
    } else {
        if (nameEl) nameEl.textContent = 'Guest User';
        if (userEl) userEl.textContent = 'Not via Telegram';
        if (idEl) idEl.textContent = '-';
    }
}

// ==========================================
// NAVIGATION
// ==========================================
document.querySelectorAll('.nav-item').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
        try { tg.HapticFeedback.selectionChanged(); } catch (e) {}
    };
});

document.querySelector('.close-sheet').onclick = () => {
    document.getElementById('detail-sheet').classList.add('hidden');
    document.body.style.overflow = '';
};

// ==========================================
// DEVICE RENDERING
// ==========================================
function renderSkeleton() {
    const list = document.getElementById('device-list');
    list.innerHTML = '';
    for (let i = 0; i < 2; i++) {
        const sk = document.createElement('div');
        sk.className = 'device-card';
        sk.innerHTML = `
            <div class="skeleton" style="width:52px;height:52px;border-radius:14px;flex-shrink:0;background:rgba(255,255,255,0.05);"></div>
            <div style="flex:1;">
                <div class="skeleton" style="height:16px;width:60%;margin-bottom:8px;background:rgba(255,255,255,0.05);"></div>
                <div class="skeleton" style="height:12px;width:40%;background:rgba(255,255,255,0.05);"></div>
            </div>`;
        list.appendChild(sk);
    }
}

function getDisplayName(device) {
    return device.custom_name || device.device_name || 'Unknown Device';
}

async function fetchDeviceBattery(deviceId) {
    try {
        let out = await sendSilentCommand(deviceId, "get_battery");
        let match = out.match(/(\d+)%/);
        if (match) return parseInt(match[1]);

        out = await sendSilentCommand(deviceId, "dumpsys battery");
        match = out.match(/level:\s*(\d+)/i);
        if (match) return parseInt(match[1]);

        out = await sendSilentCommand(deviceId, "cat /sys/class/power_supply/battery/capacity");
        const lvl = parseInt(out.trim());
        if (!isNaN(lvl) && lvl >= 0 && lvl <= 100) return lvl;

        return null;
    } catch (e) {
        return null;
    }
}

function getBatteryChipHtml(level, isLoading) {
    if (isLoading) {
        return `<span class="tag"><span class="material-symbols-rounded" style="font-size:14px;">battery_unknown</span> ...</span>`;
    }
    if (level === null || level === undefined) {
        return `<span class="tag"><span class="material-symbols-rounded" style="font-size:14px;">battery_unknown</span> -</span>`;
    }
    let icon = 'battery_full';
    let cls = 'tag tag-success';
    if (level <= 20) { icon = 'battery_alert'; cls = 'tag tag-danger'; }
    else if (level <= 50) { icon = 'battery_3_bar'; cls = 'tag tag-warn'; }
    else if (level <= 80) { icon = 'battery_5_bar'; cls = 'tag'; }
    return `<span class="${cls}"><span class="material-symbols-rounded" style="font-size:14px;">${icon}</span> ${level}%</span>`;
}

async function loadDevices(showLoading = true) {
    if (showLoading) renderSkeleton();
    try {
        const res = await fetch(`${API_BASE}/api/devices`, { headers: getHeaders() });
        if (!res.ok) throw new Error("Failed to load devices");
        const data = await res.json();
        currentDevices = data.devices || [];

        const online = currentDevices.filter(d => d.status === 'online').length;

        document.getElementById('stat-total').textContent = currentDevices.length;
        document.getElementById('stat-online').textContent = online;
        document.getElementById('stat-offline').textContent = currentDevices.length - online;

        const badgeEl = document.getElementById('badge-device-count');
        if (badgeEl) badgeEl.textContent = currentDevices.length;

        document.getElementById('subtitle').textContent = currentDevices.length === 0
            ? 'No devices connected yet'
            : `${online} active device${online !== 1 ? 's' : ''} online`;

        document.getElementById('last-update').textContent =
            'Sync ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        const listEl = document.getElementById('device-list');
        listEl.innerHTML = '';

        if (currentDevices.length === 0) {
            listEl.innerHTML = `<div class="empty-state">
                <span class="material-symbols-rounded">devices_other</span>
                <p>No target devices linked yet.</p>
            </div>`;
            return;
        }

        currentDevices.forEach(device => {
            const isOnline = device.status === 'online';
            const displayName = getDisplayName(device);
            const brand = getBrandInfo(displayName);
            const sourceInfo = getSourceInfo(device.source);
            const lastSeen = getRelativeTime(device.last_seen);

            const card = document.createElement('div');
            card.className = 'device-card';

            let batteryHtml;
            const cached = batteryCache[device.device_id];
            if (cached && (Date.now() - cached.time < 300000)) {
                batteryHtml = getBatteryChipHtml(cached.level, false);
            } else if (isOnline) {
                batteryHtml = getBatteryChipHtml(null, true);
            } else {
                batteryHtml = getBatteryChipHtml(null, false);
            }

            card.innerHTML = `
                <div class="device-avatar brand-avatar" style="background: ${brand.color}22; color: ${brand.color}; border: 1.5px solid ${brand.color}44;">
                    <span style="font-weight: 800;">${brand.initial}</span>
                </div>
                <div class="device-info">
                    <div class="device-name-row">
                        <h3>${escapeHtml(displayName)}</h3>
                        ${isOnline ? '<span class="live-dot"></span>' : ''}
                    </div>
                    <div class="device-meta">
                        <span class="status-dot ${device.status}"></span>
                        <span style="color: ${isOnline ? 'var(--success)' : 'var(--danger)'}; font-weight: 600;">${isOnline ? 'Online' : 'Offline'}</span>
                        ${isOnline && lastSeen ? `<span class="meta-sep">·</span><span class="muted-small">${lastSeen}</span>` : ''}
                    </div>
                    ${isOnline ? `
                    <div class="device-tags">
                        <span id="battery-${device.device_id}">${batteryHtml}</span>
                        <span class="tag"><span class="material-symbols-rounded" style="font-size:14px;">${sourceInfo.icon}</span> ${sourceInfo.label}</span>
                    </div>
                    ` : ''}
                </div>
                <div class="card-actions">
                    <button class="btn-icon primary" data-action="view" title="View" ${!isOnline ? 'disabled style="opacity:0.4"' : ''}>
                        <span class="material-symbols-rounded">play_arrow</span>
                    </button>
                    <button class="btn-icon danger" data-action="delete" title="Delete">
                        <span class="material-symbols-rounded">delete</span>
                    </button>
                </div>`;

            if (isOnline && (!cached || Date.now() - cached.time >= 300000)) {
                fetchDeviceBattery(device.device_id).then(level => {
                    const batEl = document.getElementById(`battery-${device.device_id}`);
                    if (batEl) {
                        if (level !== null) {
                            batEl.innerHTML = getBatteryChipHtml(level, false);
                            batteryCache[device.device_id] = { level: level, time: Date.now() };
                            localStorage.setItem('vynora_battery', JSON.stringify(batteryCache));
                        } else {
                            batEl.innerHTML = getBatteryChipHtml(null, false);
                        }
                    }
                });
            }

            card.onclick = (e) => {
                if (e.target.closest('[data-action="delete"]')) return;
                if (!isOnline) { toast('Device is offline.', 'error'); return; }

                document.getElementById('detail-name').textContent = displayName;
                document.getElementById('detail-avatar').textContent = brand.initial;
                document.getElementById('detail-avatar').style.background = `${brand.color}22`;
                document.getElementById('detail-avatar').style.color = brand.color;
                document.getElementById('detail-avatar').style.borderColor = `${brand.color}44`;

                currentDeviceId = device.device_id;
                currentSource = device.source || 'screen';

                document.getElementById('detail-sheet').classList.remove('hidden');
                document.body.style.overflow = 'hidden';
                try { tg.HapticFeedback.impactOccurred('light'); } catch(e){}
            };

            card.querySelector('[data-action="delete"]').onclick = (e) => {
                e.stopPropagation();
                if (confirm('Remove this target device?')) {
                    fetch(`${API_BASE}/api/devices/delete`, {
                        method: 'POST', headers: getHeaders(), body: JSON.stringify({ device_id: device.device_id })
                    }).then(res => {
                        if (res.ok) {
                            toast('Device removed', 'success');
                            delete batteryCache[device.device_id];
                            localStorage.setItem('vynora_battery', JSON.stringify(batteryCache));
                            loadDevices();
                        }
                        else toast('Failed to remove', 'error');
                    });
                }
            };

            listEl.appendChild(card);
        });
    } catch (err) {
        toast(err.message, 'error');
    }
}

// ==========================================
// RENAME DEVICE
// ==========================================
window.renameCurrentDevice = function() {
    const device = currentDevices.find(d => d.device_id === currentDeviceId);
    if (!device) return;

    const currentDisplay = getDisplayName(device);
    const hardwareName = device.device_name || '';

    const newName = prompt(
        `Enter a custom name for this device.\n\nHardware name: ${hardwareName}\n\nLeave empty to reset to hardware name.`,
        device.custom_name || ''
    );

    if (newName === null) return; // cancelled

    const trimmed = newName.trim();

    fetch(`${API_BASE}/api/devices/rename`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
            device_id: currentDeviceId,
            custom_name: trimmed || null
        })
    }).then(res => res.json()).then(data => {
        if (data.status === 'success') {
            const finalName = data.custom_name || data.device_name || 'Device';
            document.getElementById('detail-name').textContent = finalName;
            toast('Name updated', 'success');
            loadDevices(false);
        } else {
            toast('Failed to rename', 'error');
        }
    }).catch(() => toast('Network error', 'error'));
};

// ==========================================
// SILENT COMMAND
// ==========================================
async function sendSilentCommand(deviceId, cmd) {
    try {
        await fetch(`${API_BASE}/api/terminal/send`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, action: "shell", payload: { command: cmd } })
        });
        const res = await fetch(`${API_BASE}/api/terminal/result/${deviceId}?timeout=8`);
        const data = await res.json();
        if (data.status === 'success') return data.output;
        return data.output || 'Error';
    } catch (e) {
        return 'Timeout';
    }
}

// ==========================================
// ACTIVITY LOG
// ==========================================
function logActivity(title, desc, type = 'primary') {
    let logs = JSON.parse(localStorage.getItem('vynora_logs') || '[]');
    const time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    logs.unshift({ title, desc, type, time });
    if (logs.length > 30) logs = logs.slice(0, 30);

    localStorage.setItem('vynora_logs', JSON.stringify(logs));
    renderLogs();
}

function renderLogs() {
    const list = document.getElementById('activity-list');
    const logs = JSON.parse(localStorage.getItem('vynora_logs') || '[]');

    if (logs.length === 0) {
        list.innerHTML = `<div class="empty-state">
            <span class="material-symbols-rounded">history</span>
            <p>No activity recorded yet.</p>
        </div>`;
        return;
    }

    list.innerHTML = logs.map(log => `
        <div class="activity-item">
            <div class="act-icon ${log.type}"><span class="material-symbols-rounded">terminal</span></div>
            <div class="act-info">
                <h4>${escapeHtml(log.title)}</h4>
                <p>${escapeHtml(log.desc)}</p>
            </div>
            <span class="act-time">${log.time}</span>
        </div>
    `).join('');
}

function clearLogs() {
    localStorage.removeItem('vynora_logs');
    renderLogs();
    toast('Log cleared', 'success');
}

// ==========================================
// TERMINAL
// ==========================================
document.getElementById('btn-adb-shell').onclick = () => {
    document.getElementById('detail-sheet').classList.add('hidden');
    document.getElementById('terminal-modal').classList.remove('hidden');
    document.getElementById('terminal-output').innerHTML = '<div class="term-line">Vynora Shell v1.0 (Type a command below)</div>';
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
        document.getElementById('term-input').focus();
        document.getElementById('terminal-output').scrollTop = document.getElementById('terminal-output').scrollHeight;
    }, 300);
};

document.getElementById('btn-close-terminal').onclick = () => {
    document.getElementById('terminal-modal').classList.add('hidden');
    document.body.style.overflow = '';
};

window.handleTerminalEnter = (e) => {
    if (e.key === 'Enter') executeTerminal();
};

document.getElementById('btn-send-cmd').onclick = executeTerminal;

window.runShellCmd = (cmd) => {
    document.getElementById('term-input').value = cmd;
    executeTerminal();
};

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
        const termOut = document.getElementById('terminal-output');
        const ftOut = document.getElementById('ft-output');
        if (termOut) termOut.scrollTop = termOut.scrollHeight;
        if (ftOut) ftOut.scrollTop = ftOut.scrollHeight;
    });
}

async function executeTerminal() {
    const input = document.getElementById('term-input');
    const btnSend = document.getElementById('btn-send-cmd');
    const cmd = input.value.trim();
    if (!cmd) return;

    input.disabled = true;
    btnSend.disabled = true;

    const out = document.getElementById('terminal-output');
    out.innerHTML += `<div class="term-line"><span class="term-prompt">$</span> ${escapeHtml(cmd)}</div>`;
    out.innerHTML += `<div class="term-line term-muted" id="loading-cmd">Executing...</div>`;
    out.scrollTop = out.scrollHeight;
    input.value = '';

    logActivity('ADB Terminal', cmd, 'primary');

    try {
        await fetch(`${API_BASE}/api/terminal/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                device_id: currentDeviceId,
                action: "shell",
                payload: { command: cmd }
            })
        });

        const res = await fetch(`${API_BASE}/api/terminal/result/${currentDeviceId}?timeout=10`);
        const data = await res.json();

        if (document.getElementById('loading-cmd')) document.getElementById('loading-cmd').remove();

        if (data.status === 'success') {
            let cleanOutput = data.output.replace(/^Error:\s*/, '').replace(/\r/g, '');
            if (!cleanOutput || cleanOutput.trim() === "") {
                cleanOutput = "Command executed, but no data was returned.";
            }
            out.innerHTML += `<div class="term-line">${escapeHtml(cleanOutput)}</div>`;
        } else {
            let errorMsg = data.output.replace(/\r/g, '');
            if (!errorMsg.startsWith("Error") && !errorMsg.startsWith("Failed")) {
                errorMsg = "Error: " + errorMsg;
            }
            out.innerHTML += `<div class="term-line term-error">${escapeHtml(errorMsg)}</div>`;
        }
    } catch (e) {
        if (document.getElementById('loading-cmd')) document.getElementById('loading-cmd').remove();
        out.innerHTML += `<div class="term-line term-error">Failed to connect to server.</div>`;
    } finally {
        input.disabled = false;
        btnSend.disabled = false;
        input.focus();
        out.scrollTop = out.scrollHeight;
    }
}

window.openHideWarning = function() {
    document.getElementById('detail-sheet').classList.add('hidden');
    document.getElementById('hide-warning-modal').classList.remove('hidden');
};

window.closeHideWarning = function() {
    document.getElementById('hide-warning-modal').classList.add('hidden');
};

window.confirmHideApp = function() {
    closeHideWarning();
    document.getElementById('detail-sheet').classList.add('hidden');
    document.getElementById('terminal-modal').classList.remove('hidden');
    document.getElementById('terminal-output').innerHTML = '<div class="term-line">Vynora Shell v1.0 (Type a command below)</div>';
    runShellCmd('hide_app');
};

document.getElementById('btn-transfer-file').onclick = () => {
    document.getElementById('detail-sheet').classList.add('hidden');
    document.getElementById('transfer-modal').classList.remove('hidden');
};

document.getElementById('btn-cancel-transfer').onclick = () => {
    document.getElementById('transfer-modal').classList.add('hidden');
};

document.getElementById('btn-pick-file').onclick = () => {
    document.getElementById('file-input').click();
};

window.handleFileUpload = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    toast('Reading file...', 'info');
    const reader = new FileReader();
    reader.onload = async function() {
        const base64Data = reader.result.split(',')[1];
        toast('Sending file to target device...', 'info');
        logActivity('File Transfer', file.name, 'success');
        document.getElementById('transfer-modal').classList.add('hidden');
        try {
            await fetch(`${API_BASE}/api/terminal/send`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    device_id: currentDeviceId,
                    action: "transfer_file",
                    payload: { filename: file.name, data: base64Data }
                })
            });
            toast('File sent to target device!', 'success');
        } catch(e) {
            toast('Failed to send file', 'error');
        }
    };
    reader.readAsDataURL(file);
};

// ==========================================
// AUDIO PROCESSING — GENTLE SETTINGS
// ==========================================
function setupAudioProcessing(stream) {
    stopAudioProcessing();
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return 'error';

        audioCtx = new Ctx();
        const source = audioCtx.createMediaStreamSource(stream);

        // High-pass: buang gemuruh < 85 Hz
        const highpass = audioCtx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 85;
        highpass.Q.value = 0.7;

        // Low-pass: buang hiss > 7.5 kHz
        const lowpass = audioCtx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 7500;
        lowpass.Q.value = 0.7;

        // Compressor: GENTLE (kurangi efek pumping/terulang)
        const compressor = audioCtx.createDynamicsCompressor();
        compressor.threshold.value = -20;   // was -32 (too aggressive)
        compressor.knee.value = 24;
        compressor.ratio.value = 4;         // was 12 (way too aggressive)
        compressor.attack.value = 0.01;     // 10ms (was 3ms)
        compressor.release.value = 0.35;    // 350ms (was 250ms)

        // Master gain: modest boost
        const gain = audioCtx.createGain();
        gain.gain.value = 1.15;             // was 1.3

        source.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(compressor);
        compressor.connect(gain);
        gain.connect(audioCtx.destination);

        audioNodes = { source, highpass, lowpass, compressor, gain };

        if (audioCtx.state === 'suspended') {
            console.log('AudioContext suspended — needs user gesture');
            return 'suspended';
        }

        console.log('Audio processing active (gentle)');
        return 'active';
    } catch (e) {
        console.error('Audio processing setup failed:', e);
        stopAudioProcessing();
        return 'error';
    }
}

function stopAudioProcessing() {
    try {
        if (audioNodes) {
            try { audioNodes.source?.disconnect(); } catch(e){}
            try { audioNodes.highpass?.disconnect(); } catch(e){}
            try { audioNodes.lowpass?.disconnect(); } catch(e){}
            try { audioNodes.compressor?.disconnect(); } catch(e){}
            try { audioNodes.gain?.disconnect(); } catch(e){}
        }
        if (audioCtx && audioCtx.state !== 'closed') audioCtx.close();
    } catch(e) {}
    audioCtx = null;
    audioNodes = null;
}

function resumeAudioContext() {
    if (audioCtx && audioCtx.state === 'suspended') {
        return audioCtx.resume().then(() => true).catch(() => false);
    }
    return Promise.resolve(true);
}

function setAudioMuted(muted) {
    if (audioNodes?.gain) {
        audioNodes.gain.gain.value = muted ? 0 : 1.15;
        return true;
    }
    return false;
}

function isAudioMuted() {
    return audioNodes?.gain ? audioNodes.gain.gain.value < 0.01 : false;
}

// ==========================================
// AUDIO UNLOCK + TOGGLE
// ==========================================
function showAudioUnlockOverlay() {
    const existing = document.getElementById('audio-unlock-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'audio-unlock-overlay';
    overlay.className = 'audio-unlock-overlay';
    overlay.innerHTML = `
        <div class="audio-unlock-content">
            <span class="material-symbols-rounded">volume_up</span>
            <h3>Tap to Enable Audio</h3>
            <p>Browser blocked autoplay. Tap anywhere to enable sound.</p>
        </div>
    `;
    overlay.onclick = async () => {
        const resumed = await resumeAudioContext();
        if (resumed && audioCtx && audioCtx.state === 'running') {
            overlay.remove();
            const icon = document.getElementById('audio-icon');
            if (icon) icon.textContent = 'volume_up';
            toast('Audio enabled', 'success');
            return;
        }
        const audioEl = document.getElementById('remote-audio');
        if (audioEl && audioEl.srcObject) {
            audioEl.muted = false;
            audioEl.volume = 1.0;
            audioEl.play().then(() => {
                overlay.remove();
                toast('Audio enabled', 'success');
            }).catch(() => toast('Still blocked. Check browser permissions.', 'error'));
        } else {
            overlay.remove();
        }
    };
    document.body.appendChild(overlay);
}

document.getElementById('btn-audio-toggle').onclick = () => {
    const icon = document.getElementById('audio-icon');
    if (audioNodes?.gain) {
        const muted = isAudioMuted();
        setAudioMuted(!muted);
        if (icon) icon.textContent = !muted ? 'volume_off' : 'volume_up';
        toast(!muted ? 'Audio muted' : 'Audio enabled', 'info');
        try { tg.HapticFeedback.impactOccurred('light'); } catch(e){}
        return;
    }
    const audioEl = document.getElementById('remote-audio');
    if (audioEl && audioEl.srcObject) {
        audioEl.muted = !audioEl.muted;
        if (icon) icon.textContent = audioEl.muted ? 'volume_off' : 'volume_up';
        toast(audioEl.muted ? 'Audio muted' : 'Audio enabled', 'info');
        try { tg.HapticFeedback.impactOccurred('light'); } catch(e){}
        return;
    }
    toast('No active audio', 'info');
};

window.muteChildAudio = async function(mute) {
    if (!currentDeviceId) {
        toast('No device selected', 'error');
        return;
    }
    const cmd = mute ? 'mute_audio' : 'unmute_audio';
    try {
        await fetch(`${API_BASE}/api/signaling/command/${currentDeviceId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ command: cmd })
        });
        toast(mute ? 'Child microphone disabled' : 'Child microphone enabled', 'success');
        logActivity('Audio Control', mute ? 'Disabled child mic' : 'Enabled child mic', 'primary');
    } catch (e) {
        toast('Failed to send audio command', 'error');
    }
};

// ==========================================
// WEBRTC VIEWER
// ==========================================
document.getElementById('btn-kontrol-layar').onclick = () => {
    document.getElementById('detail-sheet').classList.add('hidden');
    const device = currentDevices.find(d => d.device_id === currentDeviceId);
    startViewing(currentDeviceId, device ? getDisplayName(device) : 'Device', false, currentSource);
};

function setActiveSourceButton(source) {
    document.querySelectorAll('.source-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.source === source);
    });
}

async function startViewing(deviceId, name, skipReset = false, initialSource = 'screen') {
    stopViewing(true);
    currentDeviceId = deviceId;
    currentSource = initialSource || 'screen';
    setActiveSourceButton(currentSource);

    document.getElementById('viewer-title').textContent = name.toUpperCase() || 'LIVE VIEWER';
    document.getElementById('viewer-view').classList.remove('hidden');
    document.getElementById('bottom-nav').classList.add('hidden');

    const audioIcon = document.getElementById('audio-icon');
    if (audioIcon) audioIcon.textContent = 'volume_up';

    logActivity('Live Viewer', `Starting ${initialSource} stream`, 'success');

    const loader = document.getElementById('video-loader');
    loader.style.display = 'flex';
    const loaderText = loader.querySelector('span');
    loaderText.textContent = skipReset ? 'Connecting...' : 'Preparing session...';

    const videoEl = document.getElementById('remote-video');
    videoEl.srcObject = null;
    videoEl.muted = true;

    const audioEl = document.getElementById('remote-audio');
    if (audioEl) {
        audioEl.srcObject = null;
        audioEl.muted = false;
        audioEl.volume = 1.0;
    }

    let videoTrackReceived = false;
    const thisSession = { closed: false };

    watchdogTimer = setTimeout(() => {
        if (!videoTrackReceived && peerConnection && !thisSession.closed) {
            toast('Connection is slow. Try toggling Wi-Fi/Data.', 'error');
            stopViewing();
        }
        watchdogTimer = null;
    }, 10000);

    try {
        if (!skipReset) {
            await fetch(`${API_BASE}/api/signaling/reset/${deviceId}`, { method: 'POST' });
        }

        let offerData = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            loaderText.textContent = attempt === 0 ? 'Connecting...' : `Connecting (${attempt + 1}/3)...`;
            try {
                const offerRes = await fetch(`${API_BASE}/api/signaling/offer?device_id=${deviceId}&timeout=8`);
                if (offerRes.ok) {
                    offerData = await offerRes.json();
                    break;
                }
            } catch (e) { }
        }

        if (!offerData) throw new Error("Target device is not responding.");

        loaderText.textContent = 'Receiving stream...';

        peerConnection = new RTCPeerConnection({
            iceServers: [
                { urls: "stun:stun.l.google.com:19302" },
                { urls: "stun:stun1.l.google.com:19302" },
                { urls: "stun:stun2.l.google.com:19302" },
                { urls: "stun:stun3.l.google.com:19302" },
                { urls: "stun:stun4.l.google.com:19302" },
                { urls: "turn:global.relay.metered.ca:80", username: "49e044d156579e73db8bc010", credential: "n6/eFZoSEq6DWzEV" },
                { urls: "turn:global.relay.metered.ca:443", username: "49e044d156579e73db8bc010", credential: "n6/eFZoSEq6DWzEV" }
            ],
            rtcpMuxPolicy: "require", bundlePolicy: "max-bundle"
        });

        peerConnection.ontrack = (event) => {
            const stream = event.streams[0];
            const track = event.track;
            const kind = track.kind;

            console.log(`ontrack: kind=${kind}, id=${track.id}, muted=${track.muted}`);

            if (kind === 'video') {
                videoTrackReceived = true;
                if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }

                videoEl.srcObject = stream;
                videoEl.muted = true;
                videoEl.play().then(() => {
                    loader.style.display = 'none';
                }).catch(e => console.log("Video play blocked:", e));

                const s = track.getSettings();
                const c = document.getElementById('video-container');
                c.classList.remove('portrait', 'landscape');
                c.classList.add((s.width || 0) >= (s.height || 0) ? 'landscape' : 'portrait');

            } else if (kind === 'audio') {
                const audioStream = new MediaStream([track]);
                const result = setupAudioProcessing(audioStream);

                if (result === 'active') {
                    console.log('Audio path: Web Audio processing (gentle)');
                    if (audioIcon) audioIcon.textContent = 'volume_up';
                    logActivity('Audio', 'Audio connected', 'success');
                } else if (result === 'suspended') {
                    console.log('Audio path: Web Audio setup, needs user gesture');
                    showAudioUnlockOverlay();
                } else {
                    console.log('Audio path: <audio> element fallback');
                    if (audioEl) {
                        audioEl.srcObject = audioStream;
                        audioEl.muted = false;
                        audioEl.volume = 1.0;
                        audioEl.play().then(() => {
                            if (audioIcon) audioIcon.textContent = 'volume_up';
                            logActivity('Audio', 'Audio connected (basic)', 'success');
                        }).catch(e => {
                            console.log('Audio autoplay blocked:', e);
                            showAudioUnlockOverlay();
                        });
                    }
                }

                track.onmute = () => {
                    console.log('Audio track muted (remote)');
                    if (audioIcon) audioIcon.textContent = 'volume_off';
                };
                track.onunmute = () => {
                    console.log('Audio track unmuted (remote)');
                    if (audioIcon) audioIcon.textContent = 'volume_up';
                    resumeAudioContext();
                };
            }
        };

        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                fetch(`${API_BASE}/api/signaling/ice`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ device_id: deviceId, candidate: event.candidate, role: 'parent' })
                });
            }
        };

        peerConnection.oniceconnectionstatechange = () => {
            if (!videoTrackReceived && loader.style.display !== 'none') {
                loaderText.textContent = `Status: ${peerConnection?.iceConnectionState}...`;
            }
            if (peerConnection?.iceConnectionState === 'failed') {
                if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
                loader.style.display = 'none';
                toast('P2P connection failed. Network may block TURN.', 'error');
                stopViewing();
            }
        };

        await peerConnection.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerData.sdp }));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        const ansRes = await fetch(`${API_BASE}/api/signaling/answer`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, sdp: answer.sdp })
        });
        if (!ansRes.ok) throw new Error("Failed to send answer");

        startIcePolling(deviceId);
    } catch (err) {
        thisSession.closed = true;
        if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
        toast(err.message, 'error');
        stopViewing();
    }
}

function startIcePolling(deviceId) {
    if (icePollTimer) { clearTimeout(icePollTimer); icePollTimer = null; }
    if (iceSlowdownTimer) { clearTimeout(iceSlowdownTimer); iceSlowdownTimer = null; }

    let fast = true;
    const pollLoop = async () => {
        if (!peerConnection || peerConnection.connectionState === "closed") return;
        try {
            const res = await fetch(`${API_BASE}/api/signaling/ice/${deviceId}?role=parent&timeout=2`);
            if (res.ok) {
                const data = await res.json();
                if (peerConnection && peerConnection.connectionState !== "closed") {
                    data.candidates.forEach(c =>
                        peerConnection.addIceCandidate(new RTCIceCandidate(c)).catch(() => {})
                    );
                }
            }
        } catch { }
        if (peerConnection && peerConnection.connectionState !== "closed") {
            icePollTimer = setTimeout(pollLoop, fast ? 200 : 2000);
        }
    };
    icePollTimer = setTimeout(pollLoop, 200);
    iceSlowdownTimer = setTimeout(() => { fast = false; iceSlowdownTimer = null; }, 15000);
}

function stopViewing(silent = false) {
    if (icePollTimer) { clearTimeout(icePollTimer); icePollTimer = null; }
    if (iceSlowdownTimer) { clearTimeout(iceSlowdownTimer); iceSlowdownTimer = null; }
    if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
    if (peerConnection) { peerConnection.close(); peerConnection = null; }

    stopAudioProcessing();

    const videoEl = document.getElementById('remote-video');
    if (videoEl) { videoEl.pause(); videoEl.srcObject = null; }

    const audioEl = document.getElementById('remote-audio');
    if (audioEl) { audioEl.pause(); audioEl.srcObject = null; }

    const overlay = document.getElementById('audio-unlock-overlay');
    if (overlay) overlay.remove();
    const audioIcon = document.getElementById('audio-icon');
    if (audioIcon) audioIcon.textContent = 'volume_up';

    document.getElementById('viewer-view').classList.add('hidden');
    document.getElementById('bottom-nav').classList.remove('hidden');
    document.getElementById('floating-term').classList.add('hidden');
    document.body.style.overflow = '';

    if (!silent) {
        logActivity('Live Viewer', 'Session ended', 'danger');
        loadDevices(false);
    }
}

async function switchSource(mode) {
    if (!currentDeviceId || switching) return;
    if (mode === currentSource) return;

    const devId = currentDeviceId;
    const name = document.getElementById('viewer-title').textContent;
    const label = mode === 'screen' ? 'Screen' : mode === 'camera_front' ? 'Front Camera' : 'Back Camera';
    const previousSource = currentSource;

    switching = true;
    document.querySelectorAll('.source-btn').forEach(b => b.disabled = true);
    try {
        setActiveSourceButton(mode);
        currentSource = mode;
        const loader = document.getElementById('video-loader');
        loader.style.display = 'flex';
        loader.querySelector('span').textContent = `Switching to ${label}...`;

        await fetch(`${API_BASE}/api/signaling/command/${devId}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: mode })
        });
        await new Promise(r => setTimeout(r, 1400));
        stopViewing(true);
        await startViewing(devId, name, true, mode);
    } catch (e) {
        currentSource = previousSource;
        setActiveSourceButton(previousSource);
        toast('Failed to switch source', 'error');
    } finally {
        document.querySelectorAll('.source-btn').forEach(b => b.disabled = false);
        switching = false;
    }
}

document.querySelectorAll('.source-btn').forEach(btn => {
    btn.onclick = () => switchSource(btn.dataset.source);
});

document.getElementById('btn-back').onclick = () => stopViewing();
document.getElementById('btn-stop').onclick = () => stopViewing();
document.getElementById('btn-refresh').onclick = () => { loadDevices(); try { tg.HapticFeedback.impactOccurred('light'); } catch (e) {} };
document.getElementById('btn-pair-new').onclick = () => tg.close();

// ==========================================
// FLOATING TERMINAL
// ==========================================
const fabAdb = document.getElementById('btn-floating-adb');
const floatingTerm = document.getElementById('floating-term');
const btnCloseFt = document.getElementById('btn-close-ft');
const ftInput = document.getElementById('ft-input');
const btnFtSend = document.getElementById('btn-ft-send');
const ftOutput = document.getElementById('ft-output');

fabAdb.onclick = () => {
    floatingTerm.classList.toggle('hidden');
    if (!floatingTerm.classList.contains('hidden')) {
        floatingTerm.style.transform = '';
        floatingTerm.style.bottom = '150px';
        floatingTerm.style.left = '5%';
        ftInput.focus();
        try { tg.HapticFeedback.impactOccurred('medium'); } catch(e){}
    }
};

btnCloseFt.onclick = () => {
    floatingTerm.classList.add('hidden');
    document.body.style.overflow = '';
};

ftInput.addEventListener('focus', () => {
    document.body.style.overflow = 'hidden';
    if (window.visualViewport) {
        const viewportHeight = window.visualViewport.height;
        const termRect = floatingTerm.getBoundingClientRect();
        if (termRect.bottom > viewportHeight) {
            const offset = termRect.bottom - viewportHeight + 20;
            const transformMatrix = new DOMMatrixReadOnly(window.getComputedStyle(floatingTerm).transform);
            let newY = transformMatrix.m42 - offset;
            if (transformMatrix.m42 === 0) {
                floatingTerm.style.bottom = `calc(150px + ${offset}px)`;
            } else {
                if (newY < 10) newY = 10;
                floatingTerm.style.transform = `translate3d(${transformMatrix.m41}px, ${newY}px, 0)`;
            }
        }
    }
});

async function executeFloatingTerminal() {
    const cmd = ftInput.value.trim();
    if (!cmd) return;

    ftInput.disabled = true;
    btnFtSend.disabled = true;

    ftOutput.innerHTML += `<div class="term-line"><span class="term-prompt">$</span> ${escapeHtml(cmd)}</div>`;
    ftOutput.innerHTML += `<div class="term-line term-muted" id="ft-loading">Executing...</div>`;
    ftOutput.scrollTop = ftOutput.scrollHeight;
    ftInput.value = '';

    logActivity('Floating Shell', cmd, 'primary');

    try {
        await fetch(`${API_BASE}/api/terminal/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                device_id: currentDeviceId,
                action: "shell",
                payload: { command: cmd }
            })
        });

        const res = await fetch(`${API_BASE}/api/terminal/result/${currentDeviceId}?timeout=10`);
        const data = await res.json();

        if (document.getElementById('ft-loading')) document.getElementById('ft-loading').remove();

        if (data.status === 'success') {
            let cleanOutput = data.output.replace(/^Error:\s*/, '').replace(/\r/g, '');
            if (!cleanOutput || cleanOutput.trim() === "") {
                cleanOutput = "Success, no output.";
            }
            ftOutput.innerHTML += `<div class="term-line">${escapeHtml(cleanOutput)}</div>`;
        } else {
            let errorMsg = data.output.replace(/\r/g, '');
            if (!errorMsg.startsWith("Error") && !errorMsg.startsWith("Failed")) {
                errorMsg = "Error: " + errorMsg;
            }
            ftOutput.innerHTML += `<div class="term-line term-error">${escapeHtml(errorMsg)}</div>`;
        }
    } catch (e) {
        if (document.getElementById('ft-loading')) document.getElementById('ft-loading').remove();
        ftOutput.innerHTML += `<div class="term-line term-error">Failed to connect to server.</div>`;
    } finally {
        ftInput.disabled = false;
        btnFtSend.disabled = false;
        ftInput.focus();
        ftOutput.scrollTop = ftOutput.scrollHeight;
    }
}

ftInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') executeFloatingTerminal();
});
btnFtSend.onclick = executeFloatingTerminal;

// ==========================================
// DRAG & DROP
// ==========================================
let isDragging = false;
let startX = 0, startY = 0;
let initialTranslateX = 0, initialTranslateY = 0;

const dragHandle = document.getElementById('ft-drag-handle');

dragHandle.addEventListener("pointerdown", dragStart, { passive: false });
document.addEventListener("pointermove", drag, { passive: false });
document.addEventListener("pointerup", dragEnd);

function dragStart(e) {
    if (e.target.closest('#btn-close-ft')) return;
    if (floatingTerm.style.transform === "") {
        const rect = floatingTerm.getBoundingClientRect();
        floatingTerm.style.left = "0px";
        floatingTerm.style.top = "0px";
        floatingTerm.style.bottom = "auto";
        initialTranslateX = rect.left;
        initialTranslateY = rect.top;
        floatingTerm.style.transform = `translate3d(${initialTranslateX}px, ${initialTranslateY}px, 0)`;
    } else {
        const transformMatrix = new DOMMatrixReadOnly(window.getComputedStyle(floatingTerm).transform);
        initialTranslateX = transformMatrix.m41;
        initialTranslateY = transformMatrix.m42;
    }
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    document.body.style.userSelect = 'none';
    dragHandle.setPointerCapture(e.pointerId);
}

function drag(e) {
    if (!isDragging) return;
    e.preventDefault();
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    let newX = initialTranslateX + dx;
    let newY = initialTranslateY + dy;
    const maxX = window.innerWidth - floatingTerm.offsetWidth - 10;
    const maxY = (window.visualViewport ? window.visualViewport.height : window.innerHeight) - floatingTerm.offsetHeight - 10;
    newX = Math.max(10, Math.min(newX, maxX));
    newY = Math.max(10, Math.min(newY, maxY));
    floatingTerm.style.transform = `translate3d(${newX}px, ${newY}px, 0)`;
}

function dragEnd(e) {
    if (isDragging) {
        isDragging = false;
        document.body.style.userSelect = '';
        if (e.pointerId !== undefined) {
            dragHandle.releasePointerCapture(e.pointerId);
        }
    }
}

// ==========================================
// INIT
// ==========================================
initProfile();
renderLogs();
loadDevices();

setInterval(() => {
    const viewerHidden = document.getElementById('viewer-view').classList.contains('hidden');
    const sheetHidden = document.getElementById('detail-sheet').classList.contains('hidden');
    const termHidden = document.getElementById('terminal-modal').classList.contains('hidden');
    if (viewerHidden && sheetHidden && termHidden) loadDevices(false);
}, 15000);
