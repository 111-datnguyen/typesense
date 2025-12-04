import subprocess
import time

ADB = r"D:\LDPlayer\LDPlayer9\adb.exe"   # 👉 sửa đúng nếu khác

def adb(cmd):
    """Chạy lệnh ADB an toàn"""
    full = [ADB] + cmd.split()
    result = subprocess.run(full, capture_output=True, text=True)
    return result.stdout.strip()

def tap(x, y):
    """Hàm tap vào tọa độ màn hình"""
    print(f"👉 Tap tại ({x}, {y})")
    return adb(f"shell input tap {x} {y}")

print("🔍 Đang kiểm tra thiết bị LDPlayer...")

try:
    output = adb("devices")
    print(output)

    lines = output.splitlines()
    if len(lines) > 1 and "device" in lines[1]:
        print("✔ Đã kết nối LDPlayer!")

        # 1️⃣ Bấm nút dấu + tại (1125, 636)
        tap(1464, 818)
        time.sleep(1)
        
        print("🎉 Đã bấm xong 2 nút!")
    else:
        print("❌ Không tìm thấy LDPlayer.")
except Exception as e:
    print("❌ Lỗi:", e)
