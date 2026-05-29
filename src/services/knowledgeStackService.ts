// KnowledgeStack API 服务 - 通过后端代理访问KS2 API（解决CORS问题）
import axios from 'axios';

// 后端API基础URL（使用相对路径，让请求通过当前域名）
const API_BASE_URL = '/api';

// 目标文件夹配置
// 培训课程文件夹的 path_part_id - 所有课程文件夹将创建在此文件夹下
const TRAINING_COURSE_PATH_PART_ID = "019ce501-95ac-72af-a7f1-5f5f686e5c51";

class KnowledgeStackService {
  private axiosInstance: any;

  constructor() {
    // 使用相对路径访问后端API，避免CORS问题
    this.axiosInstance = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 60000
    });

    // 添加请求拦截器，自动附加认证头
    this.axiosInstance.interceptors.request.use(
      (config: any) => {
        const token = localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error: any) => {
        return Promise.reject(error);
      }
    );
  }

  /**
   * 搜索文件夹
   * 通过后端代理访问KS2 API，避免前端CORS问题
   * @param name 文件夹名称（支持模糊匹配）
   * @param limit 返回结果数量限制
   * @returns 文件夹列表
   */
  async searchFolderByName(name: string, limit: number = 10) {
    try {
      console.log(`=== KnowledgeStackService.searchFolderByName called ===`);
      console.log(`  Name: ${name}`);
      console.log(`  Limit: ${limit}`);

      // 通过后端代理访问KS2 API
      const response = await this.axiosInstance.get(
        '/files/ks/folders/search',
        {
          params: { name, limit }
        }
      );

      // 后端返回的数据结构: { message: string, data: KS响应数据 }
      return response.data.data;
    } catch (error) {
      console.error('Error searching folders:', error);
      throw error;
    }
  }

  /**
   * 获取文件夹内容
   * 通过后端代理访问KS2 API，避免前端CORS问题
   * @param folderId 文件夹 ID (path_part_id)
   * @param contentType 内容类型: 'documents', 'folders', 'all'
   * @param folderMetadataId 可选的 folder metadata ID (metadata_obj_id)，如果提供则直接使用
   * @param folderName 可选的文件夹名称，用于搜索API优化查找
   * @returns 文件夹内容
   */
  async listFolderContents(folderId: string, contentType: string = 'all', folderMetadataId?: string, folderName?: string) {
    try {
      console.log(`=== KnowledgeStackService.listFolderContents called ===`);
      console.log(`  Folder ID (path_part_id): ${folderId}`);
      console.log(`  Content Type: ${contentType}`);
      console.log(`  Folder Metadata ID: ${folderMetadataId || 'not provided'}`);
      console.log(`  Folder Name: ${folderName || 'not provided'}`);

      // 通过后端代理访问KS2 API
      const params: any = { contentType };
      if (folderMetadataId) {
        params.folderMetadataId = folderMetadataId;
      }
      if (folderName) {
        params.folderName = folderName;
      }

      const response = await this.axiosInstance.get(
        `/files/ks/folders/${folderId}/contents`,
        { params }
      );

      // 后端返回的数据结构: { message: string, data: KS响应数据 }
      return response.data.data;
    } catch (error) {
      console.error('Error listing folder contents:', error);
      throw error;
    }
  }

  /**
   * 获取文档详情
   * 通过后端代理访问KS2 API，避免前端CORS问题
   * @param documentId 文档 ID
   * @returns 文档详情
   */
  async getDocumentById(documentId: string) {
    try {
      console.log(`=== KnowledgeStackService.getDocumentById called ===`);
      console.log(`  Document ID: ${documentId}`);

      // 通过后端代理访问KS2 API
      const response = await this.axiosInstance.get(
        `/files/ks/documents/${documentId}`
      );

      // 后端返回的数据结构: { message: string, data: KS响应数据 }
      return response.data.data;
    } catch (error) {
      console.error('Error getting document:', error);
      throw error;
    }
  }

  /**
   * 获取文档的所有 chunks
   * 通过后端代理访问KS2 API，避免前端CORS问题
   * @param documentId 文档 ID
   * @returns 文档的所有 chunks
   */
  async getAllChunksForDocument(documentId: string) {
    try {
      console.log(`=== KnowledgeStackService.getAllChunksForDocument called ===`);
      console.log(`  Document ID: ${documentId}`);

      // 通过后端代理访问KS2 API
      const response = await this.axiosInstance.get(
        `/files/ks/documents/${documentId}/chunks`
      );

      // 后端返回的数据结构: { message: string, data: KS响应数据 }
      return response.data.data || [];
    } catch (error) {
      console.error('Error getting chunks for document:', error);
      throw error;
    }
  }

  /**
   * 获取文档的所有 chunks（过滤后的文本和表格内容）
   * @param documentId 文档 ID
   * @returns 过滤后的文档 chunks
   */
  async getDocumentContentChunks(documentId: string) {
    try {
      const allChunks = await this.getAllChunksForDocument(documentId);

      // 过滤出 TEXT 和 TABLE 类型的 chunks
      const contentChunks = allChunks.filter((chunk: any) => {
        return chunk.chunk_type === 'TEXT' || chunk.chunk_type === 'TABLE';
      });

      // 按 materialized_path 排序（新版没有 seq_num）
      contentChunks.sort((a: any, b: any) => {
        return (a.materialized_path || '').localeCompare(b.materialized_path || '');
      });

      return contentChunks;
    } catch (error) {
      console.error('Error getting document content chunks:', error);
      throw error;
    }
  }

  /**
   * 获取文档的完整内容（拼接 chunks）
   * @param documentId 文档 ID
   * @returns 文档的完整内容
   */
  async getDocumentFullContent(documentId: string) {
    try {
      const contentChunks = await this.getDocumentContentChunks(documentId);

      // 拼接 chunks 内容
      const fullContent = contentChunks.map((chunk: any) => {
        if (chunk.chunk_type === 'TABLE') {
          return `[TABLE_START]${chunk.content}[TABLE_END]`;
        }
        return chunk.content;
      }).join('\n');

      return fullContent;
    } catch (error) {
      console.error('Error getting document full content:', error);
      throw error;
    }
  }

  /**
   * 查询文档状态（替代旧版的 job 状态查询）
   * 新版API: 文档上传后立即可用，无需查询 job 状态
   * @param documentId 文档 ID
   * @returns 文档状态
   */
  async checkJobStatus(documentId: string) {
    try {
      console.log(`=== KnowledgeStackService.checkJobStatus called ===`);
      console.log(`  Document ID: ${documentId}`);

      // 新版API中文档创建后即为可用状态
      return {
        status: 'completed',
        document_id: documentId
      };
    } catch (error) {
      console.error('Error checking document status:', error);
      throw error;
    }
  }

  /**
   * 重新上传文档（上传新版本）
   * 使用 KS API: POST /v1/documents/{document_id}/ingest
   * 这会创建一个新的文档版本并触发解析流程
   * @param documentId 文档 ID
   * @param file 文件对象
   * @returns 上传结果 { workflow_id, document_id, document_version_id }
   */
  async reuploadDocument(documentId: string, file: File) {
    try {
      console.log(`=== KnowledgeStackService.reuploadDocument called ===`);
      console.log(`  Document ID: ${documentId}`);
      console.log(`  File: ${file.name}`);

      // 创建 FormData
      const formData = new FormData();
      formData.append('file', file);

      // 通过后端代理访问KS2 API
      // 使用 POST /v1/documents/{document_id}/ingest 上传新版本
      const response = await this.axiosInstance.post(
        `/files/ks/documents/${documentId}/ingest`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data'
          },
          timeout: 300000 // 5分钟超时
        }
      );

      console.log(`  Reupload response:`, response.data);

      // 后端返回的数据结构: { message: string, data: KS响应数据 }
      return response.data.data;
    } catch (error) {
      console.error('Error reuploading document:', error);
      throw error;
    }
  }

  /**
   * 获取培训课程文件夹的 path_part_id
   * @returns 培训课程文件夹的 path_part_id
   */
  getTrainingCoursePathPartId(): string {
    return TRAINING_COURSE_PATH_PART_ID;
  }
}

export const knowledgeStackService = new KnowledgeStackService();
