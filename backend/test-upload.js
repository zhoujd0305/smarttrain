const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

// 创建一个简单的测试文件
fs.writeFileSync('./test.txt', 'This is a test file for uploading.');

// 测试文件上传
async function testFileUpload() {
  try {
    console.log('测试文件上传功能...');
    
    // 首先，登录获取token
    console.log('1. 登录管理员账号...');
    const loginResponse = await axios.post('http://localhost:3002/api/users/login', {
      email: 'admin@newbund31.com',
      password: 'Admin@newbund31'
    });
    
    const token = loginResponse.data.token;
    console.log('登录成功，获取到token:', token);
    
    // 创建表单数据
    const formData = new FormData();
    formData.append('file', fs.createReadStream('./test.txt'));
    formData.append('courseId', 'test-course-123');
    formData.append('resourceType', 'document');
    
    // 测试文件上传
    console.log('2. 上传测试文件...');
    const uploadResponse = await axios.post('http://localhost:3002/api/files/upload', formData, {
      headers: {
        'Authorization': `Bearer ${token}`,
        ...formData.getHeaders()
      }
    });
    
    console.log('文件上传成功！响应结果:', uploadResponse.data);
    
    // 测试获取所有文件
    console.log('3. 获取所有文件...');
    const filesResponse = await axios.get('http://localhost:3002/api/files', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('获取文件列表成功！共找到', filesResponse.data.length, '个文件');
    
    console.log('\n测试完成！文件上传功能正常工作。');
    
  } catch (error) {
    console.error('测试失败:', error.response ? error.response.data : error.message);
    console.error('错误堆栈:', error.stack);
  }
}

testFileUpload();
