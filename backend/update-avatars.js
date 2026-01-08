const { Sequelize } = require('sequelize');
const User = require('./src/models/User').default;
const sequelize = require('./src/models/index').default;

/**
 * 处理姓名，返回用于头像的字符
 * 中文姓名：返回第一个字符（姓氏）
 * 英文姓名：返回第一个单词的第一个字符，大写
 * @param name 完整姓名
 * @returns 用于头像的字符
 */
function getAvatarChar(name) {
  if (!name || name.trim() === '') {
    return 'U'; // 默认字符
  }

  // 去除首尾空格
  const trimmedName = name.trim();

  // 检查是否为中文姓名（包含中文字符）
  const isChinese = /[\u4e00-\u9fa5]/.test(trimmedName);

  if (isChinese) {
    // 中文姓名：返回第一个字符
    return trimmedName.charAt(0);
  } else {
    // 英文姓名：返回第一个单词的第一个字符，大写
    const firstWord = trimmedName.split(' ')[0];
    return firstWord.charAt(0).toUpperCase();
  }
}

/**
 * 生成头像URL
 * @param name 完整姓名
 * @returns 头像URL
 */
function generateAvatarUrl(name) {
  const avatarChar = getAvatarChar(name);
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(avatarChar)}&background=random`;
}

/**
 * 更新所有用户的头像
 */
async function updateAllAvatars() {
  try {
    console.log('开始更新用户头像...');

    // 连接到数据库
    await sequelize.authenticate();
    console.log('数据库连接成功');

    // 查询所有用户
    const users = await User.findAll();
    console.log(`找到 ${users.length} 个用户`);

    // 批量更新用户头像
    let updatedCount = 0;
    for (const user of users) {
      try {
        const newAvatarUrl = generateAvatarUrl(user.name);
        if (user.avatar !== newAvatarUrl) {
          await user.update({ avatar: newAvatarUrl });
          updatedCount++;
          console.log(`更新用户 ${user.name} (${user.email}) 的头像成功`);
        }
      } catch (error) {
        console.error(`更新用户 ${user.name} (${user.email}) 的头像失败:`, error);
      }
    }

    console.log(`\n头像更新完成！`);
    console.log(`总共更新了 ${updatedCount} 个用户的头像`);
  } catch (error) {
    console.error('更新头像时发生错误:', error);
  } finally {
    // 关闭数据库连接
    await sequelize.close();
  }
}

// 运行脚本
updateAllAvatars();
