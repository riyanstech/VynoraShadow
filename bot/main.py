import io
import qrcode
import httpx
import asyncio
import json
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo, ReplyKeyboardRemove
from telegram.ext import ContextTypes
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
API_BASE_URL = settings.BASE_URL

async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    miniapp_url = API_BASE_URL 
    
    # Hapus reply keyboard lama
    await update.message.reply_text("⚙️ _Memuat menu..._", reply_markup=ReplyKeyboardRemove(), parse_mode="Markdown")
    
    keyboard = [
        [InlineKeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=miniapp_url))],
        [InlineKeyboardButton("➕ Pairing Perangkat Baru", callback_data="pair_new")],
        [InlineKeyboardButton("🛠️ Remote Tools", callback_data="menu_tools")],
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
    parent_id = str(query.from_user.id)
    
    if query.data == "menu_tools":
        # Tampilkan menu alat (Tanpa Screenshot)
        keyboard = [
            [InlineKeyboardButton("📱 Lihat Aplikasi Terinstall", callback_data="tool_apps")],
            [InlineKeyboardButton("🔋 Info Baterai & Perangkat", callback_data="tool_info")],
            [InlineKeyboardButton("⬅️ Kembali", callback_data="menu_main")]
        ]
        await query.message.edit_text("Pilih alat yang ingin digunakan:", reply_markup=InlineKeyboardMarkup(keyboard))
        
    elif query.data == "menu_main":
        keyboard = [
            [InlineKeyboardButton("📱 Buka Dashboard", web_app=WebAppInfo(url=API_BASE_URL))],
            [InlineKeyboardButton("➕ Pairing Perangkat Baru", callback_data="pair_new")],
            [InlineKeyboardButton("🛠️ Remote Tools", callback_data="menu_tools")],
            [InlineKeyboardButton("ℹ️ Bantuan", callback_data="help")]
        ]
        await query.message.edit_text("Selamat datang di **Vynora Remote**.", reply_markup=InlineKeyboardMarkup(keyboard), parse_mode="Markdown")

    # --- LOGIKA REMOTE TOOLS ---
    elif query.data.startswith("tool_"):
        tool_name = query.data.replace("tool_", "")
        
        # *CATATAN: Di produksi, ambil device_id dari database berdasarkan parent_id.*
        # Untuk contoh ini, kita asumsikan context.user_data menyimpan target_device_id.
        device_id = context.user_data.get("target_device_id") 
        
        if not device_id:
            await query.message.edit_text("❌ Tidak ada perangkat yang terhubung.")
            return

        msg = await query.message.reply_text(f"⏳ Mengirim perintah `{tool_name}` ke perangkat...", parse_mode="Markdown")
        
        async with httpx.AsyncClient() as client:
            # 1. Kirim perintah
            await client.post(f"{API_BASE_URL}/api/devices/tool/request", json={"device_id": device_id, "tool": tool_name})
            
            # 2. Polling tunggu hasil (Maksimal 10 detik)
            for _ in range(10):
                await asyncio.sleep(1)
                res = await client.get(f"{API_BASE_URL}/api/devices/tool/result/{device_id}/{tool_name}")
                if res.status_code == 200:
                    data = res.json().get("data")
                    if data:
                        await msg.delete()
                        await process_tool_result(query, tool_name, data)
                        return
            
            await msg.edit_text("❌ Perangkat tidak merespon (Timeout). Pastikan aplikasi di HP anak berjalan.")

    elif query.data == "pair_new":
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
        except Exception as e:
            logger.error(f"Error pairing: {e}")
            await msg.edit_text("❌ Terjadi kesalahan sistem.")

    elif query.data == "help":
        await query.message.reply_text("**Panduan Vynora Remote:**\n\nGunakan menu untuk memantau perangkat.", parse_mode="Markdown")

async def process_tool_result(query, tool_name, data):
    """Fungsi untuk memformat hasil (Hanya Text/JSON, tidak ada Gambar)"""
    if tool_name == "apps":
        apps_list = json.loads(data)
        text = "📱 **Aplikasi Terinstall:**\n\n" + "\n".join([f"• {app}" for app in apps_list[:50]])
        if len(apps_list) > 50:
            text += f"\n\n... dan {len(apps_list) - 50} aplikasi lainnya."
        await query.message.reply_text(text, parse_mode="Markdown")
        
    elif tool_name == "info":
        info = json.loads(data)
        text = (
            f"🔋 **Info Perangkat:**\n\n"
            f"• Model: {info.get('model', 'N/A')}\n"
            f"• Android: {info.get('android', 'N/A')}\n"
            f"• Baterai: {info.get('battery', 'N/A')}%\n"
            f"• RAM: {info.get('ram', 'N/A')}\n"
        )
        await query.message.reply_text(text, parse_mode="Markdown")
