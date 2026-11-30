from fastapi import APIRouter, HTTPException, Header
from config.db import redis
from utils.security import validate_telegram_init_data
from pydantic import BaseModel
from datetime import datetime
import json

router = APIRouter()


class StatusUpdate(BaseModel):
    device_id: str
    status: str  # 'online' | 'offline'


class SourceUpdate(BaseModel):
    device_id: str
    source: str  # 'screen' | 'camera_front' | 'camera_back'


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
                devices.append(json.loads(d_data))

        return {"devices": devices}
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth failed: {str(e)}")


@router.post("/api/devices/status")
async def update_device_status(req: StatusUpdate):
    """Dipanggil HP Anak untuk update status online/offline"""
    d_data = await redis.get(f"device:{req.device_id}")
    if not d_data:
        raise HTTPException(status_code=404, detail="Device not found")

    device = json.loads(d_data)
    device["status"] = req.status
    device["last_seen"] = datetime.utcnow().isoformat()

    await redis.set(f"device:{req.device_id}", json.dumps(device))
    return {"status": "success"}


@router.post("/api/devices/source")
async def update_device_source(req: SourceUpdate):
    """Dipanggil HP Anak setiap kali ganti source (screen/camera)."""
    d_data = await redis.get(f"device:{req.device_id}")
    if not d_data:
        raise HTTPException(status_code=404, detail="Device not found")

    device = json.loads(d_data)
    device["source"] = req.source
    device["last_seen"] = datetime.utcnow().isoformat()

    await redis.set(f"device:{req.device_id}", json.dumps(device))
    return {"status": "success"}


@router.delete("/api/devices/{device_id}")
async def delete_device(device_id: str, x_telegram_init_data: str = Header(None)):
    """Dipanggil oleh Mini App untuk menghapus perangkat"""
    if not x_telegram_init_data:
        raise HTTPException(status_code=401, detail="Unauthorized")

    try:
        user_data = validate_telegram_init_data(x_telegram_init_data)
        user_json = json.loads(user_data.get("user", "{}"))
        parent_id = str(user_json.get("id"))

        is_member = await redis.sismember(f"parent:{parent_id}:devices", device_id)
        if not is_member:
            raise HTTPException(status_code=403, detail="Akses ditolak")

        # Hapus data perangkat
        await redis.delete(f"device:{device_id}")
        await redis.srem(f"parent:{parent_id}:devices", device_id)

        # Bersihkan data sinyal yang tertinggal
        for suffix in ["offer", "answer", "ice_parent", "ice_child", "reset", "command"]:
            await redis.delete(f"signal:{device_id}:{suffix}")

        return {"status": "success", "message": "Perangkat berhasil dihapus"}
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth failed: {str(e)}")
