import json
import asyncio
import time
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from config.db import redis

router = APIRouter()

class CommandPayload(BaseModel):
    device_id: str
    action: str      # "shell", "get_apps", "get_sms", "transfer_file", dll
    payload: dict = {} # Data tambahan (misal: perintah shell, atau file base64)

class CommandResult(BaseModel):
    device_id: str
    status: str      # "success" atau "error"
    output: str      # Output teks dari HP anak

# ==========================================
# 1. ENDPOINT UNTUK ORANG TUA (MINI APP)
# ==========================================

@router.post("/api/terminal/send")
async def send_command(req: CommandPayload):
    """Mengirim perintah ke antrean HP anak"""
    cmd_data = {"action": req.action, "payload": req.payload}
    # Simpan perintah di redis dengan waktu kedaluwarsa 60 detik
    await redis.setex(f"cmd:{req.device_id}:queue", 60, json.dumps(cmd_data))
    # Hapus hasil sebelumnya jika ada
    await redis.delete(f"cmd:{req.device_id}:result")
    return {"status": "sent"}

@router.get("/api/terminal/result/{device_id}")
async def get_command_result(device_id: str, timeout: int = 10):
    """Menunggu hasil eksekusi dari HP anak (Long Polling)"""
    start_t = time.monotonic()
    while time.monotonic() - start_t < timeout:
        pipe = redis.pipeline()
        pipe.get(f"cmd:{device_id}:result")
        pipe.delete(f"cmd:{device_id}:result")
        results = await pipe.exec()
        res = results[0]
        if res:
            return json.loads(res)
        await asyncio.sleep(0.5)
    return {"status": "timeout", "output": "HP Anak tidak merespons perintah."}

# ==========================================
# 2. ENDPOINT UNTUK HP ANAK (ANDROID APK)
# ==========================================

@router.get("/api/terminal/poll/{device_id}")
async def poll_command(device_id: str):
    """Dipanggil oleh HP Anak tiap 2 detik untuk mengecek perintah baru"""
    pipe = redis.pipeline()
    pipe.get(f"cmd:{device_id}:queue")
    pipe.delete(f"cmd:{device_id}:queue")
    results = await pipe.exec()
    cmd = results[0]
    
    if cmd:
        return {"has_command": True, "data": json.loads(cmd)}
    return {"has_command": False}

@router.post("/api/terminal/return")
async def return_result(req: CommandResult):
    """Dipanggil oleh HP Anak setelah selesai mengeksekusi perintah"""
    res_data = {"status": req.status, "output": req.output}
    await redis.setex(f"cmd:{req.device_id}:result", 60, json.dumps(res_data))
    return {"status": "ok"}
