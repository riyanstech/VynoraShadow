import json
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
    await redis.rpush(f"cmd:{req.device_id}:queue", json.dumps(cmd_data))
    return {"status": "sent"}

@router.get("/api/terminal/result/{device_id}")
async def get_command_result(device_id: str, timeout: int = 8):
    res = await redis.blpop(f"cmd:{device_id}:result", timeout=timeout)
    if res:
        return json.loads(res[1])
    return {"status": "timeout", "output": "HP Anak tidak merespons perintah."}

@router.get("/api/terminal/poll/{device_id}")
async def poll_command(device_id: str, timeout: int = 8):
    # BLPOP menahan koneksi HP anak sampai ada perintah baru
    res = await redis.blpop(f"cmd:{device_id}:queue", timeout=timeout)
    if res:
        return {"has_command": True, "data": json.loads(res[1])}
    return {"has_command": False}

@router.post("/api/terminal/return")
async def return_result(req: CommandResult):
    res_data = {"status": req.status, "output": req.output}
    await redis.rpush(f"cmd:{req.device_id}:result", json.dumps(res_data))
    return {"status": "ok"}
