#!/bin/bash

# 创建挂载目录
mkdir -p /mnt/data

# 格式化数据盘（如果未格式化）
if [ ! -b /dev/sdb1 ]; then
    echo "Formatting /dev/sdb..."
    fdisk /dev/sdb << EOF
n
p
1


w
EOF
    mkfs.ext4 /dev/sdb1
fi

# 挂载数据盘
echo "Mounting /dev/sdb1 to /mnt/data..."
mount /dev/sdb1 /mnt/data

# 设置开机自动挂载
echo "Setting up fstab for automatic mount..."
UUID=$(blkid -s UUID -o value /dev/sdb1)
echo "UUID=$UUID /mnt/data ext4 defaults 0 0" >> /etc/fstab

# 验证挂载
echo "Verifying mount..."
df -h | grep /mnt/data

# 为数据盘设置适当的权限
chmod 777 /mnt/data

# 创建课程资源存储目录
mkdir -p /mnt/data/course-resources
chmod 777 /mnt/data/course-resources

# 创建后端上传目录的软链接（如果需要）
if [ ! -d /root/31train/smarttrain-2512-v5/backend/uploads ]; then
    ln -s /mnt/data/course-resources /root/31train/smarttrain-2512-v5/backend/uploads
fi

echo "Data disk mounted successfully!"