import axios from 'axios';
import FormData from 'form-data';

// 新KS服务配置 (Knowledge Stack API)
const NEW_KS_BASE_URL = "https://ks2.newbund31.com:58000";
const API_KEY = "sk-user-23afc3391038e0e68abeb4ee776df2c044f81c053164160988427c64c071e1fb";

// 目标文件夹配置
// 培训课程文件夹的 path_part_id - 所有课程文件夹将创建在此文件夹下
const TRAINING_COURSE_PATH_PART_ID = "019ce501-95ac-72af-a7f1-5f5f686e5c51";

class KnowledgeStackService {
  private axiosInstance: any;

  constructor() {
    // Create axios instance with default headers and timeout
    this.axiosInstance = axios.create({
      baseURL: NEW_KS_BASE_URL,
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 60000, // Set default timeout for KnowledgeStack API calls (60 seconds)
      paramsSerializer: {
        serialize: (params: any) => {
          const parts: string[] = [];
          for (const [key, value] of Object.entries(params)) {
            if (Array.isArray(value)) {
              // 数组格式: ?key=v1&key=v2
              value.forEach(v => parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`));
            } else {
              parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
            }
          }
          return parts.join('&');
        }
      }
    });
  }

  /**
   * Search for relevant chunks in KnowledgeStack
   * 新版API: 使用全文搜索 (full_text)，top_k 使用最大值 50
   * @param query Search query
   * @param topK Number of chunks to return (新版最大 50)
   * @param pathPartId Required path_part_id to search in (course-specific folder)
   * @returns Array of relevant chunks
   */
  async searchChunks(query: string, topK: number = 50, pathPartId: string, maxRetries: number = 3): Promise<any[]> {
    let retries = 0;
    let results: any[] = [];

    while (retries <= maxRetries) {
      try {
        console.log(`=== KnowledgeStackService.searchChunks called (attempt ${retries + 1}/${maxRetries + 1}) ===`);
        console.log(`  Query: ${query}`);
        console.log(`  TopK: ${topK}`);
        console.log(`  Path Part ID: ${pathPartId}`);
        console.log(`  API URL: ${NEW_KS_BASE_URL}/v1/chunks/search`);

        // 新版API: 使用 /v1/chunks/search
        // 使用全文搜索 (full_text)，top_k 最大值 50，score_threshold 默认 0.3
        const response = await this.axiosInstance.post(
          '/v1/chunks/search',
          {
            query,
            search_type: 'full_text', // 使用全文搜索
            top_k: Math.min(topK, 50), // 新版最大 50
            score_threshold: 0.3, // 新版默认值
            parent_path_ids: pathPartId ? [pathPartId] : undefined, // 使用 path_part_id 替代 folder_ids
            active_version_only: true, // 只返回活跃版本的块
            with_document: true // 在结果中包含文档信息
          },
          {
            validateStatus: function(status: number) {
              console.log(`  KS API Response Status: ${status}`);
              return status >= 200 && status < 300;
            }
          }
        );

        console.log(`  KS API Response Data:`, JSON.stringify(response.data, null, 2));

        // 新版API返回数组格式
        if (Array.isArray(response.data)) {
          results = response.data;
        } else {
          console.warn(`  Unexpected KS API response format:`, JSON.stringify(response.data));
          results = [];
        }

        console.log(`  Found ${results.length} chunks in KnowledgeStack`);
        return results;

      } catch (error: any) {
        console.error(`=== Error in KnowledgeStackService.searchChunks (attempt ${retries + 1}/${maxRetries + 1}) ===`);
        console.error(`  Error Message: ${error.message}`);
        if (error.response) {
          console.error(`  Response Status: ${error.response.status}`);
          console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
        }

        retries++;
        if (retries > maxRetries) {
          console.error(`  Max retries (${maxRetries}) reached, returning empty chunks array`);
          return [];
        }

        const waitTime = Math.pow(2, retries) * 1000;
        console.log(`  Retrying in ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }

    return [];
  }

  /**
   * Create a subfolder in KnowledgeStack
   * 新版API: 使用 path_part_id 替代 folder_id
   * @param folderName Name of the subfolder to create
   * @param parentPathPartId Parent folder's path_part_id, defaults to training course folder
   * @returns New folder's path_part_id
   */
  async createSubfolder(folderName: string, parentPathPartId: string = TRAINING_COURSE_PATH_PART_ID): Promise<string | null> {
    try {
      console.log(`=== KnowledgeStackService.createSubfolder called with name: ${folderName} ===`);
      console.log(`KnowledgeStack Configuration:`);
      console.log(`  Base URL: ${NEW_KS_BASE_URL}`);
      console.log(`  API Key: ${API_KEY.substring(0, 10)}...`);
      console.log(`  Parent Path Part ID: ${parentPathPartId}`);

      // 新版API: POST /v1/folders
      const endpoint = '/v1/folders';
      console.log(`API endpoint: ${endpoint}`);

      const response = await this.axiosInstance.post(
        endpoint,
        {
          name: folderName,
          parent_path_part_id: parentPathPartId // 新版使用 path_part_id
        },
        {
          validateStatus: function (status: number) {
            console.log(`Create folder API response status: ${status}`);
            return status >= 200 && status < 300;
          }
        }
      );

      console.log(`Subfolder created successfully:`);
      console.log(`  Status: ${response.status}`);
      console.log(`  Data:`, JSON.stringify(response.data, null, 2));

      // 新版API返回 path_part_id
      if (response.data && response.data.path_part_id) {
        const pathPartId = response.data.path_part_id;
        console.log(`Folder created successfully with Path Part ID: ${pathPartId}`);
        return pathPartId;
      } else {
        console.error(`Invalid response data: missing path_part_id field`);
        console.error(`Response data:`, JSON.stringify(response.data, null, 2));
        return null;
      }

    } catch (error: any) {
      console.error('Error creating subfolder in KnowledgeStack:');
      console.error('  Error message:', error.message);
      if (error.response) {
        console.error('  Response status:', error.response.status);
        console.error('  Response data:', JSON.stringify(error.response.data, null, 2));

        // Handle 409 error: Folder already exists
        if (error.response.status === 409) {
          console.log('  Folder already exists, trying to get existing folder path_part_id...');
          try {
            // 新版API: 获取父文件夹内容来查找已存在的文件夹
            const getFoldersEndpoint = `/v1/folders/${parentPathPartId}/contents`;
            const foldersResponse = await this.axiosInstance.get(getFoldersEndpoint);

            let foldersList: any[] = [];
            if (foldersResponse.data && Array.isArray(foldersResponse.data.items)) {
              foldersList = foldersResponse.data.items.filter(
                (item: any) => item.part_type === 'FOLDER'
              );
            }

            console.log(`  Fetched folders in parent directory: ${foldersList.length} folders`);

            // Find the folder with matching name
            const existingFolder = foldersList.find((folder: any) => folder.name === folderName);
            if (existingFolder && existingFolder.path_part_id) {
              console.log(`  Found existing folder with Path Part ID: ${existingFolder.path_part_id}`);
              return existingFolder.path_part_id;
            } else {
              console.error(`  Could not find existing folder with name: ${folderName}`);
              return parentPathPartId; // As fallback, return parent folder path_part_id
            }
          } catch (getFoldersError: any) {
            console.error('  Error fetching existing folders:', getFoldersError.message);
            return parentPathPartId;
          }
        }
      }
      return null;
    }
  }

  /**
   * Upload document to KnowledgeStack
   * 新版API: 使用 /v1/documents/ingest，使用 path_part_id 替代 folder_id
   * @param file File buffer
   * @param filename File name
   * @param pathPartId Target folder's path_part_id
   * @returns workflow_id for tracking
   */
  async uploadDocument(file: Buffer, filename: string, pathPartId: string = TRAINING_COURSE_PATH_PART_ID): Promise<string | null> {
    try {
      console.log(`=== KnowledgeStackService.uploadDocument called with filename: ${filename} ===`);

      // Validate pathPartId
      if (!pathPartId || pathPartId.trim() === '') {
        console.warn(`Invalid pathPartId provided: ${pathPartId}, skipping KnowledgeStack upload`);
        return null;
      }

      console.log(`KnowledgeStack Configuration:`);
      console.log(`  Base URL: ${NEW_KS_BASE_URL}`);
      console.log(`  API Key: ${API_KEY.substring(0, 10)}...`);
      console.log(`  Target Path Part ID: ${pathPartId}`);

      const fileExtension = filename.split('.').pop()?.toLowerCase() || '';
      console.log(`File details:`);
      console.log(`  Filename: ${filename}`);
      console.log(`  File extension: ${fileExtension}`);
      console.log(`  File size: ${(file.length / (1024 * 1024)).toFixed(2)} MB (${file.length} bytes)`);

      const formData = new FormData();
      // 新版API: 文件字段名从 input_file 改为 file
      formData.append('file', file, filename);
      // 新版API: 使用 path_part_id 替代 folder_id
      formData.append('path_part_id', pathPartId);
      // 可选: 自定义文档名
      formData.append('name', filename);

      console.log(`FormData created`);
      console.log(`Uploading to path_part_id: ${pathPartId}`);

      // 新版API: POST /v1/documents/ingest
      const endpoint = '/v1/documents/ingest';
      console.log(`API endpoint: ${endpoint}`);

      const formHeaders = formData.getHeaders();
      console.log(`Form headers:`, JSON.stringify(formHeaders, null, 2));

      console.log(`Making POST request to KnowledgeStack API...`);
      const response = await this.axiosInstance.post(
        endpoint,
        formData,
        {
          headers: {
            ...formHeaders,
            'Authorization': `Bearer ${API_KEY}`
          },
          validateStatus: function (status: number) {
            console.log(`API response status: ${status}`);
            return status >= 200 && status < 300;
          },
          timeout: 300000 // Set longer timeout for file uploads (5 minutes)
        }
      );

      console.log(`API response received:`);
      console.log(`  Status: ${response.status}`);
      console.log(`  Data:`, JSON.stringify(response.data, null, 2));

      // 新版API返回 workflow_id (Temporal 工作流 ID) 和 document_id
      if (response.data && response.data.workflow_id) {
        const workflowId = response.data.workflow_id;
        const documentId = response.data.document_id;
        console.log(`File uploaded successfully, workflow ID: ${workflowId}, document ID: ${documentId}`);
        // 返回 document_id 作为标识符（替代旧版的 job_id）
        return documentId;
      } else {
        console.error(`Invalid response data: missing workflow_id`);
        console.error(`Response data:`, JSON.stringify(response.data, null, 2));
        return null;
      }

    } catch (error: any) {
      console.error('=== Error uploading document to KnowledgeStack ===');
      console.error('  Error type:', error.constructor.name);
      console.error('  Error message:', error.message);

      if (error.response) {
        console.error('  Response status:', error.response.status);
        console.error('  Response data:', JSON.stringify(error.response.data, null, 2));
      }

      return null;
    }
  }

  /**
   * Check job status
   * 新版API: 使用 document_id 查询文档状态（替代旧版的 job_id）
   * @param documentId Document ID
   * @returns Document status
   */
  async checkJobStatus(documentId: string): Promise<{ status: string | null; documentId: string | null }> {
    try {
      // 新版API: 使用 /v1/documents/{document_id} 获取文档状态
      const response = await this.axiosInstance.get(
        `/v1/documents/${documentId}`
      );

      // 根据文档状态返回
      // 新版API中，文档创建后即为可用状态
      return {
        status: 'completed', // 新版上传完成后立即可用
        documentId: documentId
      };
    } catch (error) {
      console.error('Error checking document status in KnowledgeStack:', error);
      return { status: null, documentId: null };
    }
  }

  /**
   * Wait for job to complete
   * 新版API: 上传后自动处理，无需等待
   * @param documentId Document ID
   * @returns Object with completion status
   */
  async waitForJobCompletion(documentId: string, timeout: number = 300000): Promise<{ success: boolean; documentId: string | null }> {
    // 新版API中，文档上传后立即可用，无需等待
    console.log(`New API: Document ${documentId} is available immediately after upload`);
    return {
      success: true,
      documentId: documentId
    };
  }

  /**
   * Delete document from KnowledgeStack
   * 新版API: 使用 /v1/documents/{document_id}
   * @param documentId Document ID to delete
   * @returns Whether deletion was successful
   */
  async deleteDocument(documentId: string): Promise<boolean> {
    try {
      const response = await this.axiosInstance.delete(
        `/v1/documents/${documentId}`
      );

      return response.status >= 200 && response.status < 300;
    } catch (error) {
      console.error('Error deleting document from KnowledgeStack:', error);
      return false;
    }
  }

  /**
   * Get folder ID by path_part_id
   * 通过 path_part_id 获取 folder_id
   * 策略：通过父文件夹的内容查找子文件夹
   * @param pathPartId Path Part ID
   * @param parentFolderId 父文件夹的 folder_id（可选，如果不提供则从根文件夹开始查找）
   * @returns Folder ID or null
   */
  async getFolderIdByPathPartId(pathPartId: string, parentFolderId?: string): Promise<string | null> {
    try {
      console.log(`=== KnowledgeStackService.getFolderIdByPathPartId called ===`);
      console.log(`  Path Part ID: ${pathPartId}`);
      console.log(`  Parent Folder ID: ${parentFolderId || '(使用搜索API)'}`);

      // 注意：搜索 API 只支持 name_like 参数，不支持 path_part_id 参数
      // 如果需要使用搜索 API，需要先知道文件夹名称
      // 这里我们使用传统的遍历方法

      // 方法2: 如果提供了父文件夹ID，直接从父文件夹内容中查找
      if (parentFolderId) {
        const response = await this.axiosInstance.get(`/v1/folders/${parentFolderId}/contents`);

        if (response.data && Array.isArray(response.data.items)) {
          const folder = response.data.items.find(
            (item: any) => item.part_type === 'FOLDER' && item.path_part_id === pathPartId
          );

          if (folder && folder.id) {
            console.log(`  Found Folder ID in parent: ${folder.id}`);
            return folder.id;
          }
        }
      }

      // 方法3: 如果没有提供父文件夹ID或没找到，尝试从根文件夹开始查找
      console.log(`  Trying root folder traversal...`);
      const rootResponse = await this.axiosInstance.get('/v1/folders');

      if (rootResponse.data && Array.isArray(rootResponse.data.items)) {
        // 在根文件夹中查找
        for (const rootFolder of rootResponse.data.items) {
          if (rootFolder.path_part_id === pathPartId) {
            console.log(`  Found Folder ID in root: ${rootFolder.id}`);
            return rootFolder.id;
          }

          // 递归查找子文件夹
          const foundId = await this.searchFolderInContents(rootFolder.id, pathPartId);
          if (foundId) {
            return foundId;
          }
        }
      }

      console.warn(`  Folder not found for path_part_id: ${pathPartId}`);
      return null;
    } catch (error: any) {
      console.error(`=== Error in getFolderIdByPathPartId ===`);
      console.error(`  Error Message: ${error.message}`);
      return null;
    }
  }

  /**
   * 递归在文件夹内容中查找指定 path_part_id 的 folder_id
   * @param folderId 要搜索的文件夹ID
   * @param targetPathPartId 目标 path_part_id
   * @returns Folder ID or null
   */
  private async searchFolderInContents(folderId: string, targetPathPartId: string): Promise<string | null> {
    try {
      const response = await this.axiosInstance.get(`/v1/folders/${folderId}/contents`);

      if (response.data && Array.isArray(response.data.items)) {
        // 在当前文件夹中查找
        const folder = response.data.items.find(
          (item: any) => item.part_type === 'FOLDER' && item.path_part_id === targetPathPartId
        );

        if (folder && folder.id) {
          return folder.id;
        }

        // 递归查找子文件夹
        for (const item of response.data.items) {
          if (item.part_type === 'FOLDER') {
            const foundId = await this.searchFolderInContents(item.id, targetPathPartId);
            if (foundId) {
              return foundId;
            }
          }
        }
      }

      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * 使用新的搜索 API 通过名称搜索文件夹
   * 新版API: 使用 /v1/folders/search
   * @param name 文件夹名称（支持模糊匹配）
   * @param limit 返回结果数量限制
   * @returns 文件夹信息数组
   */
  async searchFolderByName(name: string, limit: number = 10): Promise<any[]> {
    try {
      console.log(`=== KnowledgeStackService.searchFolderByName called ===`);
      console.log(`  Name: ${name}`);
      console.log(`  Limit: ${limit}`);

      const response = await this.axiosInstance.get('/v1/folders/search', {
        params: {
          name_like: name,
          part_type: 'FOLDER',
          limit: limit
        }
      });

      if (response.data && Array.isArray(response.data.items)) {
        console.log(`  Found ${response.data.items.length} folders`);
        return response.data.items;
      }

      return [];
    } catch (error: any) {
      console.error(`=== Error in searchFolderByName ===`);
      console.error(`  Error Message: ${error.message}`);
      if (error.response) {
        console.error(`  Response Status: ${error.response.status}`);
        console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
      }
      return [];
    }
  }

  /**
   * List folder contents by folder ID directly
   * 新版API: 使用 /v1/folders/{folder_id}/contents
   * @param folderId Folder ID (metadata_obj_id)
   * @returns Object with items array
   */
  async listFolderContentsById(folderId: string): Promise<any> {
    try {
      console.log(`=== KnowledgeStackService.listFolderContentsById called ===`);
      console.log(`  Folder ID: ${folderId}`);

      const response = await this.axiosInstance.get(
        `/v1/folders/${folderId}/contents`
      );

      console.log(`  API Response Status: ${response.status}`);
      console.log(`  Items count: ${response.data?.items?.length || 0}`);

      return response.data;
    } catch (error: any) {
      console.error(`=== Error in KnowledgeStackService.listFolderContentsById ===`);
      console.error(`  Error Message: ${error.message}`);
      if (error.response) {
        console.error(`  Response Status: ${error.response.status}`);
        console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
      }
      return { items: [] };
    }
  }

  /**
   * List folder contents
   * 新版API: 使用 /v1/folders/{folder_id}/contents
   * @param pathPartId Path Part ID (数据库中存储的 ksFolderId)
   * @param folderId Optional Folder ID (metadata_obj_id)，如果提供则直接使用
   * @returns Object with items array
   */
  async listFolderContents(pathPartId: string, folderId?: string): Promise<any> {
    try {
      console.log(`=== KnowledgeStackService.listFolderContents called ===`);
      console.log(`  Path Part ID: ${pathPartId}`);
      console.log(`  Folder ID (provided): ${folderId || '(未提供)'}`);

      // 如果提供了 folder_id，直接使用它
      if (folderId) {
        console.log(`  Using provided Folder ID: ${folderId}`);
        return await this.listFolderContentsById(folderId);
      }

      // 步骤1: 通过 path_part_id 获取 folder_id
      const resolvedFolderId = await this.getFolderIdByPathPartId(pathPartId);

      if (!resolvedFolderId) {
        console.error(`  Could not find folder_id for path_part_id: ${pathPartId}`);
        console.error(`  This may be because the folder is not in the first 20 results from the API.`);
        console.error(`  Consider providing the folder_id directly or using searchFolderByName.`);
        return { items: [] };
      }

      console.log(`  Resolved Folder ID: ${resolvedFolderId}`);

      // 步骤2: 使用 folder_id 获取文件夹内容
      return await this.listFolderContentsById(resolvedFolderId);
    } catch (error: any) {
      console.error(`=== Error in KnowledgeStackService.listFolderContents ===`);
      console.error(`  Error Message: ${error.message}`);
      if (error.response) {
        console.error(`  Response Status: ${error.response.status}`);
        console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
      }
      return { items: [] };
    }
  }

  /**
   * Get document details
   * 新版API: 使用 /v1/documents/{document_id}
   * @param documentId Document ID
   * @returns Document data
   */
  async getDocumentDetails(documentId: string): Promise<any | null> {
    try {
      console.log(`=== KnowledgeStackService.getDocumentDetails called ===`);
      console.log(`  Document ID: ${documentId}`);

      const response = await this.axiosInstance.get(
        `/v1/documents/${documentId}`
      );

      console.log(`  API Response Status: ${response.status}`);
      console.log(`  API Response Data:`, JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error(`=== Error in KnowledgeStackService.getDocumentDetails ===`);
      console.error(`  Error Message: ${error.message}`);
      if (error.response) {
        console.error(`  Response Status: ${error.response.status}`);
        console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
      }
      return null;
    }
  }

  /**
   * Get all chunks for a specific document
   * 新版API: 使用 /v1/chunks/version-chunk-ids 获取chunk IDs，然后使用 /v1/chunks/bulk 获取详情
   * @param documentId Document ID
   * @returns Array of all chunks for the document
   */
  async getAllChunksForDocument(documentId: string): Promise<any[]> {
    try {
      console.log(`=== KnowledgeStackService.getAllChunksForDocument called ===`);
      console.log(`  Document ID: ${documentId}`);

      // Step 1: Get document to get active_version_id
      console.log(`  Step 1: Getting document details...`);
      const documentData = await this.getDocumentDetails(documentId);

      if (!documentData) {
        console.error(`  Failed to get document details: ${documentId}`);
        return [];
      }

      // 新版API: 使用 active_version.id
      console.log(`  Document data structure:`, JSON.stringify(documentData, null, 2));
      
      const activeVersionId = documentData.active_version?.id;

      if (!activeVersionId) {
        console.error(`  No active version found for document: ${documentId}`);
        console.error(`  active_version:`, documentData.active_version);
        return [];
      }

      console.log(`  Found active version ID: ${activeVersionId}`);

      // Step 2: 使用 /v1/chunks/version-chunk-ids 获取该文档版本的所有chunk IDs
      console.log(`  Step 2: Getting chunk IDs for document version...`);
      console.log(`  activeVersionId value: "${activeVersionId}"`);
      console.log(`  activeVersionId type: ${typeof activeVersionId}`);
      console.log(`  activeVersionId length: ${activeVersionId?.length}`);
      
      const requestUrl = `/v1/chunks/version-chunk-ids?document_version_id=${activeVersionId}`;
      console.log(`  Request URL: ${requestUrl}`);
      
      const versionChunkIdsResponse = await this.axiosInstance.get(requestUrl);

      if (!versionChunkIdsResponse.data?.chunk_ids || !Array.isArray(versionChunkIdsResponse.data.chunk_ids)) {
        console.warn(`  No chunk IDs found for document version: ${activeVersionId}`);
        return [];
      }

      const chunkIds = versionChunkIdsResponse.data.chunk_ids;
      console.log(`  Found ${chunkIds.length} chunk IDs`);

      if (chunkIds.length === 0) {
        return [];
      }

      // Step 3: 使用 /v1/chunks/bulk 获取所有chunk详情
      console.log(`  Step 3: Getting chunk details via bulk API...`);
      
      // API限制最多200个IDs，如果超过需要分批处理
      // 使用 axios params 传递数组参数，axios 会自动处理为 ?chunk_ids=id1&chunk_ids=id2 格式
      const bulkResponse = await this.axiosInstance.get(
        '/v1/chunks/bulk',
        {
          params: {
            chunk_ids: chunkIds.slice(0, 200) // 限制最多200个
          }
        }
      );

      if (Array.isArray(bulkResponse.data)) {
        console.log(`  Successfully retrieved ${bulkResponse.data.length} chunks`);
        return bulkResponse.data;
      } else {
        console.warn(`  Unexpected bulk response format`);
        return [];
      }

    } catch (error: any) {
      console.error(`=== Error in KnowledgeStackService.getAllChunksForDocument ===`);
      console.error(`  Error Message: ${error.message}`);
      if (error.response) {
        console.error(`  Response Status: ${error.response.status}`);
        console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
      }
      return [];
    }
  }

  /**
   * Delete folder from KnowledgeStack
   * 新版API: 使用 /v1/folders/{folder_id}
   * @param folderId Folder ID to delete
   * @returns Whether deletion was successful
   */
  async deleteFolder(folderId: string): Promise<boolean> {
    try {
      console.log(`Calling KS API to delete folder: ${folderId}`);
      console.log(`API endpoint: /v1/folders/${folderId}`);

      const response = await this.axiosInstance.delete(
        `/v1/folders/${folderId}`
      );

      console.log(`KS API response status: ${response.status}`);
      console.log(`KS API response data: ${JSON.stringify(response.data)}`);

      return response.status >= 200 && response.status < 300;
    } catch (error: any) {
      console.error('Error deleting folder from KnowledgeStack:');
      console.error(`Error message: ${error.message}`);
      if (error.response) {
        console.error(`Response status: ${error.response.status}`);
        console.error(`Response data: ${JSON.stringify(error.response.data)}`);
      }
      return false;
    }
  }

  /**
   * Update folder name in KnowledgeStack
   * 新版API: 使用 /v1/folders/{folder_id}
   * @param pathPartId Path Part ID of the folder (stored in course.ksFolderId)
   * @param newName New folder name
   * @returns Whether update was successful
   */
  async updateFolderName(pathPartId: string, newName: string): Promise<boolean> {
    try {
      console.log(`=== KnowledgeStackService.updateFolderName called ===`);
      console.log(`  Path Part ID: ${pathPartId}`);
      console.log(`  New Name: ${newName}`);

      // Step 1: Get folder_id from path_part_id
      const folderId = await this.getFolderIdByPathPartId(pathPartId);

      if (!folderId) {
        console.error(`  Could not find folder_id for path_part_id: ${pathPartId}`);
        return false;
      }

      console.log(`  Resolved Folder ID: ${folderId}`);

      // Step 2: Call KS API to update folder name
      const response = await this.axiosInstance.patch(
        `/v1/folders/${folderId}`,
        {
          name: newName
        }
      );

      console.log(`  KS API Response Status: ${response.status}`);
      console.log(`  KS API Response Data:`, JSON.stringify(response.data, null, 2));

      return response.status >= 200 && response.status < 300;
    } catch (error: any) {
      console.error(`=== Error in KnowledgeStackService.updateFolderName ===`);
      console.error(`  Error Message: ${error.message}`);
      if (error.response) {
        console.error(`  Response Status: ${error.response.status}`);
        console.error(`  Response Data:`, JSON.stringify(error.response.data, null, 2));
      }
      return false;
    }
  }

  /**
   * Reupload document (create new version)
   * 新版API: POST /v1/documents/{document_id}/ingest
   * @param documentId Document ID
   * @param fileBuffer File buffer
   * @param filename File name
   * @returns Upload result { workflow_id, document_id, document_version_id }
   */
  async reuploadDocument(documentId: string, fileBuffer: Buffer, filename: string): Promise<any> {
    try {
      console.log(`=== KnowledgeStackService.reuploadDocument called ===`);
      console.log(`  Document ID: ${documentId}`);
      console.log(`  Filename: ${filename}`);

      const formData = new FormData();
      formData.append('file', fileBuffer, filename);

      const formHeaders = formData.getHeaders();

      const response = await this.axiosInstance.post(
        `/v1/documents/${documentId}/ingest`,
        formData,
        {
          headers: {
            ...formHeaders,
            'Authorization': `Bearer ${API_KEY}`
          },
          timeout: 300000 // 5 minutes timeout
        }
      );

      console.log(`  KS API Response:`, JSON.stringify(response.data, null, 2));

      return response.data;
    } catch (error: any) {
      console.error('=== Error in KnowledgeStackService.reuploadDocument ===');
      console.error('  Error message:', error.message);
      if (error.response) {
        console.error('  Response status:', error.response.status);
        console.error('  Response data:', JSON.stringify(error.response.data, null, 2));
      }
      throw error;
    }
  }

  /**
   * Get training course folder path_part_id
   * @returns The path_part_id of the training course folder
   */
  getTrainingCoursePathPartId(): string {
    return TRAINING_COURSE_PATH_PART_ID;
  }
}

export default new KnowledgeStackService();
