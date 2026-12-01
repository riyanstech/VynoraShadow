import io
import qrcode
import httpx
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo, ReplyKeyboardRemove
from telegram.ext import ContextTypes
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
API_BASE_URL = settings.BASE_URL

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    miniapp_url = API_BASE_URL 
    
    # 1. HAPUS REPLY KEYBOARD LAMA (Penyebab masalah Anda)
    # Telegram tidak mengizinkan ReplyKeyboardRemove dan InlineKeyboard dalam 1 pesan yang sama.
    # Jadi kita kirim pesan singkat ini terlebih dahulu untuk membersihkan UI.
    await update.message.reply_text(
        "⚙️ _Memperbarui antarmuka..._",
        reply_markup=ReplyKeyboardRemove(),
        parse_mode="Markdown"
    )
    
    # 2. TAMPILKAN MENU INLINE KEYBOARD (Seperti biasa)
    keyboard = [
        [InlineKeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=miniapp_url))],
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
        
        msg = await query.message.reply_text("⏳ Sedang membuat QR Code...")
        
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
                
                await query.message.reply_photo(
                    photo=bio, 
                    caption=f"Pindai QR Code ini menggunakan HP Anak Anda.\n\nLink manual: {pairing_url}\n\nToken berlaku 10 menit."
                )
            else:
                await msg.edit_text("❌ Gagal membuat token. Pastikan URL Vercel benar.")
        except Exception as e:
            logger.error(f"Error pairing: {e}")
            await msg.edit_text(f"❌ Terjadi kesalahan sistem: {str(e)}")

    elif query.data == "help":
        help_text = (
            "**Panduan Vynora Remote:**\n\n"
            "1. Klik 'Pairing Perangkat Baru'.\n"
            "2. Scan QR Code yang muncul dengan HP Anak.\n"
            "3. Di HP Anak, klik 'Setujui' dan 'Mulai Berbagi Layar'.\n"
            "4. Buka Dashboard untuk melihat layar.\n\n"
            "*Catatan: HP Anak harus menggunakan browser yang mendukung Screen Capture (seperti Kiwi Browser).*"
        )
        await query.message.reply_text(help_text, parse_mode="Markdown")
