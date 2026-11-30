from fastapi import APIRouter, Request, Header, HTTPException
from telegram import Update
from telegram.ext import Application, CommandHandler, CallbackQueryHandler
from bot.main import start, button_handler
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
router = APIRouter()

# Inisialisasi Application
telegram_app = Application.builder().token(settings.TELEGRAM_BOT_TOKEN).build()
telegram_app.add_handler(CommandHandler("start", start))
telegram_app.add_handler(CallbackQueryHandler(button_handler))

@router.post("/api/webhook")
async def telegram_webhook(request: Request, x_telegram_bot_api_secret_token: str = Header(None)):
    try:
        # 1. Inisialisasi Application (wajib untuk PTB v20+ di serverless)
        await telegram_app.initialize()
        
        # 2. Parse data dari Telegram
        data = await request.json()
        update = Update.de_json(data, telegram_app.bot)
        
        # 3. Proses update
        await telegram_app.process_update(update)
        
        # 4. Shutdown setelah selesai (bersihkan resource)
        await telegram_app.shutdown()
        
        return {"status": "ok"}
    except Exception as e:
        logger.error(f"Error processing webhook: {e}", exc_info=True)
        # Tetap kembalikan 200 agar Telegram tidak mengirim ulang terus-menerus
        return {"status": "error", "detail": str(e)}
