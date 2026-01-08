import OASyncService from './services/OASyncService';

/**
 * 手动测试OA同步功能
 * 使用方法：npm run dev:test-sync
 */
console.log('Starting OA sync test...');

// 调用主同步任务
OASyncService.mainSyncTask()
  .then(() => {
    console.log('OA sync test completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('OA sync test failed:', error);
    process.exit(1);
  });
