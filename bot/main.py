import io
import qrcode
import httpx
from telegram import Update, InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
from telegram.ext import ContextTypes
from config.settings import settings
import logging

logger = logging.getLogger(__name__)
API_BASE_URL = settings.BASE_URL

# ==================== MENU UTAMA ====================
async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    miniapp_url = API_BASE_URL 
    
    keyboard = [
        [InlineKeyboardButton("📱 Buka Live View (Mini App)", web_app=WebAppInfo(url=miniapp_url))],
        [InlineKeyboardButton("🖥️ Kelola Perangkat (Remote)", callback_data="list_devices")],
        [InlineKeyboardButton("➕ Pairing Perangkat Baru", callback_data="pair_new")],
        [InlineKeyboardButton("ℹ️ Bantuan", callback_data="help")]
    ]
    reply_markup = InlineKeyboardMarkup(keyboard)
    
    text = (
        "Selamat datang di **Vynora Remote Admin**.\n\n"
        "Gunakan menu di bawah untuk memantau layar atau mengirim perintah ke HP Anak."
    )
    
    if update.message:
        await update.message.reply_text(text, reply_markup=reply_markup, parse_mode="Markdown")
    else:
        await update.callback_query.edit_message_text(text, reply_markup=reply_markup, parse_mode="Markdown")


# ==================== HANDLER TOMBOL ====================
async def button_handler(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer() 
    
    data = query.data
    parent_id = str(query.from_user.id)

    # --- MENU: PAIRING BARU ---
    if data == "pair_new":
        msg = await query.message.reply_text("⏳ Sedang membuat QR Code...")
        try:
            async with httpx.AsyncClient() as client:
                res = await client.post(f"{API_BASE_URL}/api/pair/create", json={"parent_id": parent_id})
                res_data = res.json()
            
            if res_data.get("status") == "success":
                pairing_url = res_data["url"]
                qr = qrcode.QRCode(version=1, box_size=10, border=4)
                qr.add_data(pairing_url)
                qr.make(fit=True)
                img = qr.make_image(fill_color="black", back_color="white")
                bio = io.BytesIO()
                img.save(bio, format="PNG")
                bio.seek(0)
                await msg.delete()
                await query.message.reply_photo(photo=bio, caption=f"Scan QR Code ini di HP Anak:\n{pairing_url}")
            else:
                await msg.edit_text("❌ Gagal membuat token.")
        except Exception as e:
            await msg.edit_text(f"❌ Error: {str(e)}")

    # --- MENU: LIST DEVICES ---
    elif data == "list_devices":
        try:
            async with httpx.AsyncClient() as client:
                res = await client.get(f"{API_BASE_URL}/api/bot/devices/{parent_id}")
                devices = res.json().get("devices", [])
            
            if not devices:
                await query.edit_message_text(
                    "Belum ada perangkat yang terhubung.\nSilakan lakukan Pairing terlebih dahulu.",
                    reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("⬅️ Kembali", callback_data="main_menu")]])
                )
                return

            keyboard = []
            for dev in devices:
                status_icon = "🟢" if dev.get("status") == "online" else "🔴"
                btn_text = f"{status_icon} {dev.get('device_name', 'Unknown')}"
                # Kirim device_id di callback_data
                keyboard.append([InlineKeyboardButton(btn_text, callback_data=f"select_device:{dev['device_id']}")])
            
            keyboard.append([InlineKeyboardButton("⬅️ Kembali", callback_data="main_menu")])
            
            await query.edit_message_text(
                "Pilih perangkat yang ingin dikelola:",
                reply_markup=InlineKeyboardMarkup(keyboard)
            )
        except Exception as e:
            await query.edit_message_text(f"❌ Gagal mengambil daftar perangkat: {str(e)}")

    # --- MENU: DEVICE TERPILIH (KONTROL REMOTE) ---
    elif data.startswith("select_device:"):
        device_id = data.split(":")[1]
        context.user_data['active_device_id'] = device_id  # Simpan di sesi bot
        
        keyboard = [
            [InlineKeyboardButton("📸 Ambil Screenshot", callback_data=f"cmd_screenshot:{device_id}")],
            [InlineKeyboardButton("📦 List Aplikasi Terinstal", callback_data=f"cmd_list_apps:{device_id}")],
            [InlineKeyboardButton("▶️ Jalankan Aplikasi", callback_data=f"cmd_run_app:{device_id}")],
            [InlineKeyboardButton("🗑️ Uninstall Aplikasi", callback_data=f"cmd_uninstall:{device_id}")],
            [InlineKeyboardButton("⬅️ Kembali ke Daftar", callback_data="list_devices")]
        ]
        
        await query.edit_message_text(
            f"**Kontrol Perangkat**\nID: `{device_id[:8]}...`\n\nPilih tindakan:",
            reply_markup=InlineKeyboardMarkup(keyboard),
            parse_mode="Markdown"
        )

    # --- EKSEKUSI PERINTAH REMOTE ---
    elif data.startswith("cmd_"):
        parts = data.split(":")
        action = parts[0].replace("cmd_", "") # screenshot, list_apps, run_app, uninstall
        device_id = parts[1] if len(parts) > 1 else context.user_data.get('active_device_id')
        
        if not device_id:
            await query.message.reply_text("❌ Sesi perangkat tidak valid. Silakan pilih ulang.")
            return

        # Kirim perintah ke backend
        try:
            async with httpx.AsyncClient() as client:
                await client.post(f"{API_BASE_URL}/api/signaling/remote", json={
                    "device_id": device_id,
                    "command_type": action,
                    "payload": "" # Jika butuh package name, bisa ditambahkan via prompt teks
                })
            
            await query.message.reply_text(f"⏳ Perintah `{action}` terkirim. Menunggu respon HP Anak...")
            
            # (Opsional: Anda bisa menambahkan logika untuk polling hasil screenshot di sini)
            
        except Exception as e:
            await query.message.reply_text(f"❌ Gagal mengirim perintah: {str(e)}")

    # --- KEMBALI KE MENU UTAMA ---
    elif data == "main_menu":
        await start(update, context)
        
    elif data == "help":
        help_text = (
            "**Panduan Vynora Remote:**\n\n"
            "1. Gunakan 'Pairing Perangkat Baru' untuk menghubungkan HP Anak.\n"
            "2. Buka 'Kelola Perangkat' untuk melihat daftar HP yang aktif.\n"
            "3. Pilih HP, lalu Anda bisa mengambil Screenshot atau melihat daftar aplikasi.\n\n"
            "*Catatan: Perintah Install/Uninstall akan memunculkan pop-up konfirmasi di layar HP Anak (standar keamanan Android).*"
        )
        await query.edit_message_text(help_text, parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("⬅️ Kembali", callback_data="main_menu")]]))
