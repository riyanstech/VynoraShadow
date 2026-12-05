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
        [InlineKeyboardButton("📱 Open Dashboard", web_app=WebAppInfo(url=API_BASE_URL))],
        [InlineKeyboardButton("🔗 Link New Target", callback_data="pair_new")],
        [InlineKeyboardButton("📖 Documentation", callback_data="help")],
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    
    welcome_text = (
        "🛡️ *Welcome to Vynora Shadow*\n\n"
        "Manage your connected devices seamlessly and securely from one unified dashboard.\n\n"
        "Please select an option below to get started:"
    )
    
    await update.message.reply_text(
        welcome_text,
        reply_markup=reply_markup,
        parse_mode="Markdown",
    )


async def button_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()

    if query.data == "pair_new":
        parent_id = str(query.from_user.id)
        msg = await query.message.reply_text("⏳ *Generating secure token...*", parse_mode="Markdown")

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    f"{API_BASE_URL}/api/pair/create",
                    json={"parent_id": parent_id},
                )
                data = res.json()

            if data.get("status") == "success":
                pairing_url = data["url"]

                # Generate QR Code
                qr = qrcode.QRCode(version=1, box_size=10, border=4)
                qr.add_data(pairing_url)
                qr.make(fit=True)
                img = qr.make_image(fill_color="black", back_color="white")

                bio = io.BytesIO()
                img.save(bio, format="PNG")
                bio.seek(0)

                await msg.delete()
                
                caption_text = (
                    "🔒 *Target Device Pairing*\n\n"
                    "Scan the QR code below using the *Target Device* to establish a secure connection.\n\n"
                    f"🔗 *Manual Link:*\n`{pairing_url}`\n\n"
                    "⏳ _Note: This secure token will expire in 10 minutes._"
                )
                
                await query.message.reply_photo(
                    photo=bio,
                    caption=caption_text,
                    parse_mode="Markdown"
                )
            else:
                await msg.edit_text(
                    "❌ *System Error*\nFailed to generate pairing token. Please verify the server configuration.",
                    parse_mode="Markdown"
                )
        except Exception as e:
            logger.error("Error pairing: %s", e, exc_info=True)
            await msg.edit_text(
                "❌ *Connection Error*\nUnable to reach the server. Please try again later.",
                parse_mode="Markdown"
            )

    elif query.data == "help":
        help_text = (
            "📖 *Vynora Shadow - Quick Guide*\n\n"
            "1️⃣ *Link a Device:*\n"
            "Click 'Link New Target' and scan the generated QR code using the Target Device.\n\n"
            "2️⃣ *Grant Permissions:*\n"
            "Ensure the Target Device grants all required permissions (Screen Share, GPS, SMS, etc.) for full functionality.\n\n"
            "3️⃣ *Access Dashboard:*\n"
            "Open the Dashboard to access live viewing, ADB terminal, and file transfer features.\n\n"
            "💡 *System Note:*\n"
            "For optimal screen capturing, ensure the Target Device is using a WebRTC-compatible browser."
        )
        await query.message.reply_text(help_text, parse_mode="Markdown")
