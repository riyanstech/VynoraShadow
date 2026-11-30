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
