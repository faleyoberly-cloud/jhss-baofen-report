#!/bin/zsh
cd "$(dirname "$0")"
echo "============================================"
echo "  家辉私塾 · 高三保分智能测算系统 正在启动"
echo "  访问地址: http://127.0.0.1:8765"
echo "  按 Ctrl+C 可停止服务"
echo "============================================"
(sleep 1.5 && open "http://127.0.0.1:8765") &
JHSS_LOCAL_DEMO=1 python3 server.py
