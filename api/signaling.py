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

class RemoteCommand(BaseModel):
    device_id: str
    command_type: str
    payload: str = ""

# ============ RESET & COMMAND ============
@router.post("/api/signaling/reset/{device_id}")
async def reset_session(device_id: str):
    for suffix in ["offer", "answer", "ice_parent", "ice_child", "command", "remote_cmd"]:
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

@router.post("/api/signaling/command/{device_id}")
async def send_command(device_id: str, req: CommandRequest):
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

# ============ REMOTE ADMIN COMMAND ============
@router.post("/api/signaling/remote")
async def send_remote_command(req: RemoteCommand):
    cmd_data = {"command_type": req.command_type, "payload": req.payload}
    await redis.setex(f"signal:{req.device_id}:remote_cmd", 60, json.dumps(cmd_data))
    return {"status": "ok"}

@router.get("/api/signaling/remote/{device_id}")
async def get_remote_command(device_id: str):
    data = await redis.get(f"signal:{device_id}:remote_cmd")
    if data:
        await redis.delete(f"signal:{device_id}:remote_cmd")
        return json.loads(data)
    return {"command_type": "none"}

# ============ WEBRTC SIGNALING ============
@router.post("/api/signaling/offer")
async def submit_offer(req: OfferRequest):
    await redis.delete(f"signal:{req.device_id}:answer")
    await redis.setex(f"signal:{req.device_id}:offer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/offer")
async def get_offer(device_id: str, timeout: int = 8):
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        pipe = redis.pipeline()
        pipe.get(f"signal:{device_id}:offer")
        pipe.delete(f"signal:{device_id}:offer")
        results = await pipe.exec()
        if results[0]: return {"sdp": results[0]}
        await asyncio.sleep(0.1)
    raise HTTPException(status_code=404, detail="Timeout menunggu offer")

@router.post("/api/signaling/answer")
async def submit_answer(req: OfferRequest):
    await redis.setex(f"signal:{req.device_id}:answer", 300, req.sdp)
    return {"status": "ok"}

@router.get("/api/signaling/answer")
async def get_answer(device_id: str, timeout: int = 8):
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        pipe = redis.pipeline()
        pipe.get(f"signal:{device_id}:answer")
        pipe.delete(f"signal:{device_id}:answer")
        results = await pipe.exec()
        if results[0]: return {"sdp": results[0]}
        await asyncio.sleep(0.1)
    raise HTTPException(status_code=404, detail="Timeout menunggu answer")

@router.post("/api/signaling/ice")
async def submit_ice(req: IceRequest):
    list_key = f"signal:{req.device_id}:ice_{req.role}"
    await redis.lpush(list_key, json.dumps(req.candidate))
    await redis.expire(list_key, 300)
    return {"status": "ok"}

@router.get("/api/signaling/ice/{device_id}")
async def get_ice_candidates(device_id: str, role: str, timeout: int = 2):
    opposite_role = "child" if role == "parent" else "parent"
    list_key = f"signal:{device_id}:ice_{opposite_role}"
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        pipe = redis.pipeline()
        pipe.lrange(list_key, 0, -1)
        pipe.delete(list_key)
        results = await pipe.exec()
        raws = results[0] or []
        if raws: return {"candidates": [json.loads(r) for r in raws]}
        await asyncio.sleep(0.1)
    return {"candidates": []}
