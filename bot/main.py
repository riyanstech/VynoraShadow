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
    
    # ✅ MENGGUNAKAN REPLY KEYBOARD (Gaya Native Telegram)
    keyboard = [
        [KeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=miniapp_url))],
        [KeyboardButton("➕ Pairing Perangkat Baru")],
        [KeyboardButton("ℹ️ Bantuan")]
    ]
    
    # resize_keyboard=True agar keyboard menyesuaikan ukuran layar HP
    reply_markup = ReplyKeyboardMarkup(keyboard, resize_keyboard=True, is_persistent=True)
    
    welcome_text = (
        "Selamat datang di **Vynora Remote**.\n\n"
        "Gunakan tombol di bawah ini untuk mengelola perangkat anak Anda."
    )
    
    await update.message.reply_text(
        welcome_text,
        reply_markup=reply_markup,
        parse_mode="Markdown"
    )

async def handle_messages(update: Update, context: ContextTypes.DEFAULT_TYPE):
    """Menangani klik pada Reply Keyboard"""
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
                await update.message.reply_photo(
                    photo=bio, 
                    caption=f"Pindai QR Code ini menggunakan HP Anak Anda.\n\nLink manual: {pairing_url}\n\nToken berlaku 10 menit."
                )
            else:
                await msg.edit_text("❌ Gagal membuat token.")
        except Exception as e:
            logger.error(f"Error pairing: {e}")
            await msg.edit_text(f"❌ Terjadi kesalahan sistem: {str(e)}")

    elif text == "ℹ️ Bantuan":
        help_text = (
            "**Panduan Vynora Remote:**\n\n"
            "1. Klik 'Pairing Perangkat Baru'.\n"
            "2. Scan QR Code yang muncul dengan HP Anak.\n"
            "3. Di HP Anak, klik 'Mulai Berbagi' dan izinkan akses layar.\n"
            "4. Klik 'Buka Dashboard' untuk melihat layar HP Anak.\n\n"
            "*Catatan: Pastikan HP Anak menggunakan jaringan internet yang stabil.*"
        )
        await update.message.reply_text(help_text, parse_mode="Markdown")
