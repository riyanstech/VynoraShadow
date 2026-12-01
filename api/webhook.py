import logging

from fastapi import APIRouter, Header, Request
from telegram import Update
from telegram.ext import Application, CallbackQueryHandler, CommandHandler

from bot.main import button_handler, start
from config.settings import settings

logger = logging.getLogger(__name__)
router = APIRouter()

# Webhook mode: Updater=None agar tidak ada polling process.
telegram_app = (
    Application.builder()
    .token(settings.TELEGRAM_BOT_TOKEN)
    .updater(None)
    .build()
)
telegram_app.add_handler(CommandHandler("start", start))
telegram_app.add_handler(CallbackQueryHandler(button_handler))

_initialized = False


async def _ensure_initialized() -> None:
    """Inisialisasi Application satu kali saja (idempotent, aman untuk cold-start)."""
    global _initialized
    if not _initialized:
        await telegram_app.initialize()
        _initialized = True


@router.post("/api/webhook")
async def telegram_webhook(
    request: Request,
    x_telegram_bot_api_secret_token: str = Header(None),
):
    try:
        await _ensure_initialized()
        data = await request.json()
        update = Update.de_json(data, telegram_app.bot)
        await telegram_app.process_update(update)
        return {"status": "ok"}
    except Exception as e:
        logger.error("Error processing webhook: %s", e, exc_info=True)
        return {"status": "error"}
