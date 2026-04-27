const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

// KnowledgeStack API configuration
const KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000";
const API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD";
const TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b";
const TRAINING_COURSE_FOLDER_ID = "a93f350c-e9f0-435d-9c53-41db77dd54e9";

// Local backend API configuration
const BACKEND_API_URL = "http://localhost:8921";

// Test file path
const TEST_FILE_PATH = path.join(__dirname, '../test.pdf');

class KnowledgeStackTest {
  constructor() {
    this.axiosInstance = axios.create({
      baseURL: KNOWLEDGE_STACK_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    });

    this.backendAxiosInstance = axios.create({
      baseURL: BACKEND_API_URL,
      timeout: 60000
    });
  }

  /**
   * Test 1: Create a test folder in KnowledgeStack
   */
  async testCreateFolder() {
    console.log('=== Test 1: Creating test folder in KnowledgeStack ===');
    
    try {
      const folderName = `test-folder-${Date.now()}`;
      console.log(`Creating folder: ${folderName}`);
      
      const response = await this.axiosInstance.post(
        `/api/v1/tenant/${TENANT_ID}/folders`,
        {
          name: folderName,
          parent_id: TRAINING_COURSE_FOLDER_ID
        }
      );
      
      console.log(`✅ Folder created successfully!`);
      console.log(`Folder ID: ${response.data.id}`);
      console.log(`Folder Name: ${response.data.name}`);
      
      return response.data.id;
    } catch (error) {
      console.error(`❌ Error creating folder:`);
      if (error.response) {
        console.error(`Status: ${error.response.status}`);
        console.error(`Data:`, error.response.data);
      } else {
        console.error(`Message: ${error.message}`);
      }
      return null;
    }
  }

  /**
   * Test 2: Upload test file to KnowledgeStack folder
   */
  async testUploadFileToKS(folderId) {
    console.log('=== Test 2: Uploading test file to KnowledgeStack ===');
    
    try {
      if (!folderId) {
        console.error('❌ No folder ID provided');
        return null;
      }
      
      // Check if test file exists
      if (!fs.existsSync(TEST_FILE_PATH)) {
        console.error(`❌ Test file not found at: ${TEST_FILE_PATH}`);
        return null;
      }
      
      console.log(`Uploading file to folder: ${folderId}`);
      
      const formData = new FormData();
      const fileBuffer = fs.readFileSync(TEST_FILE_PATH);
      formData.append('input_file', fileBuffer, 'test.pdf');
      
      const response = await this.axiosInstance.post(
        `/api/v1/tenant/${TENANT_ID}/folders/${folderId}/documents/ingest`,
        formData,
        {
          headers: {
            ...formData.getHeaders(),
            'Authorization': `Bearer ${API_KEY}`
          }
        }
      );
      
      console.log(`✅ File uploaded successfully!`);
      console.log(`Response data:`, response.data);
      
      // Handle different response formats for job ID
      let jobId = null;
      if (response.data.id) {
        jobId = response.data.id;
        console.log(`Job ID: ${jobId}`);
      } else if (response.data.job_id) {
        jobId = response.data.job_id;
        console.log(`Job ID: ${jobId}`);
      } else {
        console.warn(`No job ID found in response`);
      }
      
      return jobId;
    } catch (error) {
      console.error(`❌ Error uploading file:`);
      if (error.response) {
        console.error(`Status: ${error.response.status}`);
        console.error(`Data:`, error.response.data);
      } else {
        console.error(`Message: ${error.message}`);
      }
      return null;
    }
  }

  /**
   * Test 3: Test backend folder creation and file upload
   */
  async testBackendFolderAndUpload() {
    console.log('=== Test 3: Testing backend folder creation and file upload ===');
    
    try {
      // Test the KnowledgeStackService.createSubfolder method directly
      console.log('Testing KnowledgeStackService.createSubfolder method...');
      
      // Import the actual KnowledgeStackService
      const knowledgeStackService = require('./src/services/KnowledgeStackService').default;
      
      const folderName = `test-course-${Date.now()}`;
      console.log(`Creating folder for course: ${folderName}`);
      
      const folderId = await knowledgeStackService.createSubfolder(folderName);
      
      if (folderId) {
        console.log(`✅ Folder created successfully!`);
        console.log(`Folder ID: ${folderId}`);
        
        // Test uploading file to this folder
        console.log('Testing file upload to the created folder...');
        
        if (fs.existsSync(TEST_FILE_PATH)) {
          const fileBuffer = fs.readFileSync(TEST_FILE_PATH);
          const jobId = await knowledgeStackService.uploadDocument(
            fileBuffer,
            'test.pdf',
            folderId
          );
          
          if (jobId) {
            console.log(`✅ File uploaded successfully!`);
            console.log(`Job ID: ${jobId}`);
          } else {
            console.error(`❌ File upload failed`);
          }
        } else {
          console.error(`❌ Test file not found`);
        }
      } else {
        console.error(`❌ Folder creation failed`);
      }
      
    } catch (error) {
      console.error(`❌ Error testing backend functionality:`);
      console.error(`Message: ${error.message}`);
      if (error.stack) {
        console.error(`Stack: ${error.stack}`);
      }
    }
  }

  /**
   * Test 4: Test folder creation with existing folder handling
   */
  async testExistingFolderHandling() {
    console.log('=== Test 4: Testing existing folder handling ===');
    
    try {
      // Create a folder
      const folderName = `test-existing-folder-${Date.now()}`;
      console.log(`Creating folder: ${folderName}`);
      
      // Import the actual KnowledgeStackService
      const knowledgeStackService = require('./src/services/KnowledgeStackService').default;
      
      // First creation attempt
      const firstFolderId = await knowledgeStackService.createSubfolder(folderName);
      console.log(`First creation - Folder ID: ${firstFolderId}`);
      
      // Second creation attempt (should handle existing folder)
      const secondFolderId = await knowledgeStackService.createSubfolder(folderName);
      console.log(`Second creation - Folder ID: ${secondFolderId}`);
      
      if (firstFolderId && secondFolderId && firstFolderId === secondFolderId) {
        console.log(`✅ Existing folder handling works correctly!`);
        console.log(`Both attempts returned the same folder ID: ${firstFolderId}`);
      } else {
        console.error(`❌ Existing folder handling failed`);
        console.log(`First ID: ${firstFolderId}`);
        console.log(`Second ID: ${secondFolderId}`);
      }
      
    } catch (error) {
      console.error(`❌ Error testing existing folder handling:`);
      console.error(`Message: ${error.message}`);
    }
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('🚀 Starting KnowledgeStack upload tests...');
    console.log('=========================================');
    
    try {
      // Test 1: Create test folder
      const folderId = await this.testCreateFolder();
      console.log('=========================================');
      
      // Test 2: Upload file to the created folder
      if (folderId) {
        await this.testUploadFileToKS(folderId);
      }
      console.log('=========================================');
      
      // Test 3: Test backend folder creation and file upload
      await this.testBackendFolderAndUpload();
      console.log('=========================================');
      
      // Test 4: Test existing folder handling
      await this.testExistingFolderHandling();
      console.log('=========================================');
      
      console.log('🎉 All tests completed!');
    } catch (error) {
      console.error('❌ Error running tests:', error.message);
      if (error.stack) {
        console.error('Stack:', error.stack);
      }
    }
  }
}

// Run the tests
if (require.main === module) {
  const test = new KnowledgeStackTest();
  test.runAllTests();
}

module.exports = KnowledgeStackTest;