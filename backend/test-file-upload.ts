import axios from 'axios';
import fs from 'fs';
import path from 'path';
// Import FormData from node-fetch or use global FormData
const FormData = require('form-data');

// 创建一个测试PNG文件（1x1像素红色PNG）
const pngBuffer = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 32, 73, 68, 65, 84, 8, 215, 99, 96, 0, 0, 0, 5, 0, 1, 255, 1, 233, 140, 13, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);

// 保存测试文件到磁盘
const testFilePath = path.resolve(__dirname, './test.png');
fs.writeFileSync(testFilePath, pngBuffer);

console.log('Testing file upload API...');

// 登录获取JWT令牌
async function login() {
  try {
    const response = await axios.post('http://localhost:3002/api/users/login', {
      email: 'test@example.com',
      password: 'Test123456'
    });
    return response.data.token;
  } catch (error) {
    console.error('Login failed:', error);
    throw error;
  }
}

// 测试文件上传
async function testFileUpload() {
  try {
    const token = await login();
    console.log('Login successful, got token');

    // 创建表单数据
    const formData = new FormData();
    formData.append('file', fs.createReadStream(testFilePath), 'test.png');
    formData.append('courseId', '1');
    formData.append('resourceType', 'document');

    // 发送文件上传请求
    const response = await axios.post('http://localhost:3002/api/files/upload', formData, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'multipart/form-data'
      }
    });

    console.log('File upload successful');
    console.log('Response:', JSON.stringify(response.data, null, 2));
    
    // 验证返回的URL格式
    const fileUrl = response.data.file.url;
    console.log('\nFile URL:', fileUrl);
    
    if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
      console.log('✅ URL is absolute (correct)');
    } else {
      console.log('❌ URL is not absolute (incorrect)');
    }

    // 测试获取文件URL
    console.log('\nTesting get file URL...');
    const presignedUrlResponse = await axios.get(
      `http://localhost:3002/api/files/${response.data.file.id}/url`,
      {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      }
    );
    
    console.log('Presigned URL response:', JSON.stringify(presignedUrlResponse.data, null, 2));
    
    // 验证预签名URL格式
    const presignedUrl = presignedUrlResponse.data.url;
    console.log('\nPresigned URL:', presignedUrl);
    
    if (presignedUrl.startsWith('http://') || presignedUrl.startsWith('https://')) {
      console.log('✅ Presigned URL is absolute (correct)');
    } else {
      console.log('❌ Presigned URL is not absolute (incorrect)');
    }

  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    // 清理测试文件
    fs.unlinkSync(testFilePath);
    console.log('\nTest completed, cleanup done');
  }
}

t