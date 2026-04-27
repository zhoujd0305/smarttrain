#!/bin/bash
# 修复 Nginx 配置脚本

echo "修复 Nginx 配置..."

# 复制修复后的配置文件
cp /mnt/data/smarttrain-260122-v1.2/nginx.conf /etc/nginx/sites-available/smarttrain

# 测试配置
nginx -t

if [ $? -eq 0 ]; then
    echo "Nginx 配置测试通过！"
    
    # 重启 Nginx
    systemctl restart nginx
    
    echo "Nginx 重启完成！"
    echo ""
    echo "部署状态："
    systemctl status nginx --no-pager
else
    echo "Nginx 配置测试失败，请检查配置文件"
    exit 1
fi
