import axios from 'axios';

const KS_BASE_URL = 'https://ks2.newbund31.com:58000';
const API_KEY = 'sk-user-47cfd58e7f7eebf5d2a825c200a5028852b9ec24cf4c08622f9433d85f7dc130';
const TRAINING_COURSE_PATH_PART_ID = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

async function main() {
  const folderName = '5.27';

  console.log('========================================');
  console.log('  创建KS测试文件夹');
  console.log('========================================');
  console.log(`文件夹名称: ${folderName}`);
  console.log(`父文件夹ID: ${TRAINING_COURSE_PATH_PART_ID}`);
  console.log('');

  try {
    const response = await axios.post(
      `${KS_BASE_URL}/v1/folders`,
      {
        name: folderName,
        parent_path_part_id: TRAINING_COURSE_PATH_PART_ID,
      },
      {
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
        },
        timeout: 60000,
      }
    );

    console.log('✅ 文件夹创建成功');
    console.log(`状态码: ${response.status}`);
    console.log('响应数据:');
    console.log(JSON.stringify(response.data, null, 2));
  } catch (error: any) {
    console.error('❌ 创建失败');
    console.error(`错误信息: ${error.message}`);
    if (error.response) {
      console.error(`状态码: ${error.response.status}`);
      console.error('响应数据:');
      console.error(JSON.stringify(error.response.data, null, 2));
    }
  }
}

main();
