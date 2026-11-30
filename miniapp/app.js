const API_BASE = "https://vynora-shadow.vercel.app"; // GANTI DENGAN URL VERCEL ANDA
const tg = window.Telegram.WebApp;
tg.expand(); // Memperluas mini app ke layar penuh

let peerConnection = null;
let currentDeviceId = null;
let pollInterval = null;

// --- UTILS ---
function getHeaders() {
    return {
        'Content-Type': 'application/json',
        'X-Telegram-Init-Data': tg.initData // Kirim data validasi ke backend
    };
}

// --- 1. FETCH DEVICES ---
async function loadDevices() {
    try {
        const res = await fetch(`${API_BASE}/api/devices`, { headers: getHeaders() });
        if (!res.ok) throw new Error("Gagal memuat perangkat");
        
        const data = await res.json();
        const listEl = document.getElementById('device-list');
        listEl.innerHTML = '';

        if (data.devices.length === 0) {
            listEl.innerHTML = '<p style="text-align:center; color:gray;">Belum ada perangkat yang terhubung.</p>';
            return;
        }

        data.devices.forEach(device => {
            const card = document.createElement('div');
            card.className = 'device-card';
            card.innerHTML = `
                <div class="device-info">
                    <h3>${device.device_name}</h3>
                    <p><span class="status-dot ${device.status}"></span> ${device.status.toUpperCase()}</p>
                </div>
                <button class="btn primary" onclick="startViewing('${device.device_id}')">Lihat Layar</button>
            `;
            listEl.appendChild(card);
        });
    } catch (err) {
        tg.showAlert(err.message);
    }
}

// --- 2. MULAI LIHAT LAYAR (WebRTC Parent Side) ---
async function startViewing(deviceId) {
    currentDeviceId = deviceId;
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('viewer-view').classList.remove('hidden');
    document.getElementById('video-loader').style.display = 'flex';
    document.getElementById('video-loader').innerText = "Menunggu sinyal dari HP Anak...";

    try {
        // A. Ambil SDP Offer dari HP Anak
        const offerRes = await fetch(`${API_BASE}/api/signaling/offer?device_id=${deviceId}`);
        if (!offerRes.ok) throw new Error("HP Anak belum memulai siaran layar. Minta mereka klik 'Mulai Berbagi'.");
        
        const offerData = await offerRes.json();

        // B. Setup RTCPeerConnection
        peerConnection = new RTCPeerConnection({
            iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
        });

        // C. Tangkap Video Stream
        peerConnection.ontrack = (event) => {
            const videoEl = document.getElementById('remote-video');
            videoEl.srcObject = event.streams[0];
            document.getElementById('video-loader').style.display = 'none';
        };

        // D. Kirim ICE Candidate Orang Tua ke Backend
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                fetch(`${API_BASE}/api/signaling/ice`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ device_id: deviceId, candidate: event.candidate })
                });
            }
        };

        // E. Proses Offer dan Buat Answer
        await peerConnection.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerData.sdp }));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        // F. Kirim Answer ke Backend agar dibaca HP Anak
        await fetch(`${API_BASE}/api/signaling/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, sdp: answer.sdp })
        });

        // G. Mulai Polling untuk mengambil ICE Candidate dari HP Anak
        startIcePolling(deviceId);

    } catch (err) {
        tg.showAlert(err.message);
        stopViewing();
    }
}

// --- 3. POLLING ICE CANDIDATES ---
function startIcePolling(deviceId) {
    if (pollInterval) clearInterval(pollInterval);
    
    pollInterval = setInterval(async () => {
        if (!peerConnection || peerConnection.connectionState === "closed") return;

        try {
            const res = await fetch(`${API_BASE}/api/signaling/ice/${deviceId}`);
            if (res.ok) {
                const data = await res.json();
                data.candidates.forEach(candidate => {
                    peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                });
            }
        } catch (e) {
            console.log("Polling ICE error", e);
        }
    }, 2000); // Cek setiap 2 detik
}

// --- 4. HENTIKAN SESI ---
function stopViewing() {
    if (pollInterval) clearInterval(pollInterval);
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    document.getElementById('remote-video').srcObject = null;
    document.getElementById('viewer-view').classList.add('hidden');
    document.getElementById('dashboard-view').classList.remove('hidden');
}

// --- EVENT LISTENERS ---
document.getElementById('btn-back').onclick = stopViewing;
document.getElementById('btn-stop').onclick = stopViewing;

// Jalankan saat halaman dimuat
window.onload = loadDevices;
