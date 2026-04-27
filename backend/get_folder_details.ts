import KnowledgeStackService from './src/services/KnowledgeStackService';
import axios from 'axios';

// KnowledgeStack API configuration from the service
const KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000";
const API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD";
const TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b";
const TRAINING_COURSE_FOLDER_ID = "4ef03002-f1dc-47f1-bbc7-738226daf0ff";

async function getFolderDetails() {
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

    // Get folder details
    const response = await axiosInstance.get(`/api/v1/tenant/${TENANT_ID}/folders/${TRAINING_COURSE_FOLDER_ID}`);
    console.log("Folder details retrieved successfully:");
    console.log(JSON.stringify(response.data, null, 2));

    return response.data;
  } catch (error: any) {
    console.error("Error getting folder details:", error.message);
    if (error.response) {
      console.error("Response status:", error.response.status);
      console.error("Response data:", JSON.stringify(error.response.data, null, 2));
    }
    return null;
  }
}

// Execute function
getFolderDetails();
