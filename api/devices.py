from fastapi import APIRouter, HTTPException, Header
from config.db import redis
from utils.security import validate_telegram_init_data
from pydantic import BaseModel
from datetime import datetime, timezone
import json

router = APIRouter()

# ... (Kode existing StatusUpdate, SourceUpdate, DeviceDeleteRequest, dll tetap sama) ...

# ==========================================
# FITUR REMOTE TOOLS (Tanpa Screenshot)
# ==========================================

class ToolRequest(BaseModel):
    device_id: str
    tool: str  # Hanya 'apps' atau 'info'

class ToolResult(BaseModel):
    device_id: str
    tool: str
    data: str  # JSON string (bukan Base64 gambar)

@router.post("/api/devices/tool/request")
async def request_tool(req: ToolRequest):
    """Dipanggil oleh Bot Telegram untuk meminta HP Anak melakukan sesuatu"""
    # Simpan perintah di Redis (kedaluwarsa dalam 60 detik)
    await redis.setex(f"tool_cmd:{req.device_id}", 60, req.tool)
    return {"status": "queued", "tool": req.tool}

@router.get("/api/devices/tool/poll/{device_id}")
async def poll_tool_command(device_id: str):
    """Dipanggil oleh Aplikasi Android untuk mengecek perintah baru"""
    tool = await redis.get(f"tool_cmd:{device_id}")
    if tool:
        await redis.delete(f"tool_cmd:{device_id}")  # Hapus setelah diambil
        return {"tool": tool}
    return {"tool": None}

@router.post("/api/devices/tool/result")
async def submit_tool_result(req: ToolResult):
    """Dipanggil oleh Aplikasi Android setelah berhasil mengambil data"""
    # Simpan hasil di Redis (kedaluwarsa 120 detik agar Bot sempat mengambilnya)
    await redis.setex(f"tool_res:{req.device_id}:{req.tool}", 120, req.data)
    return {"status": "success"}

@router.get("/api/devices/tool/result/{device_id}/{tool}")
async def get_tool_result(device_id: str, tool: str):
    """Dipanggil oleh Bot Telegram untuk mengambil hasil dari HP Anak"""
    data = await redis.get(f"tool_res:{device_id}:{tool}")
    if data:
        await redis.delete(f"tool_res:{device_id}:{tool}") # Hapus setelah diambil
        return {"data": data}
    return {"data": None}
