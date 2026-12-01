import io
import qrcode
import httpx
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo, ReplyKeyboardRemove # Tambahkan ReplyKeyboardRemove
from telegram.ext import ContextTypes
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
API_BASE_URL = settings.BASE_URL

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    miniapp_url = API_BASE_URL 
    
    keyboard = [
        [InlineKeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=miniapp_url))],
        [InlineKeyboardButton("➕ Pairing Perangkat Baru", callback_data="pair_new")],
        [InlineKeyboardButton("ℹ️ Bantuan", callback_data="help")]
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    
    # 1. Hapus Reply Keyboard lama (jika ada)
    await update.message.reply_text(
        "Memuat menu...",
        reply_markup=ReplyKeyboardRemove()
    )
    
    # 2. Kirim pesan utama dengan Inline Keyboard
    await update.message.reply_text(
        "Selamat datang di **Vynora Remote**.\nSilakan pilih menu di bawah ini:",
        reply_markup=reply_markup,
        parse_mode="Markdown"
    )
