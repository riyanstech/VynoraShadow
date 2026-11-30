const API_BASE = "https://vynora-shadow.vercel.app"; // Pastikan URL ini benar
const tg = window.Telegram.WebApp;
tg.expand();

let peerConnection = null;
let currentDeviceId = null;
let pollInterval = null;

function getHeaders() {
    return { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg.initData };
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
                <div style="display: flex; gap: 8px;">
                    <button class="btn primary" onclick="startViewing('${device.device_id}')">Lihat</button>
                    <button class="btn danger" onclick="deleteDevice('${device.device_id}')">Hapus</button>
                </div>
            `;
            listEl.appendChild(card);
        });
    } catch (err) { tg.showAlert(err.message); }
}

async function deleteDevice(deviceId) {
    if (!confirm("Hapus perangkat ini?")) return;
    try {
        const res = await fetch(`${API_BASE}/api/devices/${deviceId}`, { method: 'DELETE', headers: getHeaders() });
        if (res.ok) loadDevices();
        else { const data = await res.json(); tg.showAlert(data.detail || "Gagal"); }
    } catch (err) { tg.showAlert("Terjadi kesalahan jaringan."); }
}

// --- 2. MULAI LIHAT LAYAR (DENGAN FORCE RESET) ---
async function startViewing(deviceId) {
    stopViewing(); // Bersihkan sisa memori browser

    currentDeviceId = deviceId;
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('viewer-view').classList.remove('hidden');
    document.getElementById('video-loader').style.display = 'flex';
    document.getElementById('video-loader').innerText = "Menyegarkan koneksi...";

    const videoEl = document.getElementById('remote-video');
    videoEl.srcObject = null;
    videoEl.load(); // Reset total elemen video

    try {
        // 1. KIRIM PERINTAH RESET (Hapus Offer lama di database)
        await fetch(`${API_BASE}/api/signaling/reset/${deviceId}`, { method: 'POST' });

        // 2. TUNGGU HP ANAK MEMBUAT OFFER BARU (Polling maksimal 10 detik)
        let offerData = null;
        for (let i = 0; i < 10; i++) {
            await new Promise(r => setTimeout(r, 1000)); // Jeda 1 detik
            const offerRes = await fetch(`${API_BASE}/api/signaling/offer?device_id=${deviceId}`);
            if (offerRes.ok) {
                offerData = await offerRes.json();
                break; // Offer baru ketemu, keluar dari loop
            }
        }

        if (!offerData) {
            throw new Error("HP Anak tidak merespons. Pastikan HP Anak masih membuka halaman dan sedang berbagi.");
        }

        document.getElementById('video-loader').innerText = "Menghubungkan ke layar...";

        // 3. BUAT KONEKSI WEBRTC BARU
        peerConnection = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });

        peerConnection.ontrack = (event) => {
            videoEl.srcObject = event.streams[0];
            videoEl.muted = true;
            videoEl.play().catch(e => console.log("Autoplay error:", e));
            document.getElementById('video-loader').style.display = 'none';
        };

        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                fetch(`${API_BASE}/api/signaling/ice`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ device_id: deviceId, candidate: event.candidate, role: 'parent' })
                });
            }
        };

        await peerConnection.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerData.sdp }));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        await fetch(`${API_BASE}/api/signaling/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, sdp: answer.sdp })
        });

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
            const res = await fetch(`${API_BASE}/api/signaling/ice/${deviceId}?role=parent`);
            if (res.ok) {
                const data = await res.json();
                data.candidates.forEach(candidate => {
                    peerConnection.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => console.log(e));
                });
            }
        } catch (e) { console.log("Polling ICE error", e); }
    }, 2000); 
}

// --- 4. HENTIKAN SESI ---
function stopViewing() {
    if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    if (peerConnection) { peerConnection.close(); peerConnection = null; }
    const videoEl = document.getElementById('remote-video');
    if (videoEl) { videoEl.pause(); videoEl.srcObject = null; }
    document.getElementById('viewer-view').classList.add('hidden');
    document.getElementById('dashboard-view').classList.remove('hidden');
}

// --- EVENT LISTENERS ---
document.getElementById('btn-back').onclick = stopViewing;
document.getElementById('btn-stop').onclick = stopViewing;

// Jalankan saat halaman dimuat
window.onload = loadDevices;
