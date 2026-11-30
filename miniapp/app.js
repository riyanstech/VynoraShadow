// Ganti seluruh isi file app.js Anda dengan ini

const API_BASE = "https://vynora-shadow.vercel.app"; 
const tg = window.Telegram.WebApp;
tg.expand();

let peerConnection = null;
let currentDeviceId = null;
let pollInterval = null;

function getHeaders() {
    return { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg.initData };
}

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

async function startViewing(deviceId) {
    stopViewing(); 

    currentDeviceId = deviceId;
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('viewer-view').classList.remove('hidden');
    document.getElementById('video-loader').style.display = 'flex';
    document.getElementById('video-loader').innerText = "Menyegarkan koneksi...";

    const videoEl = document.getElementById('remote-video');
    videoEl.srcObject = null;
    videoEl.load(); 

    try {
        // 1. Minta HP Anak untuk mereset sesi (membuat Offer baru)
        await fetch(`${API_BASE}/api/signaling/reset/${deviceId}`, { method: 'POST' });

        let offerData = null;
        // 2. Tunggu maksimal 30 detik
        for (let i = 0; i < 30; i++) { 
            await new Promise(r => setTimeout(r, 1000));
            const offerRes = await fetch(`${API_BASE}/api/signaling/offer?device_id=${deviceId}`);
            if (offerRes.ok) {
                offerData = await offerRes.json();
                break; 
            }
        }

        if (!offerData) {
            throw new Error("Gagal: HP Anak tidak mengirimkan SDP Offer. Pastikan Logcat di HP Anak tidak ada tulisan 'GAGAL MEMBUAT OFFER'.");
        }

        document.getElementById('video-loader').innerText = "Menghubungkan ke layar...";

        // Ganti bagian ini di dalam app.js
        peerConnection = new RTCPeerConnection({ 
            iceServers: [
                { urls: "stun:stun.l.google.com:19302" },
                // TURN SERVER DARI METERED
                {
                    urls: "turn:global.relay.metered.ca:80",
                    username: "49e044d156579e73db8bc010", // Ganti dengan Username Anda
                    credential: "n6/eFZoSEq6DWzEV" // Ganti dengan Password Anda
                },
                {
                    urls: "turn:global.relay.metered.ca:443",
                    username: "49e044d156579e73db8bc010",
                    credential: "n6/eFZoSEq6DWzEV"
                }
            ] 
        });

        peerConnection.ontrack = (event) => {
            console.log("Menerima stream video dari Android!");
            if (videoEl.srcObject !== event.streams[0]) {
                videoEl.srcObject = event.streams[0];
                videoEl.muted = true;
                videoEl.play().then(() => {
                    document.getElementById('video-loader').style.display = 'none';
                }).catch(e => console.log("Autoplay error:", e));
            }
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

        peerConnection.oniceconnectionstatechange = () => {
            console.log("WebRTC State:", peerConnection.iceConnectionState);
            if (peerConnection.iceConnectionState === "failed") {
                tg.showAlert("Koneksi Jaringan Gagal (ICE Failed).");
            }
        };

        await peerConnection.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: offerData.sdp }));
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        // Kirim Answer ke server
        const ansRes = await fetch(`${API_BASE}/api/signaling/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ device_id: deviceId, sdp: answer.sdp })
        });
        
        if(!ansRes.ok) throw new Error("Gagal mengirim jawaban ke server Vercel.");

        startIcePolling(deviceId);

    } catch (err) {
        tg.showAlert(err.message);
        stopViewing();
    }
}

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
        } catch (e) { }
    }, 2000); 
}

function stopViewing() {
    if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    if (peerConnection) { peerConnection.close(); peerConnection = null; }
    const videoEl = document.getElementById('remote-video');
    if (videoEl) { videoEl.pause(); videoEl.srcObject = null; }
    document.getElementById('viewer-view').classList.add('hidden');
    document.getElementById('dashboard-view').classList.remove('hidden');
}

document.getElementById('btn-back').onclick = stopViewing;
document.getElementById('btn-stop').onclick = stopViewing;
window.onload = loadDevices;
