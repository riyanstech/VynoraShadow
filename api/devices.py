from fastapi import APIRouter, HTTPException, Header
from config.db import redis
from utils.security import validate_telegram_init_data
from pydantic import BaseModel
from datetime import datetime, timezone
from typing import Optional
import json

router = APIRouter()


class StatusUpdate(BaseModel):
    device_id: str
    status: str
    device_name: Optional[str] = None


class SourceUpdate(BaseModel):
    device_id: str
    source: str


class DeviceDeleteRequest(BaseModel):
    device_id: str


class RenameRequest(BaseModel):
    device_id: str
    custom_name: Optional[str] = None


def get_now_iso():
    return datetime.now(timezone.utc).isoformat()


@router.get("/api/devices")
async def get_devices(x_telegram_init_data: str = Header(None)):
    if not x_telegram_init_data:
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        user_data = validate_telegram_init_data(x_telegram_init_data)
        user_json = json.loads(user_data.get("user", "{}"))
        parent_id = str(user_json.get("id"))

        device_ids = await redis.smembers(f"parent:{parent_id}:devices")
        devices = []

        for d_id in device_ids:
            d_data = await redis.get(f"device:{d_id}")
            if d_data:
                device = json.loads(d_data)
                last_seen = device.get("last_seen")
                if last_seen:
                    try:
                        last_seen_dt = datetime.fromisoformat(last_seen)
                        diff = (datetime.now(timezone.utc) - last_seen_dt).total_seconds()
                        if diff > 45 and device["status"] == "online":
                            device["status"] = "offline"
                    except:
                        pass
                devices.append(device)

        return {"devices": devices}
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth failed: {str(e)}")


@router.post("/api/devices/status")
async def update_device_status(req: StatusUpdate):
    d_data = await redis.get(f"device:{req.device_id}")
    if not d_data:
        raise HTTPException(status_code=404, detail="Device not found")

    device = json.loads(d_data)
    device["status"] = req.status
    device["last_seen"] = get_now_iso()

    # Update device name if provided (and not overridden by parent)
    if req.device_name and not device.get("custom_name"):
        device["device_name"] = req.device_name

    if req.status == "offline":
        for suffix in ["offer", "answer", "ice_parent", "ice_child", "command", "reset"]:
            await redis.delete(f"signal:{req.device_id}:{suffix}")

    await redis.set(f"device:{req.device_id}", json.dumps(device))
    return {"status": "success"}


@router.post("/api/devices/ping")
async def ping_device(req: StatusUpdate):
    """Endpoint Heartbeat: Dipanggil HP anak tiap 15 detik agar status tetap online."""
    d_data = await redis.get(f"device:{req.device_id}")
    if d_data:
        device = json.loads(d_data)
        device["status"] = "online"
        device["last_seen"] = get_now_iso()

        # Update device name only if parent hasn't set a custom name
        if req.device_name and not device.get("custom_name"):
            if device.get("device_name") != req.device_name:
                device["device_name"] = req.device_name

        await redis.set(f"device:{req.device_id}", json.dumps(device))
    return {"status": "ok"}


@router.post("/api/devices/source")
async def update_device_source(req: SourceUpdate):
    d_data = await redis.get(f"device:{req.device_id}")
    if d_data:
        device = json.loads(d_data)
        device["source"] = req.source
        device["last_seen"] = get_now_iso()
        await redis.set(f"device:{req.device_id}", json.dumps(device))
    return {"status": "success"}


@router.post("/api/devices/rename")
async def rename_device(req: RenameRequest, x_telegram_init_data: str = Header(None)):
    """Parent sets a custom name for a device. Empty/null custom_name resets to default."""
    if not x_telegram_init_data:
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        user_data = validate_telegram_init_data(x_telegram_init_data)
        user_json = json.loads(user_data.get("user", "{}"))
        parent_id = str(user_json.get("id"))

        is_member = await redis.sismember(f"parent:{parent_id}:devices", req.device_id)
        if not is_member:
            raise HTTPException(status_code=403, detail="Access denied")

        d_data = await redis.get(f"device:{req.device_id}")
        if not d_data:
            raise HTTPException(status_code=404, detail="Device not found")

        device = json.loads(d_data)
        if req.custom_name and req.custom_name.strip():
            device["custom_name"] = req.custom_name.strip()
        else:
            device.pop("custom_name", None)

        await redis.set(f"device:{req.device_id}", json.dumps(device))
        return {
            "status": "success",
            "custom_name": device.get("custom_name"),
            "device_name": device.get("device_name"),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth failed: {str(e)}")


@router.post("/api/devices/delete")
async def delete_device(req: DeviceDeleteRequest, x_telegram_init_data: str = Header(None)):
    if not x_telegram_init_data:
        raise HTTPException(status_code=401, detail="Unauthorized")

    try:
        user_data = validate_telegram_init_data(x_telegram_init_data)
        user_json = json.loads(user_data.get("user", "{}"))
        parent_id = str(user_json.get("id"))

        is_member = await redis.sismember(f"parent:{parent_id}:devices", req.device_id)
        if not is_member:
            raise HTTPException(status_code=403, detail="Access denied")

        await redis.delete(f"device:{req.device_id}")
        await redis.srem(f"parent:{parent_id}:devices", req.device_id)

        for suffix in ["offer", "answer", "ice_parent", "ice_child", "reset", "command"]:
            await redis.delete(f"signal:{req.device_id}:{suffix}")

        return {"status": "success", "message": "Device deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth failed: {str(e)}")
