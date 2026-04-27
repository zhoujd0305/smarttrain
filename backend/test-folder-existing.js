const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

// KnowledgeStack API configuration
const KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000";
const API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD";
const TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b";
const TRAINING_COURSE_FOLDER_ID = "a93f350c-e9f0-435d-9c53-41db77dd54e9";

// Test file path
const TEST_FILE_PATH = path.join(__dirname, '../test.pdf');

class KnowledgeStackExistingFolderTest {
  constructor() {
    this.axiosInstance = axios.create({
      baseURL: KNOWLEDGE_STACK_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    });
  }

  /**
   * Test 1: Create a test folder
   */
  async testCreateFolder(folderName) {
    console.log('=== Test 1: Creating test folder ===');
    console.log(`Creating folder: ${folderName}`);
    
    try {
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
   * Test 2: Try to create the same folder again (should handle existing folder)
   */
  async testExistingFolderHandling(folderName) {
    console.log('=== Test 2: Testing existing folder handling ===');
    console.log(`Trying to create existing folder: ${folderName}`);
    
    try {
      const response = await this.axiosInstance.post(
        `/api/v1/tenant/${TENANT_ID}/folders`,
        {
          name: folderName,
          parent_id: TRAINING_COURSE_FOLDER_ID
        },
        {
          validateStatus: function(status) {
            return status === 201 || status === 409;
          }
        }
      );
      
      if (response.status === 201) {
        console.log(`✅ Folder created successfully (unexpected - should have existed)`);
        console.log(`Folder ID: ${response.data.id}`);
        return response.data.id;
      } else if (response.status === 409) {
        console.log(`✅ Got expected 409 error - folder already exists`);
        console.log(`Error message: ${response.data.detail}`);
        
        // Now try to get the existing folder using the correct endpoint
        return await this.getExistingFolderId(folderName);
      }
    } catch (error) {
      console.error(`❌ Error testing existing folder:`);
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
   * Get existing folder ID using the correct endpoint
   */
  async getExistingFolderId(folderName) {
    console.log('=== Test 3: Getting existing folder ID ===');
    console.log(`Looking for folder: ${folderName}`);
    
    try {
      const response = await this.axiosInstance.get(
        `/api/v1/tenant/${TENANT_ID}/folders/contents`,
        {
          params: {
            folder_id: TRAINING_COURSE_FOLDER_ID,
            content_type: 'folder',
            name_filter: folderName
          }
        }
      );
      
      console.log(`✅ Folder contents retrieved successfully`);
      console.log(`Response status: ${response.status}`);
      console.log(`Response data structure:`, Object.keys(response.data));
      
      let foldersList = [];
      if (response.data && response.data.folders) {
        foldersList = response.data.folders;
        console.log(`Found ${foldersList.length} folders in response.folders`);
      } else if (Array.isArray(response.data)) {
        foldersList = response.data;
        console.log(`Found ${foldersList.length} folders in direct array`);
      } else if (response.data && Array.isArray(response.data.results)) {
        foldersList = response.data.results;
        console.log(`Found ${foldersList.length} folders in response.results`);
      } else {
        console.warn(`Unexpected response format`);
        foldersList = [];
      }
      
      if (foldersList.length > 0) {
        console.log(`Available folders:`);
        foldersList.forEach((folder, index) => {
          console.log(`${index + 1}. Name: ${folder.name}, ID: ${folder.id}`);
        });
        
        // Find exact match
        const existingFolder = foldersList.find(folder => folder.name === folderName);
        if (existingFolder) {
          console.log(`✅ Found exact match!`);
          console.log(`Folder Name: ${existingFolder.name}`);
          console.log(`Folder ID: ${existingFolder.id}`);
          return existingFolder.id;
        } else {
          console.error(`❌ No exact match found for folder: ${folderName}`);
          return null;
        }
      } else {
        console.error(`❌ No folders found`);
        return null;
      }
    } catch (error) {
      console.error(`❌ Error getting existing folder:`);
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
   * Test 4: Upload file to existing folder
   */
  async testUploadToExistingFolder(folderId, folderName) {
    console.log('=== Test 4: Uploading file to existing folder ===');
    console.log(`Uploading to folder: ${folderName} (ID: ${folderId})`);
    
    try {
      if (!folderId) {
        console.error('❌ No folder ID provided');
        return null;
      }
      
      if (!fs.existsSync(TEST_FILE_PATH)) {
        console.error(`❌ Test file not found at: ${TEST_FILE_PATH}`);
        return null;
      }
      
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
      console.log(`Response status: ${response.status}`);
      console.log(`Job ID: ${response.data.job_id || 'N/A'}`);
      console.log(`Document ID: ${response.data.document_id || 'N/A'}`);
      
      return response.data.job_id;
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
   * Run all tests
   */
  async runAllTests() {
    console.log('🚀 Starting existing folder handling tests...');
    console.log('=========================================');
    
    try {
      const folderName = `test-course-${Date.now()}`;
      console.log(`Testing with folder name: ${folderName}`);
      console.log('=========================================');
      
      // Test 1: Create initial folder
      const firstFolderId = await this.testCreateFolder(folderName);
      console.log('=========================================');
      
      if (!firstFolderId) {
        console.error('❌ Test failed: Could not create initial folder');
        return;
      }
      
      // Test 2: Try to create same folder again
      const existingFolderId = await this.testExistingFolderHandling(folderName);
      console.log('=========================================');
      
      if (!existingFolderId) {
        console.error('❌ Test failed: Could not handle existing folder');
        return;
      }
      
      // Verify folder IDs match
      if (firstFolderId === existingFolderId) {
        console.log('✅ Folder IDs match! System correctly returned existing folder ID');
        console.log(`Folder ID: ${existingFolderId}`);
      } else {
        console.error('❌ Folder IDs do not match!');
        console.log(`First folder ID: ${firstFolderId}`);
        console.log(`Existing folder ID: ${existingFolderId}`);
      }
      console.log('=========================================');
      
      // Test 3: Upload file to existing folder
      const jobId = await this.testUploadToExistingFolder(existingFolderId, folderName);
      console.log('=========================================');
      
      if (jobId) {
        console.log('✅ All tests passed!');
        console.log('📋 Test Summary:');
        console.log(`- Folder name: ${folderName}`);
        console.log(`- Folder ID: ${existingFolderId}`);
        console.log(`- File upload job ID: ${jobId}`);
        console.log(`- System correctly handled existing folder scenario`);
      } else {
        console.error('❌ Test failed: File upload to existing folder failed');
      }
      
    } catch (error) {
      console.error('❌ Error running tests:', error.message);
      if (error.stack) {
        console.error('Stack:', error.stack);
      }
    } finally {
      console.log('=========================================');
      console.log('🎉 Test completed!');
    }
  }
}

// Run the tests
if (require.main === module) {
  const test = new KnowledgeStackExistingFolderTest();
  test.runAllTests();
}

module.exports = KnowledgeStackExistingFolderTest;