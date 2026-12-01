import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from config.db import redis
from config.settings import settings

router = APIRouter()


class CreatePairRequest(BaseModel):
    parent_id: str


class ValidatePairRequest(BaseModel):
    token: str


class DeviceInfoModel(BaseModel):
    name: str
    browser: str


@router.post("/api/pair/create")
async def create_pairing_token(req: CreatePairRequest):
    token = str(uuid.uuid4())[:8].upper()
    data = {"parent_id": req.parent_id, "status": "pending"}
    await redis.setex(f"pair:{token}", 600, json.dumps(data))

    pairing_url = f"{settings.BASE_URL.rstrip('/')}/device/?token={token}"
    return {"status": "success", "token": token, "url": pairing_url}


@router.post("/api/pair/validate")
async def validate_pairing_token(req: ValidatePairRequest):
    data_str = await redis.get(f"pair:{req.token}")
    if not data_str:
        raise HTTPException(
            status_code=404, detail="Token tidak valid atau sudah kedaluwarsa"
        )

    data = json.loads(data_str)
    return {"status": "valid", "parent_id": data["parent_id"]}


@router.post("/api/pair/confirm")
async def confirm_pairing(token: str, device_info: DeviceInfoModel):
    data_str = await redis.get(f"pair:{token}")
    if not data_str:
        raise HTTPException(status_code=404, detail="Token kedaluwarsa")

    data = json.loads(data_str)
    parent_id = data["parent_id"]
    device_id = str(uuid.uuid4())

    device_data = {
        "device_id": device_id,
        "parent_id": parent_id,
        "device_name": device_info.name,
        "browser": device_info.browser,
        "status": "offline",
        "source": "screen",
        "last_seen": datetime.now(timezone.utc).isoformat(),
    }
    await redis.set(f"device:{device_id}", json.dumps(device_data))
    await redis.sadd(f"parent:{parent_id}:devices", device_id)
    await redis.delete(f"pair:{token}")

    return {"status": "success", "device_id": device_id}
