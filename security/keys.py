"""Run locally in a private terminal. Nothing is written to disk."""
import getpass
import hashlib
import secrets

def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600000)
    return f"pbkdf2-sha256$600000${salt.hex()}${digest.hex()}"

if __name__ == "__main__":
    passwords = []
    for name in ("教师", "组长"):
        p = getpass.getpass(f"{name}口令（16–128 位，输入隐藏） ")
        if not 16 <= len(p) <= 128 or p in passwords or p != getpass.getpass("再次输入 "):
            raise SystemExit("请使用互不相同的长口令，并确保两次输入一致")
        passwords.append(p)
    print("BAOFEN_SESSION_SECRET=" + secrets.token_hex(32))
    print("BAOFEN_TEACHER_PASS_HASH=" + password_hash(passwords[0]))
    print("BAOFEN_LEADER_PASS_HASH=" + password_hash(passwords[1]))
    print("JHSS_MP_HMAC_SECRET=" + secrets.token_hex(32))
