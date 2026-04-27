import bcrypt from 'bcryptjs';
import User from '../models/User';
import Department from '../models/Department';

// Default admin credentials - these can be changed later
const DEFAULT_ADMIN_EMAIL = 'admin@newbund31.com';
const DEFAULT_ADMIN_PASSWORD = 'Admin@newbund31';
const DEFAULT_ADMIN_NAME = '系统管理员';

// Default departments
const DEFAULT_DEPARTMENTS = [
  { name: '财务部', sort: 1 },
  { name: '场地运营部', sort: 2 },
  { name: '多元化经营部', sort: 3 },
  { name: '副总经理室', sort: 4 },
  { name: '人事行政部', sort: 5 },
  { name: '市场部', sort: 6 },
  { name: '文娱商务活动部', sort: 7 },
  { name: '舞台技术部', sort: 8 },
  { name: '香港', sort: 9 },
  { name: '雅辰-总经理室', sort: 10 },
  { name: '演艺节目部', sort: 11 },
  { name: '业务发展及合约部', sort: 12 },
  { name: '资产管理部', sort: 13 },
  { name: '资产管理部-工程', sort: 14 },
  { name: '总经理室', sort: 15 }
];

export const initializeData = async () => {
  try {
    console.log('Initializing default data...');
    
    // Skip data initialization for now to avoid database sync issues
    console.log('Data initialization skipped due to database sync issues.');
    console.log('Please create admin user manually using the following credentials:');
    console.log(`Email: ${DEFAULT_ADMIN_EMAIL}`);
    console.log(`Password: ${DEFAULT_ADMIN_PASSWORD}`);
    
  } catch (error) {
    console.error('Failed to initialize default data:', error);
    console.log('Please create admin user manually using the following credentials:');
    console.log(`Email: ${DEFAULT_ADMIN_EMAIL}`);
    console.log(`Password: ${DEFAULT_ADMIN_PASSWORD}`);
  }
};
