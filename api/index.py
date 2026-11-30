from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api import pair, signaling, devices

app = FastAPI()

# Izinkan akses dari frontend (Vercel/Telegram)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Di produksi, ganti dengan domain Vercel Anda
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(pair.router)
app.include_router(signaling.router)
app.include_router(devices.router)

@app.get("/")
def read_root():
    return {"status": "Vynora Remote API is running"}
