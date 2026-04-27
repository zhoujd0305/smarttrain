import dotenv from 'dotenv';
import path from 'path';
import { Sequelize, DataTypes, Model } from 'sequelize';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 数据库配置
const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'smarttrain',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
};

// 初始化 Sequelize
const sequelize = new Sequelize(
  DB_CONFIG.database,
  DB_CONFIG.username,
  DB_CONFIG.password,
  {
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    dialect: 'postgres',
    logging: false,
  }
);

// 定义 Course 模型
class Course extends Model {
  public id!: string;
  public title!: string;
  public ksFolderId!: string | null;
}

Course.init(
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    ksFolderId: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'ks_folder_id',
    },
  },
  {
    sequelize,
    tableName: 'courses',
    timestamps: true,
    underscored: true,
  }
);

// 检查 ID 类型的函数
function identifyIdType(id: string): string {
  if (!id) return 'EMPTY';
  
  // 检查是否是 path_part_id 格式 (以 019c 开头，这是从迁移结果看到的模式)
  if (id.startsWith('019c')) {
    return 'PATH_PART_ID';
  }
  
  // 检查是否是标准的 UUID 格式
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidPattern.test(id)) {
    return 'FOLDER_ID (UUID)';
  }
  
  return 'UNKNOWN';
}

async function checkKsFolderIds() {
  console.log('=== 检查数据库中的 ksFolderId 类型 ===\n');
  console.log(`数据库: ${DB_CONFIG.database}`);
  console.log(`主机: ${DB_CONFIG.host}:${DB_CONFIG.port}\n`);

  try {
    // 测试数据库连接
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功\n');

    // 获取所有课程
    const courses = await Course.findAll();
    console.log(`📚 共找到 ${courses.length} 个课程\n`);

    console.log('----------------------------------------');
    console.log('课程 ksFolderId 检查:');
    console.log('----------------------------------------\n');

    let pathPartIdCount = 0;
    let folderIdCount = 0;
    let emptyCount = 0;
    let unknownCount = 0;

    for (const course of courses) {
      const idType = identifyIdType(course.ksFolderId || '');
      
      console.log(`📖 ${course.title}`);
      console.log(`   ID: ${course.id}`);
      console.log(`   ksFolderId: ${course.ksFolderId || '(空)'}`);
      console.log(`   类型: ${idType}`);
      console.log();

      // 统计
      if (idType === 'PATH_PART_ID') pathPartIdCount++;
      else if (idType === 'FOLDER_ID (UUID)') folderIdCount++;
      else if (idType === 'EMPTY') emptyCount++;
      else unknownCount++;
    }

    console.log('----------------------------------------');
    console.log('统计结果:');
    console.log('----------------------------------------');
    console.log(`PATH_PART_ID: ${pathPartIdCount}`);
    console.log(`FOLDER_ID (UUID): ${folderIdCount}`);
    console.log(`EMPTY: ${emptyCount}`);
    console.log(`UNKNOWN: ${unknownCount}`);
    console.log(`总计: ${courses.length}`);

    // 给出建议
    console.log('\n----------------------------------------');
    console.log('建议:');
    console.log('----------------------------------------');
    
    if (pathPartIdCount > 0 && folderIdCount === 0) {
      console.log('✅ 所有 ksFolderId 都是 path_part_id 格式');
      console.log('   这是正确的，因为:');
      console.log('   - 搜索功能需要使用 path_part_id');
      console.log('   - 获取文件夹内容需要额外查询获取 folder_id');
    } else if (folderIdCount > 0 && pathPartIdCount === 0) {
      console.log('⚠️ 所有 ksFolderId 都是 folder_id (UUID) 格式');
      console.log('   需要更新代码以适配:');
      console.log('   - 搜索时需要先获取 path_part_id');
      console.log('   - 或者更新数据库中的值为 path_part_id');
    } else if (pathPartIdCount > 0 && folderIdCount > 0) {
      console.log('❌ 数据库中混合了两种 ID 类型');
      console.log('   建议统一更新为 path_part_id');
    } else {
      console.log('ℹ️ 所有 ksFolderId 都为空');
      console.log('   需要重新运行迁移脚本');
    }

  } catch (error) {
    console.error('❌ 检查失败:', error);
  } finally {
    await sequelize.close();
  }
}

// 执行检查
checkKsFolderIds().then(() => {
  console.log('\n检查完成');
  process.exit(0);
}).catch((error) => {
  console.error('检查脚本执行失败:', error);
  process.exit(1);
});
