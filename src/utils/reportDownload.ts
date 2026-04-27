export type DownloadFormat = 'md' | 'pdf';
export type DownloadStatus = 'idle' | 'loading' | 'success' | 'error';

export interface DownloadOptions {
  reportId: string;
  reportTitle: string;
  format: DownloadFormat;
  reportContent?: string;
  onProgress?: (progress: number) => void;
  onStatusChange?: (status: DownloadStatus, message?: string) => void;
}

export interface DownloadResult {
  success: boolean;
  error?: string;
  filename?: string;
}

/**
 * 生成规范的文件名
 * 格式: AI考情分析报告_${报告名称}_${日期}.${扩展名}
 */
export function generateFilename(title: string, format: DownloadFormat): string {
  const now = new Date();
  const dateStr = now.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).replace(/\//g, '-');
  
  // 清理标题中的非法字符
  const cleanTitle = title.replace(/[^a-zA-Z0-9\u4e00-\u9fa5\-_\s]/g, '_').trim();
  const truncatedTitle = cleanTitle.length > 50 ? cleanTitle.substring(0, 50) + '...' : cleanTitle;
  
  const extension = format === 'md' ? 'md' : 'pdf';
  return `AI考情分析报告_${truncatedTitle}_${dateStr}.${extension}`;
}

/**
 * 使用流式下载处理大文件
 * 避免一次性加载整个文件到内存
 */
async function downloadWithStream(
  url: string,
  filename: string,
  onProgress?: (progress: number) => void
): Promise<void> {
  const token = localStorage.getItem('token');
  
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const errorData = await response.json();
      throw new Error(errorData.message || '下载失败');
    }
    throw new Error(`下载失败: HTTP ${response.status}`);
  }

  const contentLength = response.headers.get('content-length');
  const total = contentLength ? parseInt(contentLength, 10) : 0;
  
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('无法读取响应内容');
  }

  const chunks: Uint8Array[] = [];
  let received = 0;

  // 读取数据流
  while (true) {
    const { done, value } = await reader.read();
    
    if (done) break;
    
    chunks.push(value);
    received += value.length;
    
    // 报告进度
    if (total > 0 && onProgress) {
      const progress = Math.round((received / total) * 100);
      onProgress(progress);
    }
  }

  // 合并所有 chunks
  const allChunks = new Uint8Array(received);
  let position = 0;
  for (const chunk of chunks) {
    allChunks.set(chunk, position);
    position += chunk.length;
  }

  // 创建 Blob 并下载
  const blob = new Blob([allChunks]);
  const downloadUrl = window.URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  
  // 清理
  window.URL.revokeObjectURL(downloadUrl);
  document.body.removeChild(a);
}

/**
 * 下载 Markdown 格式报告
 */
async function downloadMarkdown(
  reportId: string,
  reportTitle: string,
  onProgress?: (progress: number) => void
): Promise<DownloadResult> {
  const filename = generateFilename(reportTitle, 'md');
  const apiUrl = `/api/exam-analysis-reports/${reportId}/download`;
  
  try {
    await downloadWithStream(apiUrl, filename, onProgress);
    return { success: true, filename };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : '下载失败';
    return { success: false, error: errorMessage };
  }
}

/**
 * 从服务器下载 PDF 格式报告
 */
async function downloadPDFFromServer(
  reportId: string,
  reportTitle: string,
  onProgress?: (progress: number) => void
): Promise<DownloadResult> {
  const filename = generateFilename(reportTitle, 'pdf');
  const apiUrl = `/api/exam-analysis-reports/${reportId}/download-pdf`;

  try {
    const token = localStorage.getItem('token');

    // 1. 发起请求，必须指定 responseType 为 'blob'
    const response = await fetch(apiUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const errorData = await response.json();
        throw new Error(errorData.message || '下载失败');
      }
      throw new Error(`下载失败: HTTP ${response.status}`);
    }

    // 2. 获取 Content-Length 用于进度计算
    const contentLength = response.headers.get('content-length');
    const total = contentLength ? parseInt(contentLength, 10) : 0;

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('无法读取响应内容');
    }

    const chunks: Uint8Array[] = [];
    let received = 0;

    // 3. 读取数据流并报告进度
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      chunks.push(value);
      received += value.length;

      // 报告进度
      if (total > 0 && onProgress) {
        const progress = Math.round((received / total) * 100);
        onProgress(progress);
      }
    }

    // 4. 合并所有 chunks
    const allChunks = new Uint8Array(received);
    let position = 0;
    for (const chunk of chunks) {
      allChunks.set(chunk, position);
      position += chunk.length;
    }

    // 5. 创建 Blob 并触发下载
    const blob = new Blob([allChunks], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();

    // 6. 清理内存
    link.remove();
    window.URL.revokeObjectURL(url);

    return { success: true, filename };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'PDF下载失败';
    return { success: false, error: errorMessage };
  }
}

/**
 * 主下载函数
 */
export async function downloadReport(options: DownloadOptions): Promise<DownloadResult> {
  const { reportId, reportTitle, format, reportContent, onProgress, onStatusChange } = options;
  
  onStatusChange?.('loading');
  
  try {
    let result: DownloadResult;
    
    if (format === 'md') {
      result = await downloadMarkdown(reportId, reportTitle, onProgress);
    } else {
      // PDF 下载改为从后端获取
      result = await downloadPDFFromServer(reportId, reportTitle, onProgress);
    }
    
    if (result.success) {
      onStatusChange?.('success', `下载成功: ${result.filename}`);
    } else {
      onStatusChange?.('error', result.error);
    }
    
    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : '下载失败';
    onStatusChange?.('error', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * 获取报告内容（用于PDF生成）
 */
export async function fetchReportContent(reportId: string): Promise<string> {
  const apiUrl = `/api/exam-analysis-reports/${reportId}`;
  const token = localStorage.getItem('token');
  
  const response = await fetch(apiUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  
  if (!response.ok) {
    throw new Error('获取报告内容失败');
  }
  
  const data = await response.json();
  return data.report?.reportContent || '';
}

export default {
  downloadReport,
  fetchReportContent,
  generateFilename,
};
