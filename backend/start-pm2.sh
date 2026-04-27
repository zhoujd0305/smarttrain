#!/bin/bash

# SmartTrain Backend PM2 启动脚本
# 用法: ./start-pm2.sh [development|production]

set -e

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 获取脚本所在目录
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 检查环境参数
ENV=${1:-development}

if [ "$ENV" != "development" ] && [ "$ENV" != "production" ]; then
    echo -e "${RED}错误: 环境参数必须是 'development' 或 'production'${NC}"
    echo "用法: ./start-pm2.sh [development|production]"
    exit 1
fi

echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}  SmartTrain Backend PM2 启动脚本${NC}"
echo -e "${YELLOW}  环境: $ENV${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""

# 检查 PM2 是否安装
if ! command -v pm2 &> /dev/null; then
    echo -e "${YELLOW}PM2 未安装，正在全局安装...${NC}"
    npm install -g pm2
fi

# 创建日志目录
mkdir -p ./logs

# 检查是否已有同名进程在运行
if pm2 describe smarttrain-backend &> /dev/null; then
    echo -e "${YELLOW}发现已存在的 smarttrain-backend 进程，正在重启...${NC}"
    pm2 reload ecosystem-ts.config.js --env $ENV
else
    # 启动新进程
    echo -e "${GREEN}正在启动 SmartTrain Backend...${NC}"
    pm2 start ecosystem-ts.config.js --env $ENV
fi

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  启动完成!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "常用命令:"
echo "  查看状态: pm2 status"
echo "  查看日志: pm2 logs smarttrain-backend"
echo "  监控面板: pm2 monit"
echo "  重启应用: pm2 restart smarttrain-backend"
echo "  停止应用: pm2 stop smarttrain-backend"
echo "  删除应用: pm2 delete smarttrain-backend"
echo ""

# 显示当前状态
pm2 status
