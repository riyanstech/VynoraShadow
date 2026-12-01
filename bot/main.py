import io
import logging

import httpx
import qrcode
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update, WebAppInfo
from telegram.ext import ContextTypes

from config.settings import settings

logger = logging.getLogger(__name__)

API_BASE_URL = settings.BASE_URL.rstrip("/")


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    keyboard = [
        [InlineKeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=API_BASE_URL))],
        [InlineKeyboardButton("➕ Pairing Perangkat Baru", callback_data="pair_new")],
        [InlineKeyboardButton("ℹ️ Bantuan", callback_data="help")],
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    await update.message.reply_text(
        "Selamat datang di *Vynora Remote*.\nSilakan pilih menu di bawah ini:",
        reply_markup=reply_markup,
        parse_mode="Markdown",
    )


async def button_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()

    if query.data == "pair_new":
        parent_id = str(query.from_user.id)
        msg = await query.message.reply_text("⏳ Sedang membuat QR Code...")

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    f"{API_BASE_URL}/api/pair/create",
                    json={"parent_id": parent_id},
                )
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
                    caption=(
                        "Pindai QR Code ini menggunakan HP Anak Anda.\n\n"
                        f"Link manual: {pairing_url}\n\n"
                        "Token berlaku 10 menit."
                    ),
                )
            else:
                await msg.edit_text(
                    "❌ Gagal membuat token. Pastikan URL Vercel benar."
                )
        except Exception as e:
            logger.error("Error pairing: %s", e, exc_info=True)
            await msg.edit_text("❌ Terjadi kesalahan sistem. Coba lagi nanti.")

    elif query.data == "help":
        help_text = (
            "*Panduan Vynora Remote:*\n\n"
            "1. Klik 'Pairing Perangkat Baru'.\n"
            "2. Scan QR Code yang muncul dengan HP Anak.\n"
            "3. Di HP Anak, klik 'Setujui' dan 'Mulai Berbagi Layar'.\n"
            "4. Buka Dashboard untuk melihat layar.\n\n"
            "*Catatan: HP Anak harus menggunakan browser yang mendukung Screen Capture "
            "(seperti Kiwi Browser).*"
        )
        await query.message.reply_text(help_text, parse_mode="Markdown")
