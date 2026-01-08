import User from './src/models/User';
import sequelize from './src/models/index';
import { generateAvatarUrl } from './src/utils/nameProcessor';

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
