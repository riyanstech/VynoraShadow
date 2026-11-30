import os
from dotenv import load_dotenv

load_dotenv()

class Settings:
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    UPSTASH_REDIS_REST_URL: str = os.getenv("UPSTASH_REDIS_REST_URL", "")
    UPSTASH_REDIS_REST_TOKEN: str = os.getenv("UPSTASH_REDIS_REST_TOKEN", "")
    BASE_URL: str = os.getenv("BASE_URL", "http://localhost:3000")
    STUN_SERVER: str = os.getenv("STUN_SERVER", "stun:stun.l.google.com:19302")

settings = Settings()
