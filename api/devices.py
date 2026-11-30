from fastapi import APIRouter, HTTPException, Header
from config.db import redis
from utils.security import validate_telegram_init_data
import json

router = APIRouter()

@router.get("/api/devices")
async def get_devices(x_telegram_init_data: str = Header(None)):
    if not x_telegram_init_data:
        raise HTTPException(status_code=401, detail="Unauthorized")
    
    try:
        # Validasi data dari Telegram
        user_data = validate_telegram_init_data(x_telegram_init_data)
        # Parsing user_id dari string JSON yang dikembalikan
        import json as json_lib
        user_json = json_lib.loads(user_data.get("user", "{}"))
        parent_id = str(user_json.get("id"))
        
        # Ambil list device_id milik parent ini
        device_ids = await redis.smembers(f"parent:{parent_id}:devices")
        
        devices = []
        for d_id in device_ids:
            d_data = await redis.get(f"device:{d_id}")
            if d_data:
                devices.append(json.loads(d_data))
                
        return {"devices": devices}
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth failed: {str(e)}")
