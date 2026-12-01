import json
import asyncio
import time
from fastapi import APIRouter
from pydantic import BaseModel
from config.db import redis

router = APIRouter()

class CommandPayload(BaseModel):
    device_id: str
    action: str
    payload: dict = {}

class CommandResult(BaseModel):
    device_id: str
    status: str
    output: str

@router.post("/api/terminal/send")
async def send_command(req: CommandPayload):
    cmd_data = {"action": req.action, "payload": req.payload}
    
    # KUNCI PERBAIKAN: Hapus hasil lama sebelum mengirim perintah baru
    await redis.delete(f"cmd:{req.device_id}:result")
    
    await redis.rpush(f"cmd:{req.device_id}:queue", json.dumps(cmd_data))
    return {"status": "sent"}

@router.get("/api/terminal/result/{device_id}")
async def get_command_result(device_id: str, timeout: int = 10):
    start_t = time.monotonic()
    while time.monotonic() - start_t < timeout:
        res = await redis.lpop(f"cmd:{device_id}:result")
        if res:
            return json.loads(res)
        await asyncio.sleep(1)
    return {"status": "timeout", "output": "Target tidak merespons perintah."}

@router.get("/api/terminal/poll/{device_id}")
async def poll_command(device_id: str, timeout: int = 8):
    start_t = time.monotonic()
    while time.monotonic() - start_t < timeout:
        res = await redis.lpop(f"cmd:{device_id}:queue")
        if res:
            return {"has_command": True, "data": json.loads(res)}
        await asyncio.sleep(1)
    return {"has_command": False}

@router.post("/api/terminal/return")
async def return_result(req: CommandResult):
    res_data = {"status": req.status, "output": req.output}
    await redis.rpush(f"cmd:{req.device_id}:result", json.dumps(res_data))
    return {"status": "ok"}
