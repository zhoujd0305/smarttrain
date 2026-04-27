const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

// Create a simple test file
fs.writeFileSync('./test.txt', 'This is a test file for uploading.');

// Test file upload
async function testFileUpload() {
  try {
    // First, login as admin to get token
    console.log('Logging in as admin...');
    const loginResponse = await axios.post('http://localhost:3002/api/users/login', {
      email: 'admin@newbund31.com',
      password: 'Admin@newbund31'
    });
    
    const token = loginResponse.data.token;
    console.log('Login successful, token:', token);
    
    // Create form data for file upload
    const formData = new FormData();
    formData.append('file', fs.createReadStream('./test.txt'));
    formData.append('courseId', 'test-course-123');
    formData.append('resourceType', 'document');
    
    // Test file upload
    console.log('Uploading file...');
    const uploadResponse = await axios.post('http://localhost:3002/api/files/upload', formData, {
      headers: {
        'Authorization': `Bearer ${token}`,
        ...formData.getHeaders()
      }
    });
    
    console.log('File upload successful:', uploadResponse.data);
    
    // Test getting all files
    console.log('Getting all files...');
    const filesResponse = await axios.get('http://localhost:3002/api/files', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('Files retrieved successfully:', filesResponse.data);
    
    // Test course creation with file association
    console.log('Creating course with file association...');
    const courseResponse = await axios.post('http://localhost:3002/api/courses', {
      title: 'Test Course',
      thumbnail: 'https://via.placeholder.com/150',
      duration: 3600,
      author: 'Test Author',
      status: 'published',
      description: 'Test course description',
      type: 'document',
      fileId: uploadResponse.data.file.id,
      department: 'Test Department'
    }, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('Course created successfully:', courseResponse.data);
    
    // Test getting course details
    console.log('Getting course details...');
    const courseDetailsResponse = await axios.get(`http://localhost:3002/api/courses/${courseResponse.data.course.id}`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('Course details retrieved successfully:', courseDetailsResponse.data);
    
  } catch (error) {
    console.error('Error testing file upload:', error.response ? error.response.data : error.message);
    console.error('Error stack:', error.stack);
  }
}

testFileUpload();
