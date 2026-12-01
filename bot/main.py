import io
import qrcode
import httpx
from telegram import Update, ReplyKeyboardMarkup, KeyboardButton, WebAppInfo
from telegram.ext import ContextTypes, MessageHandler, filters
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
API_BASE_URL = settings.BASE_URL

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    miniapp_url = API_BASE_URL 
    
    keyboard = [
        [KeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=miniapp_url))],
        [KeyboardButton("➕ Pairing Perangkat Baru")],
        [KeyboardButton("ℹ️ Bantuan")]
    ]
    reply_markup = ReplyKeyboardMarkup(keyboard, resize_keyboard=True, is_persistent=True)
    
    await update.message.reply_text(
        "Selamat datang di **Vynora Remote**.\nGunakan tombol di bawah ini:",
        reply_markup=reply_markup,
        parse_mode="Markdown"
    )

async def handle_messages(update: Update, context: ContextTypes.DEFAULT_TYPE):
    text = update.message.text
    if text == "➕ Pairing Perangkat Baru":
        parent_id = str(update.message.from_user.id)
        msg = await update.message.reply_text("⏳ Sedang membuat QR Code...")
        try:
            async with httpx.AsyncClient() as client:
                res = await client.post(f"{API_BASE_URL}/api/pair/create", json={"parent_id": parent_id})
                data = res.json()
            if data.get("status") == "success":
                pairing_url = data["url"]
                qr = qrcode.QRCode(version=1, box_size=10, border=4)
                qr.add_data(pairing_url)
                qr.make(fit=True)
                img = qr.make_image(fill_color="black", back_color="white")
                bio = io.BytesIO()
                img.save(bio, format="PNG")
                bio.seek(0)
                await msg.delete()
                await update.message.reply_photo(photo=bio, caption=f"Scan QR ini di HP Anak:\n{pairing_url}")
            else:
                await msg.edit_text("❌ Gagal membuat token.")
        except Exception as e:
            await msg.edit_text(f"❌ Error: {str(e)}")
    elif text == "ℹ️ Bantuan":
        await update.message.reply_text("Panduan:\n1. Klik Pairing.\n2. Scan di HP Anak.\n3. Klik Buka Dashboard.")
