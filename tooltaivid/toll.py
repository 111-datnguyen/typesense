import yt_dlp

channel_url = "https://www.youtube.com/@hosotinhbao102/videos"
save_path = "C:\Users\ngocd\OneDrive\Desktop\hosotinhbao"

ydl_opts = {
    'outtmpl': save_path + '%(title)s.%(ext)s',
    'format': 'best',
    'ignoreerrors': True,
    'yes_playlist': True
}

with yt_dlp.YoutubeDL(ydl_opts) as ydl:
    ydl.download([channel_url])

print("Tải xong toàn bộ kênh!")
