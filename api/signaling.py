from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import json
import asyncio
import time
from config.db import redis

router = APIRouter()

class OfferRequest(BaseModel):
    device_id: str
    sdp: str

class IceRequest(BaseModel):
    device_id: str
    candidate: dict
    role: str

class CommandRequest(BaseModel):
    command: str


# ============ RESET ============
@router.post("/api/signaling/reset/{device_id}")
async def reset_session(device_id: str):
    # Hapus SEMUA data signaling lama
    for suffix in ["offer", "answer", "ice_parent", "ice_child", "command"]:
        await redis.delete(f"signal:{device_id}:{suffix}")
    await redis.setex(f"signal:{device_id}:reset", 60, "1")
    return {"status": "reset_requested"}


@router.get("/api/signaling/reset/{device_id}")
async def check_reset(device_id: str):
    is_reset = await redis.get(f"signal:{device_id}:reset")
    if is_reset:
        await redis.delete(f"signal:{device_id}:reset")
        return {"reset": True}
    return {"reset": False}


# ============ COMMAND ============
@router.post("/api/signaling/command/{device_id}")
async def send_command(device_id: str, req: CommandRequest):
    # Clear sinyal lama (wajib agar switch source fresh)
    for suffix in ["offer", "answer", "ice_parent", "ice_child"]:
        await redis.delete(f"signal:{device_id}:{suffix}")
    await redis.setex(f"signal:{device_id}:command", 30, req.command)
    return {"status": "ok", "command": req.command}


@router.get("/api/signaling/command/{device_id}")
async def get_command(device_id: str):
    cmd = await redis.get(f"signal:{device_id}:command")
    if cmd:
        await redis.delete(f"signal:{device_id}:command")
        return {"command": cmd}
    return {"command": None}


# ============ OFFER (LONG-POLL) ============
@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}


@router.get("/api/signaling/offer")
async def get_offer(device_id: str, timeout: int = 8):
    """
    LONG-POLL: menunggu offer tersedia, balikkan secepatnya.
    Jauh lebih cepat dari short-poll karena parent langsung dapat
    notifikasi begitu child submit offer.
    """
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        # Atomic: ambil + hapus sekaligus (mencegah race condition)
        pipe = redis.pipeline()
        pipe.get(f"signal:{device_id}:offer")
        pipe.delete(f"signal:{device_id}:offer")
        results = await pipe.exec()
        offer = results[0]

        if offer:
            return {"sdp": offer}

        # Cek lagi setiap 100ms
        await asyncio.sleep(0.1)

    raise HTTPException(status_code=404, detail="Timeout menunggu offer")


# ============ ANSWER (LONG-POLL) ============
@router.post("/api/signaling/answer")
async def submit_answer(req: OfferRequest):
    await redis.setex(f"signal:{req.device_id}:answer", 300, req.sdp)
    return {"status": "ok"}


@router.get("/api/signaling/answer")
async def get_answer(device_id: str, timeout: int = 8):
    """LONG-POLL: menunggu answer dari parent."""
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        pipe = redis.pipeline()
        pipe.get(f"signal:{device_id}:answer")
        pipe.delete(f"signal:{device_id}:answer")
        results = await pipe.exec()
        answer = results[0]

        if answer:
            return {"sdp": answer}

        await asyncio.sleep(0.1)

    raise HTTPException(status_code=404, detail="Timeout menunggu answer")


# ============ ICE ============
@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    list_key = f"signal:{req.device_id}:ice_{req.role}"
    await redis.lpush(list_key, json.dumps(req.candidate))
    await redis.expire(list_key, 300)
    return {"status": "ok"}


@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str, role: str, timeout: int = 2):
    """
    LONG-POLL singkat untuk ICE. Timeout 2 detik agar client cepat
    tahu kalau tidak ada candidate baru (bisa retry cepat).
    """
    opposite_role = "child" if role == "parent" else "parent"
    list_key = f"signal:{device_id}:ice_{opposite_role}"

    start = time.monotonic()
    while time.monotonic() - start < timeout:
        pipe = redis.pipeline()
        pipe.lrange(list_key, 0, -1)
        pipe.delete(list_key)
        results = await pipe.exec()
        raws = results[0] or []

        if raws:
            return {"candidates": [json.loads(r) for r in raws]}

        await asyncio.sleep(0.1)

    return {"candidates": []}
