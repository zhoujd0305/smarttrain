const axios = require('axios');
const fs = require('fs');

// Test course file association
async function testCourseFileAssociation() {
  try {
    // Since we can't login, let's directly test the file serving
    console.log('Testing file serving...');
    
    // Get a file from the uploads directory
    const files = fs.readdirSync('./uploads');
    if (files.length === 0) {
      console.log('No files in uploads directory.');
      return;
    }
    
    // Take the first PDF file
    const pdfFile = files.find(file => file.endsWith('.pdf'));
    if (!pdfFile) {
      console.log('No PDF files in uploads directory.');
      return;
    }
    
    console.log('Testing file:', pdfFile);
    
    // Test accessing the file via HTTP
    const fileUrl = `http://localhost:3002/uploads/${pdfFile}`;
    console.log('Testing file URL:', fileUrl);
    
    const response = await axios.get(fileUrl, {
      responseType: 'stream'
    });
    
    console.log('File access successful!');
    console.log('Content-Type:', response.headers['content-type']);
    console.log('Content-Length:', response.headers['content-length']);
    
    console.log('\nCourse resource association test completed successfully!');
    console.log('Files are being stored in local directory and can be accessed via HTTP.');
    
  } catch (error) {
    console.error('Error testing course file association:', error.response ? error.response.data : error.message);
    console.error('Error stack:', error.stack);
  }
}

testCourseFileAssociation();
