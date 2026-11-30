import hmac
import hashlib
from urllib.parse import parse_qsl
from config.settings import settings

def validate_telegram_init_data(init_data: str) -> dict:
    """
    Memvalidasi data dari Telegram Mini App.
    Mengembalikan data user jika valid, atau raise Exception jika tidak valid.
    """
    try:
        parsed_data = dict(parse_qsl(init_data))
        if "hash" not in parsed_data:
            raise ValueError("Hash not found in initData")
        
        hash_val = parsed_data.pop("hash")
        data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(parsed_data.items()))
        
        # Secret key adalah HMAC-SHA256 dari token bot dengan string "WebAppData"
        secret_key = hmac.new(
            b"WebAppData", 
            settings.TELEGRAM_BOT_TOKEN.encode(), 
            hashlib.sha256
        ).digest()
        
        calculated_hash = hmac.new(
            secret_key, 
            data_check_string.encode(), 
            hashlib.sha256
        ).hexdigest()
        
        if calculated_hash != hash_val:
            raise ValueError("Invalid hash")
            
        # Mengembalikan data user (dalam bentuk string JSON, perlu di-parse di frontend/endpoint)
        return parsed_data
    except Exception as e:
        raise ValueError(f"Data validation failed: {str(e)}")
