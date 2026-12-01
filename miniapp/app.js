const API_BASE = "https://vynora-shadow.vercel.app";
const tg = window.Telegram.WebApp;
tg.expand();
tg.ready();
tg.setHeaderColor('#000000');

let peerConnection = null;
let currentDeviceId = null;
let icePollTimer = null;
let iceSlowdownTimer = null;
let watchdogTimer = null;
let currentDevices = [];
let currentSource = 'screen';
let switching = false;

function getHeaders() {
    return { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg.initData };
}
function toast(msg, type = 'info') {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.color = type === 'error' ? '#ff6b6b' : (type === 'success' ? '#4ade80' : '#ffffff');
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
    try { tg.HapticFeedback.impactOccurred(type === 'error' ? 'rigid' : 'light'); } catch (e) {}
}
function confirmSheet(title, desc, onOk) {
    const sheet = document.getElementById('confirm-sheet');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-desc').textContent = desc;
    sheet.classList.remove('hidden');
    const ok = document.getElementById('confirm-ok');
    const cancel = document.getElementById('confirm-cancel');
    const close = () => { sheet.classList.add('hidden'); ok.onclick = null; cancel.onclick = null; };
    ok.onclick = () => { close(); onOk(); };
    cancel.onclick = close;
}
function setActiveSourceButton(source) {
    document.querySelectorAll('.source-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.source === source);
    });
}
function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

document.querySelectorAll('.nav-item').forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
        try { tg.HapticFeedback.selectionChanged(); } catch (e) {}
    };
});

function renderSkeleton() {
    const list = document.getElementById('device-list');
    list.innerHTML = '';
    for (let i = 0; i < 3; i++) {
        const sk = document.createElement('div');
        sk.className = 'device-card';
        sk.innerHTML = `
            <div class="skeleton" style="width:48px;height:48px;border-radius:14px;flex-shrink:0;"></div>
            <div style="flex:1;">
                <div class="skeleton" style="height:16px;width:60%;margin-bottom:8px;"></div>
                <div class="skeleton" style="height:12px;width:40%;"></div>
            </div>`;
        list.appendChild(sk);
    }
}

