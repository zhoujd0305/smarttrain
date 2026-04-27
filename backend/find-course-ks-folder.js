const { Sequelize, DataTypes } = require('sequelize');
const dotenv = require('dotenv');
const path = require('path');

// 加载环境变量
dotenv.config({ path: path.resolve(__dirname, '.env') });

// 数据库配置
const sequelize = new Sequelize(
  process.env.DB_NAME || 'smarttrain',
  process.env.DB_USER || 'postgres',
  process.env.DB_PASSWORD || 'postgres',
  {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    dialect: 'postgres',
    logging: false
  }
);

// 定义 Course 模型
const Course = sequelize.define('Course', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  ksFolderId: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'ks_folder_id',
  },
}, {
  tableName: 'courses',
  timestamps: true,
  underscored: true,
});

async function findCourseKSFolder() {
  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('数据库连接成功！\n');

    // 查找课程 "新员工入职培训-1"
    const courseName = '新员工入职培训-1';
    console.log(`正在查找课程: "${courseName}"...\n`);

    const course = await Course.findOne({
      where: {
        title: courseName
      }
    });

    if (!course) {
      console.log(`未找到课程: "${courseName}"`);
      
      // 列出所有包含"新员工入职培训"的课程
      console.log('\n查找相似课程...');
      const similarCourses = await Course.findAll({
        where: {
          title: {
            [Sequelize.Op.like]: '%新员工入职培训%'
          }
        }
      });
      
      if (similarCourses.length > 0) {
        console.log(`找到 ${similarCourses.length} 个相似课程:`);
        similarCourses.forEach((c, index) => {
          console.log(`\n[${index + 1}] 课程名称: ${c.title}`);
          console.log(`    课程ID: ${c.id}`);
          console.log(`    KS文件夹ID: ${c.ksFolderId || '未设置'}`);
        });
      } else {
        console.log('未找到任何包含"新员工入职培训"的课程');
      }
      
      return;
    }

    console.log('=== 课程信息 ===');
    console.log(`课程名称: ${course.title}`);
    console.log(`课程ID: ${course.id}`);
    console.log(`KS文件夹ID (path_part_id): ${course.ksFolderId || '未设置'}`);
    console.log('================\n');

    // 如果存在 ksFolderId，尝试获取 folder_id
    if (course.ksFolderId) {
      console.log('正在通过 KnowledgeStack API 查询 folder_id...\n');
      
      const axios = require('axios');
      const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
      const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";
      
      const axiosInstance = axios.create({
        baseURL: NEW_KS_BASE_URL,
        headers: {
          'Authorization': `Bearer ${API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      });

      // 获取 folder_id
      async function getFolderIdByPathPartId(pathPartId) {
        try {
          // 获取所有根文件夹
          const rootResponse = await axiosInstance.get('/v1/folders');
          
          if (rootResponse.data && Array.isArray(rootResponse.data.items)) {
            // 在每个根文件夹中查找
            for (const rootFolder of rootResponse.data.items) {
              if (rootFolder.path_part_id === pathPartId) {
                return rootFolder.id;
              }
              
              // 递归查找子文件夹
              const foundId = await searchFolderInContents(rootFolder.id, pathPartId);
              if (foundId) {
                return foundId;
              }
            }
          }
          return null;
        } catch (error) {
          console.error('获取 folder_id 失败:', error.message);
          return null;
        }
      }

      async function searchFolderInContents(folderId, targetPathPartId) {
        try {
          const response = await axiosInstance.get(`/v1/folders/${folderId}/contents`);
          
          if (response.data && Array.isArray(response.data.items)) {
            const folder = response.data.items.find(
              item => item.part_type === 'FOLDER' && item.path_part_id === targetPathPartId
            );
            
            if (folder && folder.id) {
              return folder.id;
            }
            
            // 递归查找子文件夹
            for (const item of response.data.items) {
              if (item.part_type === 'FOLDER') {
                const foundId = await searchFolderInContents(item.id, targetPathPartId);
                if (foundId) {
                  return foundId;
                }
              }
            }
          }
          return null;
        } catch (error) {
          return null;
        }
      }

      const folderId = await getFolderIdByPathPartId(course.ksFolderId);
      
      if (folderId) {
        console.log('=== KnowledgeStack 文件夹信息 ===');
        console.log(`Path Part ID: ${course.ksFolderId}`);
        console.log(`Folder ID: ${folderId}`);
        console.log('================================\n');
      } else {
        console.log('无法通过 API 获取 folder_id，但 path_part_id 是有效的: ' + course.ksFolderId);
      }
    }

  } catch (error) {
    console.error('查询失败:', error.message);
  } finally {
    await sequelize.close();
  }
}

// 执行查询
findCourseKSFolder().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
