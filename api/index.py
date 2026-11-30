# api/index.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api import pair, signaling, devices, webhook # Import webhook

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(pair.router)
app.include_router(signaling.router)
app.include_router(devices.router)
app.include_router(webhook.router) # Tambahkan ini

@app.get("/")
def read_root():
    return {"status": "Vynora Remote API is running"}
