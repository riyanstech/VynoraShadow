const API_BASE = "https://vynora-shadow.vercel.app"; // Pastikan URL ini benar
let pairingToken = null;
let deviceId = null;
let peerConnection = null;
let localStream = null;
let icePollInterval = null;

// Elemen UI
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

// Fungsi untuk update status ke Backend
async function updateStatus(status) {
    if (!deviceId) return;
    try {
        await fetch(`${API_BASE}/api/devices/status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, status: status })
        });
    } catch (e) {
        console.log("Gagal update status", e);
    }
}

// Tangani saat browser ditutup (HP Anak menutup Chrome)
window.addEventListener('beforeunload', () => {
    if (localStream) {
        updateStatus('offline');
    }
});

// 1. Inisialisasi saat halaman dimuat
window.onload = async () => {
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

// 2. Tombol Setujui ditekan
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
    } catch (err) {
        errorMsgEl.innerText = err.message;
        showState('error');
    }
};

// 3. FUNGSI BERBAGI MEDIA (Layar / Kamera)
async function startSharing(type) {
    try {
        if (type === 'screen') {
            localStream = await navigator.mediaDevices.getDisplayMedia({
                video: { displaySurface: "monitor", cursor: "always" },
                audio: false
            });
        } else if (type === 'cam_front') {
            localStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "user" },
                audio: false
            });
        } else if (type === 'cam_back') {
            localStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "environment" },
                audio: false
            });
        }

        // Update UI
        sharingControls.style.display = 'none';
        btnStopShare.style.display = 'block';
        sharingIndicator.style.display = 'block';
        statusBadge.innerText = "Sedang Berbagi";
        statusBadge.classList.add('sharing');

        // Beritahu server bahwa perangkat ONLINE
        await updateStatus('online');

        if (type === 'screen') {
            localStream.getVideoTracks()[0].onended = stopSharing;
        }

        await initWebRTC();

    } catch (err) {
        if (err.name === 'NotAllowedError') {
            alert("Izin ditolak. Harap izinkan akses.");
        } else if (err.name === 'NotSupportedError') {
            alert("Perangkat/Browser ini tidak mendukung fitur ini.");
        } else {
            alert("Terjadi kesalahan: " + err.message);
        }
        console.error("Share error:", err);
    }
}

// Event Listeners untuk Tombol Share
btnShareScreen.onclick = () => startSharing('screen');
btnShareCamFront.onclick = () => startSharing('cam_front');
btnShareCamBack.onclick = () => startSharing('cam_back');

// 4. Hentikan Berbagi
async function stopSharing() {
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    if (icePollInterval) {
        clearInterval(icePollInterval);
        icePollInterval = null;
    }
    
    sharingControls.style.display = 'block';
    btnStopShare.style.display = 'none';
    sharingIndicator.style.display = 'none';
    statusBadge.innerText = "Terhubung";
    statusBadge.classList.remove('sharing');

    // Beritahu server bahwa perangkat OFFLINE
    await updateStatus('offline');
}

btnStopShare.onclick = stopSharing;

// 5. WebRTC Logic (Membuat Offer)
async function initWebRTC() {
    peerConnection = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });

    localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
    });

    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            fetch(`${API_BASE}/api/signaling/ice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    device_id: deviceId, 
                    candidate: event.candidate,
                    role: 'child' 
                })
            });
        }
    };

    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    await fetch(`${API_BASE}/api/signaling/offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: deviceId, sdp: offer.sdp })
    });

    pollForAnswer();
}

// 6. Polling Menerima Jawaban (Answer)
async function pollForAnswer() {
    if (!peerConnection || peerConnection.signalingState === "closed") return;

    try {
        const res = await fetch(`${API_BASE}/api/signaling/answer?device_id=${deviceId}`);
        if (res.ok) {
            const data = await res.json();
            if (data.sdp) {
                const remoteDesc = new RTCSessionDescription({ type: 'answer', sdp: data.sdp });
                await peerConnection.setRemoteDescription(remoteDesc);
                startIcePolling();
                return; 
            }
        }
    } catch (e) {
        console.log("Menunggu jawaban...");
    }
    
    setTimeout(pollForAnswer, 2000);
}

// 7. Polling ICE Candidates dari Orang Tua
function startIcePolling() {
    if (icePollInterval) clearInterval(icePollInterval);

    icePollInterval = setInterval(async () => {
        if (!peerConnection || peerConnection.connectionState === "closed") return;

        try {
            const res = await fetch(`${API_BASE}/api/signaling/ice/${deviceId}?role=child`);
            if (res.ok) {
                const data = await res.json();
                data.candidates.forEach(candidate => {
                    peerConnection.addIceCandidate(new RTCIceCandidate(candidate))
                        .catch(e => console.log("Error add ICE:", e));
                });
            }
        } catch (e) {
            console.log("Polling ICE error", e);
        }
    }, 2000);
}
