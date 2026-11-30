from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import json
from config.db import redis

router = APIRouter()

class OfferRequest(BaseModel):
    device_id: str
    sdp: str

class IceRequest(BaseModel):
    device_id: str
    candidate: dict
    role: str

@router.post("/api/signaling/reset/{device_id}")
async def reset_session(device_id: str):
    await redis.setex(f"signal:{device_id}:reset", 60, "1")
    await redis.delete(f"signal:{device_id}:offer") 
    await redis.delete(f"signal:{device_id}:answer")
    await redis.delete(f"signal:{device_id}:ice_parent")
    await redis.delete(f"signal:{device_id}:ice_child")
    return {"status": "reset_requested"}

@router.get("/api/signaling/reset/{device_id}")
async def check_reset(device_id: str):
    is_reset = await redis.get(f"signal:{device_id}:reset")
    if is_reset:
        await redis.delete(f"signal:{device_id}:reset")
        return {"reset": True}
    return {"reset": False}

@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.delete(f"signal:{req.device_id}:ice_parent")
    await redis.delete(f"signal:{req.device_id}:ice_child")
    
    # Simpan offer selama 5 menit
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/offer")
async def get_offer(device_id: str):
    offer = await redis.get(f"signal:{device_id}:offer")
    if not offer:
        raise HTTPException(status_code=404, detail="Menunggu HP Anak membuat koneksi baru...")
    return {"sdp": offer}

@router.post("/api/signaling/answer")
async def submit_answer(req: OfferRequest):
    await redis.setex(f"signal:{req.device_id}:answer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/answer")
async def get_answer(device_id: str):
    answer = await redis.get(f"signal:{device_id}:answer")
    if answer:
        await redis.delete(f"signal:{device_id}:answer") # Hapus setelah diambil
        return {"sdp": answer}
    raise HTTPException(status_code=404, detail="Belum ada jawaban")

@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    list_key = f"signal:{req.device_id}:ice_{req.role}"
    await redis.lpush(list_key, json.dumps(req.candidate))
    await redis.expire(list_key, 300)
    return {"status": "ok"}

@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str, role: str):
    opposite_role = "child" if role == "parent" else "parent"
    list_key = f"signal:{device_id}:ice_{opposite_role}"
    
    # Ambil semua data
    candidates = await redis.lrange(list_key, 0, -1)
    
    if candidates:
        # PERBAIKAN: Gunakan ltrim (potong list) daripada delete, 
        # agar data baru yang masuk saat proses ini berjalan tidak ikut terhapus.
        await redis.ltrim(list_key, len(candidates), -1)
    
    return {"candidates": [json.loads(c) for c in candidates]}
