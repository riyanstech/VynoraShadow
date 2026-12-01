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
        if (!deviceId) return;
        try {
            const res = await fetch(`${API_BASE}/api/signaling/command/${deviceId}`);
            if (res.ok) {
                const data = await res.json();
                if (data.command) {
                    console.log("Perintah diterima:", data.command);
                    if (data.command === 'screen') startSharing('screen');
                    else if (data.command === 'camera_front') startSharing('cam_front');
                    else if (data.command === 'camera_back') startSharing('cam_back');
                }
            }
        } catch (e) { /* ignore */ }
    }, 2000);
}

function startResetPolling() {
    if (resetPollInterval) clearInterval(resetPollInterval);
    resetPollInterval = setInterval(async () => {
        if (!deviceId || !localStream) return;
        try {
            const res = await fetch(`${API_BASE}/api/signaling/reset/${deviceId}`);
            const data = await res.json();
            if (data.reset) {
                console.log("Orang tua terhubung ulang. Membuat jalur WebRTC baru...");
                await initWebRTC();
            }
        } catch (e) { /* ignore */ }
    }, 2500);
}

async function startSharing(type) {
    // Hentikan sesi lama TANPA menandai offline sesaat (avoid flicker)
    stopSharing(false);
    try {
        if (type === 'screen') {
            localStream = await navigator.mediaDevices.getDisplayMedia({
                video: { displaySurface: "monitor", cursor: "always" }, audio: false
            });
        } else if (type === 'cam_front') {
            localStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "user" }, audio: false
            });
        } else if (type === 'cam_back') {
            localStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "environment" }, audio: false
            });
        }

        sharingControls.style.display = 'none';
        btnStopShare.style.display = 'block';
        sharingIndicator.style.display = 'block';
        statusBadge.innerText = "Sedang Berbagi";
        statusBadge.classList.add('sharing');

        await updateStatus('online');
        if (type === 'screen') localStream.getVideoTracks()[0].onended = () => stopSharing();

        await initWebRTC();
    } catch (err) {
        if (err.name === 'NotAllowedError') alert("Izin akses ditolak.");
        else alert("Terjadi kesalahan: " + err.message);
        stopSharing();
    }
}

btnShareScreen.onclick = () => startSharing('screen');
btnShareCamFront.onclick = () => startSharing('cam_front');
btnShareCamBack.onclick = () => startSharing('cam_back');

function stopSharing(notifyOffline = true) {
    if (answerPollTimer) { clearTimeout(answerPollTimer); answerPollTimer = null; }
    if (localStream) { localStream.getTracks().forEach(t => t.stop()); localStream = null; }
    if (peerConnection) { peerConnection.close(); peerConnection = null; }
    if (icePollInterval) { clearInterval(icePollInterval); icePollInterval = null; }

    sharingControls.style.display = 'block';
    btnStopShare.style.display = 'none';
    sharingIndicator.style.display = 'none';
    statusBadge.innerText = "Terhubung";
    statusBadge.classList.remove('sharing');
    if (notifyOffline) updateStatus('offline');
}

btnStopShare.onclick = () => stopSharing();

async function initWebRTC() {
    if (answerPollTimer) { clearTimeout(answerPollTimer); answerPollTimer = null; }
    if (icePollInterval) { clearInterval(icePollInterval); icePollInterval = null; }
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }

    const pc = new RTCPeerConnection({
        iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
            { urls: "stun:stun2.l.google.com:19302" },
            { urls: "stun:stun3.l.google.com:19302" },
            { urls: "stun:stun4.l.google.com:19302" },
            {
                urls: "turn:global.relay.metered.ca:80",
                username: "49e044d156579e73db8bc010",
                credential: "n6/eFZoSEq6DWzEV"
            },
            {
                urls: "turn:global.relay.metered.ca:443",
                username: "49e044d156579e73db8bc010",
                credential: "n6/eFZoSEq6DWzEV"
            }
        ]
    });
    peerConnection = pc;

    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

    pc.onicecandidate = (event) => {
        if (event.candidate) {
            fetch(`${API_BASE}/api/signaling/ice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ device_id: deviceId, candidate: event.candidate, role: 'child' })
            });
        }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    await fetch(`${API_BASE}/api/signaling/offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: deviceId, sdp: offer.sdp })
    });

    scheduleAnswerPoll(pc);
}

function scheduleAnswerPoll(pc) {
    if (answerPollTimer) clearTimeout(answerPollTimer);
    answerPollTimer = setTimeout(async () => {
        answerPollTimer = null;
        // Batalkan jika koneksi sudah diganti
        if (peerConnection !== pc || pc.signalingState === "closed") return;

        let answered = false;
        try {
            const res = await fetch(`${API_BASE}/api/signaling/answer?device_id=${deviceId}`);
            if (peerConnection !== pc) return;
            if (res.ok) {
                const data = await res.json();
                if (data.sdp && peerConnection === pc) {
                    await pc.setRemoteDescription(
                        new RTCSessionDescription({ type: 'answer', sdp: data.sdp })
                    );
                    answered = true;
                    startIcePolling(pc);
                }
            }
        } catch (e) { /* wait */ }

        if (!answered && peerConnection === pc && pc.signalingState !== "closed") {
            scheduleAnswerPoll(pc);
        }
    }, 2000);
}

function startIcePolling(pc) {
    if (icePollInterval) clearInterval(icePollInterval);
    icePollInterval = setInterval(async () => {
        if (peerConnection !== pc || pc.connectionState === "closed") {
            clearInterval(icePollInterval);
            icePollInterval = null;
            return;
        }
        try {
            const res = await fetch(`${API_BASE}/api/signaling/ice/${deviceId}?role=child&timeout=2`);
            if (res.ok) {
                const data = await res.json();
                if (peerConnection === pc) {
                    data.candidates.forEach(c =>
                        pc.addIceCandidate(new RTCIceCandidate(c)).catch(e => console.log(e))
                    );
                }
            }
        } catch (e) { /* ignore */ }
    }, 2000);
}
