# api/index.py
import sys
import os

# ==============================================================================
# FIX VERCEL IMPORT ERROR
# Menambahkan direktori root proyek ke sys.path agar Vercel bisa mengenali
# modul di dalam folder 'api', 'config', dan 'bot'.
# ==============================================================================
current_dir = os.path.dirname(os.path.abspath(__file__))
root_dir = os.path.dirname(current_dir)
if root_dir not in sys.path:
    sys.path.insert(0, root_dir)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api import pair, signaling, devices, webhook

# Inisialisasi FastAPI
app = FastAPI(
    title="Vynora Remote API",
    description="Backend untuk Vynora Remote (Telegram Bot & WebRTC Signaling)",
    version="1.2.0"
)

# Konfigurasi CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Daftarkan Router
app.include_router(pair.router)
app.include_router(signaling.router)
app.include_router(devices.router)
app.include_router(webhook.router)

@app.get("/")
def read_root():
    return {
        "status": "success",
        "message": "Vynora Remote API is running",
        "version": "1.2.0"
    }

# Vercel membutuhkan variabel 'handler' atau 'app' untuk Serverless Function
handler = app
