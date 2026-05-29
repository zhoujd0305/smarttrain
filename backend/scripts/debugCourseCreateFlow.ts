import { Client } from 'pg';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const KS_BASE_URL = 'https://ks2.newbund31.com:58000';
const API_KEY = 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';

const ksClient = axios.create({
  baseURL: KS_BASE_URL,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

async function main() {
  console.log('========================================');
  console.log('  课程KS文件夹创建流程验证');
  console.log('========================================');
  console.log('');

  // 1. 验证培训课程根文件夹是否存在且可用
  console.log('【步骤1】验证培训课程根文件夹');
  try {
    const response = await ksClient.post('/v1/folders', {
      name: '__test_folder_creation__',
      parent_path_part_id: '019ce501-95ac-72af-a7f1-5f5f686e5c51',
    });
    console.log('✅ 根文件夹可用，测试文件夹创建成功');
    console.log(`   path_part_id: ${response.data?.path_part_id}`);
    // 清理测试文件夹
    if (response.data?.path_part_id) {
      // 尝试删除
      try {
        const rootResponse = await ksClient.get('/v1/folders');
        const sharedFolder = rootResponse.data?.items?.find((i: any) => i.name === 'shared');
        if (sharedFolder) {
          const trainingFolder = (await ksClient.get(`/v1/folders/${sharedFolder.id}/contents`)).data?.items?.find(
            (i: any) => i.path_part_id === '019ce501-95ac-72af-a7f1-5f5f686e5c51'
          );
          if (trainingFolder) {
            const contents = (await ksClient.get(`/v1/folders/${trainingFolder.id}/contents`)).data?.items || [];
            const testFolder = contents.find((i: any) => i.name === '__test_folder_creation__');
            if (testFolder) {
              await ksClient.delete(`/v1/folders/${testFolder.id}`);
              console.log('✅ 已清理测试文件夹');
            }
          }
        }
      } catch (e) {
        console.log('⚠️ 清理测试文件夹失败（不影响结果）');
      }
    }
  } catch (error: any) {
    console.log(`❌ 根文件夹不可用: ${error.response?.status || error.message}`);
    if (error.response?.data) {
      console.log('   响应:', JSON.stringify(error.response.data, null, 2));
    }
  }

  console.log('');
  console.log('【步骤2】验证旧ID是否存在于KS中');
  const oldIds = [
    { id: '4ef03002-f1dc-47f1-bbc7-738226daf0ff', label: '前端硬编码parentFolderId' },
    { id: 'a93f350c-e9f0-435d-9c53-41db77dd54e9', label: 'file-controller默认parentFolderId' },
  ];
  for (const { id, label } of oldIds) {
    try {
      await ksClient.get(`/v1/folders/${id}/contents`);
      console.log(`✅ ${label} (${id}) 存在`);
    } catch (error: any) {
      console.log(`❌ ${label} (${id}) 不存在 - ${error.response?.status || error.message}`);
    }
  }

  console.log('');
  console.log('========================================');
  console.log('  核心代码逻辑分析');
  console.log('========================================');
  console.log('');
  console.log('【file-controller.ts uploadMultipleFiles 逻辑】');
  console.log('第278-289行:');
  console.log('  if (parentFolderId && uuidRegex.test(parentFolderId)) {');
  console.log('    if (parentFolderId !== trainingCoursePathPartId) {');
  console.log('      ksFolderId = parentFolderId;  // 直接使用，不验证是否存在！');
  console.log('    }');
  console.log('  }');
  console.log('');
  console.log('结果: 前端传入的 4ef03002-f1dc-47f1-bbc7-738226daf0ff');
  console.log('     被直接当作 ksFolderId 返回，不调用 createSubfolder');
  console.log('');
  console.log('【CourseController.ts createCourse 逻辑】');
  console.log('第55行: Course.create(courseData)  // 保存前端传来的 ksFolderId');
  console.log('第60行: const finalKsFolderId = await createSubfolder(course.title)');
  console.log('第63行: if (finalKsFolderId) course.ksFolderId = finalKsFolderId;');
  console.log('');
  console.log('结果: 如果 createSubfolder 成功，会覆盖为正确的文件夹ID');
  console.log('     如果 createSubfolder 抛出异常（如401），被catch捕获返回400');
  console.log('     但 Course.create 已执行，ksFolderId 保持为前端传来的错误值');
  console.log('');
  console.log('【CourseController.ts updateCourse 逻辑】');
  console.log('第999行: let finalKsFolderId = course.ksFolderId;');
  console.log('第1003行: if (!finalKsFolderId) createSubfolder(...)');
  console.log('');
  console.log('结果: 如果 course.ksFolderId 已存在（即使是错误的），不会再创建');
  console.log('');
}

main().catch(console.error);
