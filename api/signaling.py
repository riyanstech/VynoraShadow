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
    role: str  # "parent" | "child"


class CommandRequest(BaseModel):
    command: str  # "screen" | "camera_front" | "camera_back" | "stop"


# ============ RESET (Parent minta Child bikin offer baru) ============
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


# ============ COMMAND (Parent -> Child: ganti source) ============
@router.post("/api/signaling/command/{device_id}")
async def send_command(device_id: str, req: CommandRequest):
    """Parent kirim perintah ganti source. Disimpan 30 detik."""
    await redis.setex(f"signal:{device_id}:command", 30, req.command)
    return {"status": "ok", "command": req.command}


@router.get("/api/signaling/command/{device_id}")
async def get_command(device_id: str):
    """Child polling. Auto-delete setelah dibaca."""
    cmd = await redis.get(f"signal:{device_id}:command")
    if cmd:
        await redis.delete(f"signal:{device_id}:command")
        return {"command": cmd}
    return {"command": None}


# ============ OFFER ============
@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.delete(f"signal:{req.device_id}:ice_parent")
    await redis.delete(f"signal:{req.device_id}:ice_child")
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}


@router.get("/api/signaling/offer")
async def get_offer(device_id: str):
    offer = await redis.get(f"signal:{device_id}:offer")
    if not offer:
        raise HTTPException(status_code=404, detail="Menunggu HP Anak membuat koneksi baru...")
    return {"sdp": offer}


# ============ ANSWER ============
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


# ============ ICE ============
@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    list_key = f"signal:{req.device_id}:ice_{req.role}"
    await redis.lpush(list_key, json.dumps(req.candidate))
    await redis.expire(list_key, 300)
    return {"status": "ok"}


@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str, role: str):
    """
    FIX: Pakai pipeline untuk ambil+hapus secara atomik.
    Sebelumnya lrange+ltrim rawan race condition.
    """
    opposite_role = "child" if role == "parent" else "parent"
    list_key = f"signal:{device_id}:ice_{opposite_role}"

    pipe = redis.pipeline()
    pipe.lrange(list_key, 0, -1)
    pipe.delete(list_key)
    results = await pipe.exec()
    raws = results[0] or []

    return {"candidates": [json.loads(r) for r in raws]}
