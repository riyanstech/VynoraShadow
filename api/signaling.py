import asyncio
import json
import time

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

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


async def _device_exists(device_id: str) -> bool:
    return bool(await redis.exists(f"device:{device_id}"))


# ============ RESET ============
@router.post("/api/signaling/reset/{device_id}")
async def reset_session(device_id: str):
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
    for suffix in ["offer", "answer", "ice_parent", "ice_child"]:
        await redis.delete(f"signal:{device_id}:{suffix}")
    await redis.rpush(f"signal:{device_id}:command", req.command)
    return {"status": "ok", "command": req.command}


@router.get("/api/signaling/command/{device_id}")
async def get_command(device_id: str, timeout: int = 8):
    # BLPOP menahan koneksi selama 'timeout' detik jika list kosong
    res = await redis.blpop(f"signal:{device_id}:command", timeout=timeout)
    if res:
        return {"command": res[1]}
    return {"command": None}


# ============ OFFER ============
@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    if not await _device_exists(req.device_id):
        raise HTTPException(status_code=404, detail="Device not found")
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.rpush(f"signal:{req.device_id}:offer", req.sdp)
    return {"status": "ok"}


@router.get("/api/signaling/offer")
async def get_offer(device_id: str, timeout: int = 8):
    res = await redis.blpop(f"signal:{device_id}:offer", timeout=timeout)
    if res:
        return {"sdp": res[1]}
    raise HTTPException(status_code=404, detail="Timeout menunggu offer")


# ============ ANSWER ============
@router.post("/api/signaling/answer")
async def submit_answer(req: OfferRequest):
    if not await _device_exists(req.device_id):
        raise HTTPException(status_code=404, detail="Device not found")
    await redis.rpush(f"signal:{req.device_id}:answer", req.sdp)
    return {"status": "ok"}


@router.get("/api/signaling/answer")
async def get_answer(device_id: str, timeout: int = 8):
    res = await redis.blpop(f"signal:{device_id}:answer", timeout=timeout)
    if res:
        return {"sdp": res[1]}
    raise HTTPException(status_code=404, detail="Timeout menunggu answer")


# ============ ICE ============
@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    list_key = f"signal:{req.device_id}:ice_{req.role}"
    await redis.rpush(list_key, json.dumps(req.candidate))
    return {"status": "ok"}


@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str, role: str, timeout: int = 8):
    opposite = "child" if role == "parent" else "parent"
    list_key = f"signal:{device_id}:ice_{opposite}"
    
    # Tahan koneksi (BLPOP) sampai ada ICE baru atau timeout
    res = await redis.blpop(list_key, timeout=timeout)
    candidates = []
    
    if res:
        candidates.append(json.loads(res[1]))
        # Ambil sisa ICE lain yang mungkin masuk bersamaan secara instan
        while True:
            more = await redis.lpop(list_key)
            if not more: break
            candidates.append(json.loads(more))
            
    return {"candidates": candidates}