async function loadDevices(showLoading = true) {
    if (showLoading) renderSkeleton();
    try {
        const res = await fetch(`${API_BASE}/api/devices`, { headers: getHeaders() });
        if (!res.ok) throw new Error("Gagal memuat perangkat");
        const data = await res.json();
        currentDevices = data.devices || [];

        const online = currentDevices.filter(d => d.status === 'online').length;
        document.getElementById('stat-total').textContent = currentDevices.length;
        document.getElementById('stat-online').textContent = online;
        document.getElementById('stat-offline').textContent = currentDevices.length - online;
        document.getElementById('subtitle').textContent = currentDevices.length === 0
            ? 'Belum ada perangkat'
            : `${online} perangkat aktif`;
        document.getElementById('last-update').textContent =
            'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

        const listEl = document.getElementById('device-list');
        listEl.innerHTML = '';

        if (currentDevices.length === 0) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <svg class="icon empty-icon"><use href="#ic-device"/></svg>
                    <h3>Belum ada perangkat</h3>
                    <p>Buka bot Telegram dan pilih "Pairing Perangkat Baru" untuk menambahkan.</p>
                </div>`;
            return;
        }

        currentDevices.forEach(device => {
            const isOnline = device.status === 'online';
            const card = document.createElement('div');
            card.className = 'device-card';
            card.innerHTML = `
                <div class="device-avatar">${(device.device_name || '?').charAt(0).toUpperCase()}</div>
                <div class="device-info">
                    <h3>${escapeHtml(device.device_name)}</h3>
                    <div class="device-meta">
                        <span class="status-dot ${device.status}"></span>
                        <span>${isOnline ? 'Online' : 'Offline'}</span>
                    </div>
                </div>
                <div class="card-actions">
                    <button class="btn-icon primary" data-action="view" title="Lihat" ${!isOnline ? 'disabled style="opacity:0.4"' : ''}>
                        <svg class="icon"><use href="#ic-play"/></svg>
                    </button>
                    <button class="btn-icon danger"  data-action="delete" title="Hapus">
                        <svg class="icon"><use href="#ic-trash"/></svg>
                    </button>
                </div>`;

            if (isOnline) {
                card.querySelector('[data-action="view"]').onclick = () =>
                    startViewing(device.device_id, device.device_name, false, device.source || 'screen');
            } else {
                card.querySelector('[data-action="view"]').onclick = () =>
                    toast('Perangkat sedang offline.', 'error');
            }

            card.querySelector('[data-action="delete"]').onclick = () => deleteDevice(device.device_id);
            listEl.appendChild(card);
        });
    } catch (err) {
        toast(err.message, 'error');
    }
}

function deleteDevice(deviceId) {
    confirmSheet(
        'Hapus perangkat?',
        'Perangkat akan dilepas dari akun Anda.',
        async () => {
            try {
                const res = await fetch(`${API_BASE}/api/devices/delete`, {
                    method: 'POST',
                    headers: getHeaders(),
                    body: JSON.stringify({ device_id: deviceId })
                });
                if (res.ok) { toast('Perangkat dihapus', 'success'); loadDevices(); }
                else { const d = await res.json(); toast(d.detail || 'Gagal', 'error'); }
            } catch { toast('Kesalahan jaringan', 'error'); }
        }
    );
}

async function startViewing(deviceId, name, skipReset = false, initialSource = 'screen') {
    stopViewing(true);
    currentDeviceId = deviceId;
    currentSource = initialSource || 'screen';
    setActiveSourceButton(currentSource);

    document.getElementById('viewer-title').textContent = name || 'Live Viewer';
    document.getElementById('viewer-view').classList.remove('hidden');
    document.getElementById('bottom-nav').classList.add('hidden');

    const loader = document.getElementById('video-loader');
    loader.style.display = 'flex';
    const loaderText = loader.querySelector('span');
    loaderText.textContent = skipReset ? 'Menghubungkan...' : 'Menyiapkan sesi...';

    const videoEl = document.getElementById('remote-video');
    videoEl.srcObject = null;

    let videoTrackReceived = false;
    const thisSession = { closed: false };

    // Watchdog: simpan referensi agar bisa dibersihkan di stopViewing
    watchdogTimer = setTimeout(() => {
        if (!videoTrackReceived && peerConnection && !thisSession.closed) {
            toast('Koneksi lambat. Coba matikan Wi-Fi/Data sejenak.', 'error');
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
            loaderText.textContent = attempt === 0 ? 'Menghubungkan...' : `Menghubungkan (${attempt + 1}/3)...`;
            try {
                const offerRes = await fetch(`${API_BASE}/api/signaling/offer?device_id=${deviceId}&timeout=8`);
                if (offerRes.ok) {
                    offerData = await offerRes.json();
                    break;
                }
            } catch (e) { /* retry */ }
        }

        if (!offerData) throw new Error("HP anak tidak merespons.");

        loaderText.textContent = 'Menerima video...';

        peerConnection = new RTCPeerConnection({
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
            ],
            rtcpMuxPolicy: "require",
            bundlePolicy: "max-bundle"
        });

        peerConnection.ontrack = (event) => {
            if (videoEl.srcObject !== event.streams[0]) {
                videoTrackReceived = true;
                if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer = null; }
                videoEl.srcObject = event.streams[0];
                videoEl.muted = true;
                videoEl.play().catch(e => console.log("Autoplay:", e)).finally(() => {
                    loader.style.display = 'none';
                });
                const track = event.streams[0].getVideoTracks()[0];
                if (track) {
                    const s = track.getSettings();
                    const c = document.getElementById('video-container');
                    c.classList.remove('portrait', 'landscape');
                    c.classList.add((s.width || 0) >= (s.height || 0) ? 'landscape' : 'portrait');
                }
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
                toast('Koneksi P2P gagal. Jaringan memblokir TURN.', 'error');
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
        if (!ansRes.ok) throw new Error("Gagal mengirim jawaban");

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
        } catch { /* ignore */ }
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
    const videoEl = document.getElementById('remote-video');
    if (videoEl) { videoEl.pause(); videoEl.srcObject = null; }
    document.getElementById('viewer-view').classList.add('hidden');
    document.getElementById('bottom-nav').classList.remove('hidden');
    if (!silent) loadDevices(false);
}

async function switchSource(mode) {
    if (!currentDeviceId || switching) return;
    if (mode === currentSource) return;

    const devId = currentDeviceId;
    const name = document.getElementById('viewer-title').textContent;
    const label = mode === 'screen' ? 'Layar' : mode === 'camera_front' ? 'Kamera Depan' : 'Kamera Belakang';
    const previousSource = currentSource;

    switching = true;
    document.querySelectorAll('.source-btn').forEach(b => b.disabled = true);
    try {
        setActiveSourceButton(mode);
        currentSource = mode;
        const loader = document.getElementById('video-loader');
        loader.style.display = 'flex';
        loader.querySelector('span').textContent = `Beralih ke ${label}...`;

        await fetch(`${API_BASE}/api/signaling/command/${devId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ command: mode })
        });
        await new Promise(r => setTimeout(r, 1400));
        stopViewing(true);
        await startViewing(devId, name, true, mode);
    } catch (e) {
        currentSource = previousSource;
        setActiveSourceButton(previousSource);
        toast('Gagal beralih source', 'error');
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
document.getElementById('btn-refresh').onclick = () => {
    loadDevices();
    try { tg.HapticFeedback.impactOccurred('light'); } catch (e) {}
};
document.getElementById('btn-pair-new').onclick = () => tg.close();

loadDevices();
setInterval(() => {
    const viewerHidden = document.getElementById('viewer-view').classList.contains('hidden');
    if (viewerHidden) loadDevices(false);
}, 15000);
