# 音藏 MusicVault UI —— 复用 NAS 上已有的 ro-music 镜像（含 Node），不联网构建
FROM a914599611/ro-music:latest
WORKDIR /app/ui
COPY . /app/ui/
ENV UI_PORT=8091
ENV API_TARGET=http://172.17.0.1:23330
EXPOSE 8091
CMD ["node", "/app/ui/server.js"]
