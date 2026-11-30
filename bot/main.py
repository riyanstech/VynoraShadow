import io
import qrcode
import requests
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
from telegram.ext import ContextTypes
from config.settings import settings

API_BASE_URL = settings.BASE_URL

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [
        [InlineKeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=f"{API_BASE_URL}/miniapp"))],
        [InlineKeyboardButton("➕ Pairing Perangkat Baru", callback_data="pair_new")],
        [InlineKeyboardButton("ℹ️ Bantuan", callback_data="help")]
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    await update.message.reply_text(
        "Selamat datang di **Vynora Remote**.\nSilakan pilih menu di bawah ini:",
        reply_markup=reply_markup,
        parse_mode="Markdown"
    )

async def button_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    
    if query.data == "pair_new":
        parent_id = str(query.from_user.id)
        try:
            res = requests.post(f"{API_BASE_URL}/api/pair/create", json={"parent_id": parent_id})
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
                
                await query.message.reply_photo(
                    photo=bio, 
                    caption=f"Pindai QR Code ini menggunakan HP Anak Anda.\n\nLink manual: {pairing_url}\n\nToken berlaku 10 menit."
                )
            else:
                await query.message.reply_text("Gagal membuat token.")
        except Exception as e:
            await query.message.reply_text(f"Kesalahan: {str(e)}")
