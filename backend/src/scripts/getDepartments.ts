/**
 * 部门查询脚本，用于获取所有唯一部门
 * 使用方法：node -r ts-node/register src/scripts/getDepartments.ts
 */

import User from '../models/User';

async function getUniqueDepartments() {
  console.log('开始获取所有唯一部门...');

  try {
    // 查询所有用户的部门，去重
    const departments = await User.findAll({
      attributes: [[require('sequelize').fn('DISTINCT', require('sequelize').col('department')), 'department']],
      where: {
        department: {
          [require('sequelize').Op.not]: null
        }
      },
      order: [['department', 'ASC']]
    });

    // 提取部门名称
    const departmentNames = departments.map(dept => dept.department).filter(Boolean);

    console.log('所有唯一部门：');
    departmentNames.forEach((dept, index) => {
      console.log(`${index + 1}. ${dept}`);
    });

    console.log(`\n共找到 ${departmentNames.length} 个唯一部门`);
  } catch (error) {
    console.error('获取部门失败：', error);
  } finally {
    process.exit(0);
  }
}

getUniqueDepartments();
