import KnowledgeStackService from './src/services/KnowledgeStackService';
import axios from 'axios';

// KnowledgeStack API configuration from the service
const KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000";
const API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD";
const TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b";

async function getFolders() {
  try {
    // Create axios instance with authorization headers
    const axiosInstance = axios.create({
      baseURL: KNOWLEDGE_STACK_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000
    });

    // Get all folders
    const response = await axiosInstance.get(`/api/v1/tenant/${TENANT_ID}/folders`);
    console.log("Folders retrieved successfully:");
    console.log(JSON.stringify(response.data, null, 2));

    // Find Documents folder
    if (Array.isArray(response.data.results)) {
      const documentsFolder = response.data.results.find((folder: any) => folder.name === 'Documents');
      if (documentsFolder) {
        console.log(`\nFound Documents folder ID: ${documentsFolder.id}`);
        return documentsFolder.id;
      } else {
        console.log("Documents folder not found in results");
        return null;
      }
    } else {
      console.log("Unexpected response format. Expected results array.");
      return null;
    }
  } catch (error: any) {
    console.error("Error getting folders:", error.message);
    if (error.response) {
      console.error("Response status:", error.response.status);
      console.error("Response data:", JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

// Execute function
getFolders();
