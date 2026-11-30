from fastapi import APIRouter, Request, Header
from telegram import Update
from telegram.ext import Application, CommandHandler, CallbackQueryHandler
from bot.main import start, button_handler
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
router = APIRouter()

telegram_app = Application.builder().token(settings.TELEGRAM_BOT_TOKEN).build()
telegram_app.add_handler(CommandHandler("start", start))
telegram_app.add_handler(CallbackQueryHandler(button_handler))

@router.post("/api/webhook")
async def telegram_webhook(request: Request, x_telegram_bot_api_secret_token: str = Header(None)):
    try:
        await telegram_app.initialize()
        data = await request.json()
        update = Update.de_json(data, telegram_app.bot)
        await telegram_app.process_update(update)
        return {"status": "ok"}
    except Exception as e:
        logger.error(f"Error processing webhook: {e}", exc_info=True)
        return {"status": "error", "detail": str(e)}
