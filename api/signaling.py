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

@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    """HP Anak mengirim SDP Offer"""
    # Simpan offer di Redis, TTL 5 menit
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}

@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    """HP Anak atau Orang Tua mengirim ICE Candidate"""
    # Simpan candidate di list Redis
    await redis.lpush(f"signal:{req.device_id}:ice", json.dumps(req.candidate))
    await redis.expire(f"signal:{req.device_id}:ice", 300)
    return {"status": "ok"}


@router.get("/api/signaling/answer")
async def get_answer(device_id: str):
    """Dipanggil oleh HP Anak untuk mengecek apakah Orang Tua sudah menjawab"""
    answer = await redis.get(f"signal:{device_id}:answer")
    if answer:
        # Hapus setelah dibaca agar tidak diproses dua kali
        await redis.delete(f"signal:{device_id}:answer")
        return {"sdp": answer}
    raise HTTPException(status_code=404, detail="Belum ada jawaban")

# ... (kode sebelumnya tetap ada)

@router.get("/api/signaling/offer")
async def get_offer(device_id: str):
    """Mini App (Orang Tua) mengambil SDP Offer dari HP Anak"""
    offer = await redis.get(f"signal:{device_id}:offer")
    if not offer:
        raise HTTPException(status_code=404, detail="Offer belum tersedia")
    return {"sdp": offer}

@router.post("/api/signaling/answer")
async def submit_answer(req: OfferRequest): # Menggunakan model yang sama dengan OfferRequest
    """Mini App (Orang Tua) mengirim SDP Answer ke HP Anak"""
    await redis.setex(f"signal:{req.device_id}:answer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str):
    """Orang Tua mengambil ICE Candidates dari HP Anak"""
    # Ambil semua antrean, lalu hapus
    candidates = await redis.lrange(f"signal:{device_id}:ice", 0, -1)
    if candidates:
        await redis.delete(f"signal:{device_id}:ice")
    
    # Parse dari string JSON ke dict
    return {"candidates": [json.loads(c) for c in candidates]}
