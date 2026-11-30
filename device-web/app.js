const API_BASE = "https://vynora-remote.vercel.app"; // GANTI DENGAN URL VERCEL ANDA
let pairingToken = null;
let deviceId = null;
let peerConnection = null;
let localStream = null;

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
const btnStartShare = document.getElementById('btn-start-share');
const btnStopShare = document.getElementById('btn-stop-share');
const sharingIndicator = document.getElementById('sharing-indicator');
const compatWarning = document.getElementById('compat-warning');
const statusBadge = document.getElementById('connection-status');

function showState(stateName) {
    Object.values(states).forEach(s => s.classList.remove('active'));
    states[stateName].classList.add('active');
}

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
        // Validasi token ke backend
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
        // Dapatkan info browser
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
        
        // Cek Kompatibilitas Browser
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            compatWarning.style.display = 'block';
            btnStartShare.disabled = true;
        }

        showState('dashboard');
    } catch (err) {
        errorMsgEl.innerText = err.message;
        showState('error');
    }
};

// 3. Mulai Berbagi Layar (WebRTC)
btnStartShare.onclick = async () => {
    try {
        // Minta izin screen sharing (Wajib interaksi user)
        localStream = await navigator.mediaDevices.getDisplayMedia({
            video: { cursor: "always" },
            audio: false
        });

        // UI berubah
        btnStartShare.style.display = 'none';
        btnStopShare.style.display = 'block';
        sharingIndicator.style.display = 'block';
        statusBadge.innerText = "Sedang Berbagi";
        statusBadge.classList.add('sharing');

        // Tangani jika user menghentikan share dari notifikasi OS
        localStream.getVideoTracks()[0].onended = stopSharing;

        // Inisialisasi WebRTC
        await initWebRTC();

    } catch (err) {
        if (err.name === 'NotAllowedError') {
            alert("Izin berbagi layar ditolak.");
        } else {
            alert("Terjadi kesalahan: " + err.message);
        }
    }
};

// 4. Hentikan Berbagi
function stopSharing() {
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    
    btnStartShare.style.display = 'block';
    btnStopShare.style.display = 'none';
    sharingIndicator.style.display = 'none';
    statusBadge.innerText = "Terhubung";
    statusBadge.classList.remove('sharing');
}

btnStopShare.onclick = stopSharing;

// 5. WebRTC Logic (Membuat Offer)
async function initWebRTC() {
    peerConnection = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });

    // Tambahkan track video dari screen sharing ke koneksi
    localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
    });

    // Kirim ICE Candidate ke Backend saat ditemukan
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            fetch(`${API_BASE}/api/signaling/ice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ device_id: deviceId, candidate: event.candidate })
            });
        }
    };

    // Buat SDP Offer
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    // Kirim Offer ke Backend agar dibaca oleh Telegram Mini App (Orang Tua)
    await fetch(`${API_BASE}/api/signaling/offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: deviceId, sdp: offer.sdp })
    });

    // Lakukan Polling untuk mencari SDP Answer dari Orang Tua
    pollForAnswer();
}

// 6. Polling Menerima Jawaban dari Orang Tua
async function pollForAnswer() {
    if (!peerConnection || peerConnection.signalingState === "closed") return;

    try {
        const res = await fetch(`${API_BASE}/api/signaling/answer?device_id=${deviceId}`);
        if (res.ok) {
            const data = await res.json();
            if (data.sdp) {
                const remoteDesc = new RTCSessionDescription({ type: 'answer', sdp: data.sdp });
                await peerConnection.setRemoteDescription(remoteDesc);
                return; // Berhenti polling jika sudah dapat jawaban
            }
        }
    } catch (e) {
        console.log("Menunggu jawaban...");
    }
    
    // Ulangi polling setiap 2 detik jika belum terhubung
    setTimeout(pollForAnswer, 2000);
                      }
