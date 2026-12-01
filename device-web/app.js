const API_BASE = "https://vynora-shadow.vercel.app";
let pairingToken = null;
let deviceId = null;
let peerConnection = null;
let localStream = null;
let icePollInterval = null;
let answerPollTimer = null;
let resetPollInterval = null;
let commandPollInterval = null;
let pingInterval = null;

const states = {
    loading: document.getElementById('state-loading'),
    pairing: document.getElementById('state-pairing'),
    dashboard: document.getElementById('state-dashboard'),
    error: document.getElementById('state-error')
};
const parentNameEl = document.getElementById('parent-identity');
const errorMsgEl = document.getElementById('error-message');
const btnApprove = document.getElementById('btn-approve');
const btnShareScreen = document.getElementById('btn-share-screen');
const btnShareCamFront = document.getElementById('btn-share-cam-front');
const btnShareCamBack = document.getElementById('btn-share-cam-back');
const btnStopShare = document.getElementById('btn-stop-share');
const sharingControls = document.getElementById('sharing-controls');
const sharingIndicator = document.getElementById('sharing-indicator');
const statusBadge = document.getElementById('connection-status');

function showState(stateName) {
    Object.values(states).forEach(s => s.classList.remove('active'));
    states[stateName].classList.add('active');
}

async function updateStatus(status) {
    if (!deviceId) return;
    try {
        await fetch(`${API_BASE}/api/devices/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, status: status })
        });
    } catch (e) { console.log("Gagal update status", e); }
}

window.addEventListener('beforeunload', () => {
    if (localStream) updateStatus('offline');
});

window.onload = async () => {
    // Kompatibilitas browser
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
        const warn = document.getElementById('compat-warning');
        if (warn) warn.style.display = 'block';
    }

    const urlParams = new URLSearchParams(window.location.search);
    pairingToken = urlParams.get('token');

    if (!pairingToken) {
        errorMsgEl.innerText = "Token tidak ditemukan di URL.";
        showState('error');
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/api/pair/validate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: pairingToken })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Token tidak valid");

        parentNameEl.innerText = `Orang Tua (ID: ${data.parent_id})`;
        showState('pairing');
    } catch (err) {
        errorMsgEl.innerText = err.message;
        showState('error');
    }
};

btnApprove.onclick = async () => {
    showState('loading');
    try {
        const deviceInfo = {
            name: navigator.userAgent.includes("Android") ? "Android Device" : "Unknown Device",
            browser: navigator.userAgent
        };
        const res = await fetch(`${API_BASE}/api/pair/confirm?token=${pairingToken}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(deviceInfo)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Gagal melakukan pairing");

        deviceId = data.device_id;
        showState('dashboard');

        startHeartbeat();
        startResetPolling();
        startCommandPolling();
    } catch (err) {
        errorMsgEl.innerText = err.message;
        showState('error');
    }
};

function startHeartbeat() {
    if (pingInterval) clearInterval(pingInterval);
    pingInterval = setInterval(async () => {
        if (!deviceId) return;
        try {
            await fetch(`${API_BASE}/api/devices/ping`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ device_id: deviceId, status: 'online' })
            });
        } catch (e) { /* ignore */ }
    }, 30000);
}

function startCommandPolling() {
    if (commandPollInterval) clearInterval(commandPollInterval);
    commandPollInterval = setInterval(async () => {
       
