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
    """
    Dipanggil Orang Tua saat membuka Mini App.
    Menghapus semua sisa sesi lama (Offer, Answer, ICE) agar bersih total.
    """
    await redis.setex(f"signal:{device_id}:reset", 60, "1")
    await redis.delete(f"signal:{device_id}:offer") # HAPUS OFFER LAMA (KUNCI UTAMA)
    await redis.delete(f"signal:{device_id}:answer")
    await redis.delete(f"signal:{device_id}:ice_parent")
    await redis.delete(f"signal:{device_id}:ice_child")
    return {"status": "reset_requested"}

@router.get("/api/signaling/reset/{device_id}")
async def check_reset(device_id: str):
    """Dicek oleh HP Anak. Jika True, HP Anak wajib buat WebRTC baru."""
    is_reset = await redis.get(f"signal:{device_id}:reset")
    if is_reset:
        await redis.delete(f"signal:{device_id}:reset")
        return {"reset": True}
    return {"reset": False}

@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    """HP Anak mengirim SDP Offer baru"""
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.delete(f"signal:{req.device_id}:ice_parent")
    await redis.delete(f"signal:{req.device_id}:ice_child")
    
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/offer")
async def get_offer(device_id: str):
    """Mini App mengambil SDP Offer. Akan error 404 jika HP Anak belum buat offer baru."""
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
        await redis.delete(f"signal:{device_id}:answer")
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
    
    candidates = await redis.lrange(list_key, 0, -1)
    if candidates:
        await redis.delete(list_key)
    
    return {"candidates": [json.loads(c) for c in candidates]}
