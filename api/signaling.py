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
    role: str # 'parent' atau 'child'

@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    """HP Anak mengirim SDP Offer"""
    # BERSIHKAN SINYAL LAMA SEBELUM MEMULAI SESI BARU
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.delete(f"signal:{req.device_id}:ice_parent")
    await redis.delete(f"signal:{req.device_id}:ice_child")
    
    # Simpan offer baru
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/offer")
async def get_offer(device_id: str):
    """Mini App (Orang Tua) mengambil SDP Offer dari HP Anak"""
    offer = await redis.get(f"signal:{device_id}:offer")
    if not offer:
        raise HTTPException(status_code=404, detail="Offer belum tersedia")
    return {"sdp": offer}

@router.post("/api/signaling/answer")
async def submit_answer(req: OfferRequest):
    """Mini App (Orang Tua) mengirim SDP Answer ke HP Anak"""
    await redis.setex(f"signal:{req.device_id}:answer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/answer")
async def get_answer(device_id: str):
    """Dipanggil oleh HP Anak untuk mengecek jawaban dari Orang Tua"""
    answer = await redis.get(f"signal:{device_id}:answer")
    if answer:
        await redis.delete(f"signal:{device_id}:answer")
        return {"sdp": answer}
    raise HTTPException(status_code=404, detail="Belum ada jawaban")

@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    """Menyimpan ICE Candidate berdasarkan role (parent/child)"""
    list_key = f"signal:{req.device_id}:ice_{req.role}"
    await redis.lpush(list_key, json.dumps(req.candidate))
    await redis.expire(list_key, 300)
    return {"status": "ok"}

@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str, role: str):
    """
    Mengambil ICE Candidate. 
    Jika role=parent, maka ambil milik child. Jika role=child, ambil milik parent.
    """
    opposite_role = "child" if role == "parent" else "parent"
    list_key = f"signal:{device_id}:ice_{opposite_role}"
    
    candidates = await redis.lrange(list_key, 0, -1)
    if candidates:
        await redis.delete(list_key)
    
    return {"candidates": [json.loads(c) for c in candidates]}
