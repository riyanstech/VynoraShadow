from fastapi import APIRouter, Request, Header, HTTPException
from telegram import Update
from telegram.ext import Application, CommandHandler, CallbackQueryHandler
from bot.main import start, button_handler # Import fungsi dari bot/main.py
from config.settings import settings

router = APIRouter()

# Inisialisasi Bot Application
# (Kita gunakan ini hanya untuk memproses update, bukan untuk polling)
telegram_app = Application.builder().token(settings.TELEGRAM_BOT_TOKEN).build()
telegram_app.add_handler(CommandHandler("start", start))
telegram_app.add_handler(CallbackQueryHandler(button_handler))

@router.post("/api/webhook")
async def telegram_webhook(request: Request, x_telegram_bot_api_secret_token: str = Header(None)):
    """
    Endpoint ini akan dipanggil oleh server Telegram setiap kali ada pesan masuk.
    """
    # Opsional: Validasi secret token jika kamu mengaturnya di setWebhook
    # if x_telegram_bot_api_secret_token != settings.TELEGRAM_BOT_TOKEN:
    #     raise HTTPException(status_code=403, detail="Invalid secret token")

    try:
        data = await request.json()
        update = Update.de_json(data, telegram_app.bot)
        
        # Proses update secara asynchronous
        await telegram_app.process_update(update)
        
        return {"status": "ok"}
    except Exception as e:
        print(f"Error processing webhook: {e}")
        return {"status": "error"}
