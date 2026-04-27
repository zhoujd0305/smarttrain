# AI考情分析报告功能开发文档

## 目录
1. [功能概述](#功能概述)
2. [系统架构](#系统架构)
3. [后端开发](#后端开发)
4. [前端开发](#前端开发)
5. [数据库设计](#数据库设计)
6. [核心代码详解](#核心代码详解)
7. [依赖安装](#依赖安装)
8. [开发步骤](#开发步骤)
9. [开发经验总结](#开发经验总结)

---

## 功能概述

AI考情分析报告功能是一个基于大语言模型的智能数据分析系统，能够自动分析考试数据并生成专业的考情分析报告。支持两种分析模式：

- **单门考试纵向分析**：深入分析单门考试的学员表现、错题分布、薄弱知识点等
- **多门考试横向对比**：对比分析多门考试的数据，识别优秀/薄弱学员、部门对比等

### 核心特性

1. **AI智能生成**：调用阿里云通义千问大模型自动生成专业报告
2. **实时状态追踪**：异步生成报告，支持实时状态查询和轮询
3. **多种下载格式**：支持 Markdown 和 PDF 两种格式下载
4. **中文PDF支持**：使用 SIMHEI 字体实现中文PDF完美渲染
5. **表格渲染优化**：自定义HTML到PDF的表格转换逻辑

---

## 系统架构

```
┌─────────────────────────────────────────────────────────────┐
│                        前端层 (React)                        │
│  ┌─────────────────┐  ┌─────────────────┐  ┌──────────────┐ │
│  │ ExamAnalysis    │  │ ExamAnalysis    │  │ Download     │ │
│  │ Reports Page    │  │ ReportModal     │  │ Button       │ │
│  └─────────────────┘  └─────────────────┘  └──────────────┘ │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      API 服务层 (Node.js)                    │
│  ┌─────────────────────────────────────────────────────────┐│
│  │              ExamAnalysisReportController               ││
│  │  - createReport()    - getReports()    - downloadReport ││
│  │  - getReportById()   - deleteReport()  - downloadPdf    ││
│  └─────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────┐│
│  │              ExamAnalysisReportService                  ││
│  │  - 数据准备与统计    - AI Prompt构建    - 重试机制      ││
│  └─────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────┐│
│  │                   PdfService                            ││
│  │  - Markdown转HTML    - HTML转PDF     - 表格渲染        ││
│  └─────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      数据层 (PostgreSQL)                     │
│  ┌─────────────────────────┐  ┌─────────────────────────┐   │
│  │ exam_analysis_reports   │  │ exam_analysis_report_   │   │
│  │ (主表)                  │  │ exams (关联表)          │   │
│  └─────────────────────────┘  └─────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    AI 服务层 (阿里云)                         │
│              通义千问大模型 API (qwen-plus)                  │
└─────────────────────────────────────────────────────────────┘
```

---

## 后端开发

### 1. 数据库模型

#### 1.1 ExamAnalysisReport 模型

**文件路径**: `backend/src/models/ExamAnalysisReport.ts`

```typescript
class ExamAnalysisReport extends Model {
  public id!: string;                    // UUID 主键
  public reportType!: 'single' | 'multiple';  // 报告类型
  public title!: string;                  // 报告标题
  public adminId!: string;                // 创建者ID
  public reportContent!: string;          // AI生成的报告内容(Markdown)
  public analysisData!: any;              // 结构化分析数据(JSONB)
  public aiModel!: string;                // AI模型名称
  public aiResponseTime!: number;         // AI响应时间(ms)
  public status!: 'generating' | 'completed' | 'failed';  // 状态
  public errorMessage!: string | null;    // 错误信息
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
  public generatedAt!: Date | null;       // 生成完成时间
}
```

**数据库索引设计**:
```sql
-- 管理员查询索引
CREATE INDEX idx_exam_analysis_reports_admin_id ON exam_analysis_reports(admin_id);

-- 状态筛选索引
CREATE INDEX idx_exam_analysis_reports_status ON exam_analysis_reports(status);

-- 类型筛选索引
CREATE INDEX idx_exam_analysis_reports_report_type ON exam_analysis_reports(report_type);

-- 时间排序索引
CREATE INDEX idx_exam_analysis_reports_created_at ON exam_analysis_reports(created_at DESC);

-- 复合索引：管理员+时间（最常用的查询场景）
CREATE INDEX idx_exam_analysis_reports_admin_created ON exam_analysis_reports(admin_id, created_at DESC);
```

#### 1.2 ExamAnalysisReportExam 关联模型

**文件路径**: `backend/src/models/ExamAnalysisReportExam.ts`

```typescript
class ExamAnalysisReportExam extends Model {
  public id!: string;
  public reportId!: string;    // 报告ID
  public examId!: string;      // 考试ID
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}
```

**关联关系**:
- 报告与考试是多对多关系
- 通过中间表实现关联

### 2. Service 层实现

#### 2.1 ExamAnalysisReportService

**文件路径**: `backend/src/services/ExamAnalysisReportService.ts`

**核心方法**:

```typescript
class ExamAnalysisReportService {
  // 创建报告（异步）
  async createReport(adminId, examIds, reportType, adminInfo)
  
  // 异步生成报告
  private async generateReportAsync(reportId, examIds, reportType, adminId, adminInfo)
  
  // 准备单门考试分析数据
  private async prepareSingleExamAnalysis(examId): Promise<SingleExamAnalysisInput>
  
  // 准备多门考试分析数据
  private async prepareMultipleExamAnalysis(examIds): Promise<MultipleExamAnalysisInput>
  
  // 构建AI提示词
  private buildSingleExamPrompt(input: SingleExamAnalysisInput): string
  private buildMultipleExamPrompt(input: MultipleExamAnalysisInput): string
  
  // 带重试机制的AI调用
  private async callAIWithRetry(prompt: string, startTime: number): Promise<any>
  
  // 解析AI响应
  private parseAIResponse(content: string): { reportContent: string; analysisData: any }
}
```

**AI Prompt 设计要点**:

1. **结构化数据输入**: 将考试数据、学员成绩、错题统计等整理成清晰的格式
2. **明确的输出要求**: 指定JSON输出格式，包含 reportContent 和 analysisData
3. **角色设定**: 设定AI为"资深教育数据分析师和培训专家"
4. **内容要求**: 包含通过率分析、部门对比、错题分析、薄弱知识点、培训建议等

**重试机制配置**:
```typescript
private retryConfig: RetryConfig = {
  maxRetries: 3,           // 最大重试次数
  initialDelay: 2000,      // 初始延迟(ms)
  maxDelay: 30000,         // 最大延迟(ms)
  backoffMultiplier: 2,    // 退避倍数
};
```

#### 2.2 PdfService

**文件路径**: `backend/src/services/PdfService.ts`

**核心功能**:

```typescript
// Markdown 转 PDF
export async function generatePdfFromMarkdown(
  markdown: string,
  title: string = '考情分析报告'
): Promise<Buffer>

// HTML 转 pdfmake 内容
function htmlToPdfContent(html: string): any[]

// 表格解析
function parseTable(tableElement: Element): any
```

**字体配置**:
```typescript
const projectRoot = path.resolve(__dirname, '../..');
const simheiFontPath = path.join(projectRoot, 'assets/fonts/SIMHEI.TTF');

const fonts: any = {
  Roboto: {
    normal: simheiFontPath,
    bold: simheiFontPath,
    italics: simheiFontPath,
    bolditalics: simheiFontPath,
  }
};
```

**表格渲染配置**:
```typescript
{
  table: {
    headerRows: 1,
    widths: Array(columns).fill('*'),  // 自动列宽
    body: tableBody,
  },
  layout: {
    hLineWidth: (i) => 0.5,      // 水平线宽度
    vLineWidth: (i) => 0.5,      // 垂直线宽度
    hLineColor: (i) => '#cccccc', // 水平线颜色
    vLineColor: (i) => '#cccccc', // 垂直线颜色
    paddingLeft: (i) => 4,
    paddingRight: (i) => 4,
    paddingTop: (i) => 4,
    paddingBottom: (i) => 4,
  },
  margin: [0, 5, 0, 15],
}
```

### 3. Controller 层实现

**文件路径**: `backend/src/controllers/ExamAnalysisReportController.ts`

**API 端点**:

| 方法 | 路径 | 功能 |
|------|------|------|
| POST | /exam-analysis-reports | 创建报告 |
| GET | /exam-analysis-reports | 获取报告列表 |
| GET | /exam-analysis-reports/:id | 获取报告详情 |
| GET | /exam-analysis-reports/:id/status | 检查报告状态 |
| GET | /exam-analysis-reports/:id/download | 下载Markdown |
| GET | /exam-analysis-reports/:id/download-pdf | 下载PDF |
| DELETE | /exam-analysis-reports/:id | 删除报告 |
| GET | /exam-analysis-reports/available-exams | 获取可用考试列表 |

### 4. 路由配置

**文件路径**: `backend/src/routes/examAnalysisReportRoutes.ts`

```typescript
const router = express.Router();

// 所有路由都需要管理员权限
router.use(authenticateJWT, authorizeRole(['ADMIN', 'ENTERPRISE_ADMIN']));

router.get('/available-exams', examAnalysisReportController.getAvailableExams);
router.post('/', examAnalysisReportController.createReport);
router.get('/', examAnalysisReportController.getReports);
router.get('/:id', examAnalysisReportController.getReportById);
router.get('/:id/status', examAnalysisReportController.checkReportStatus);
router.get('/:id/download', examAnalysisReportController.downloadReport);
router.get('/:id/download-pdf', examAnalysisReportController.downloadReportPdf);
router.delete('/:id', examAnalysisReportController.deleteReport);
```

---

## 前端开发

### 1. 页面组件

#### 1.1 ExamAnalysisReports 页面

**文件路径**: `pages/ExamAnalysisReports.tsx`

**功能**:
- 报告列表展示（分页、状态显示）
- 创建新报告入口
- 报告详情查看
- 下载和删除操作

**状态管理**:
```typescript
const [reports, setReports] = useState<Report[]>([]);
const [loading, setLoading] = useState(false);
const [page, setPage] = useState(1);
const [totalPages, setTotalPages] = useState(1);
const [pollingIds, setPollingIds] = useState<Set<string>>(new Set());
```

**轮询机制**:
```typescript
useEffect(() => {
  const interval = setInterval(async () => {
    // 检查生成中的报告状态
    for (const reportId of generatingReportIds) {
      const status = await examAnalysisReportApi.checkReportStatus(reportId);
      if (status.isCompleted || status.isFailed) {
        fetchReports(); // 刷新列表
      }
    }
  }, 3000); // 每3秒轮询一次

  return () => clearInterval(interval);
}, [reports]);
```

#### 1.2 ExamAnalysisReportModal 组件

**文件路径**: `src/components/ExamAnalysisReportModal.tsx`

**功能**:
- 报告类型选择（单门/多门）
- 考试列表选择
- 生成报告提交

**UI 设计**:
```typescript
// 报告类型选择卡片
<div className="flex gap-4">
  <button className={`flex-1 p-4 rounded-lg border-2 ${
    reportType === 'single' 
      ? 'border-blue-500 bg-blue-50' 
      : 'border-gray-200'
  }`}>
    <div className="flex items-center gap-3">
      <div className="w-5 h-5 rounded-full border-2">
        {reportType === 'single' && <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />}
      </div>
      <div>
        <div className="font-medium">单门考试纵向分析</div>
        <div className="text-xs text-gray-500">针对一门考试的深度分析</div>
      </div>
    </div>
  </button>
  
  {/* 多门考试选项类似 */}
</div>
```

#### 1.3 ExamAnalysisReportManager 组件

**文件路径**: `src/components/ExamAnalysisReportManager.tsx`

**功能**:
- 集成列表视图和创建视图
- Tab 切换导航
- 更丰富的管理功能

### 2. API 服务层

**文件路径**: `services/apiService.ts`

```typescript
export const examAnalysisReportApi = {
  // 获取可用于分析的考试列表
  getAvailableExams: () => request('/exam-analysis-reports/available-exams'),
  
  // 创建考情分析报告
  createReport: (data: { examIds: string[]; reportType: 'single' | 'multiple' }) => 
    request('/exam-analysis-reports', { method: 'POST', body: JSON.stringify(data) }),
  
  // 获取考情分析报告列表
  getReports: (page = 1, limit = 10, status?: string) => {
    const query = new URLSearchParams();
    query.append('page', page.toString());
    query.append('limit', limit.toString());
    if (status) query.append('status', status);
    return request(`/exam-analysis-reports?${query.toString()}`);
  },
  
  // 获取单个考情分析报告详情
  getReportById: (id: string) => request(`/exam-analysis-reports/${id}`),
  
  // 检查报告生成状态
  checkReportStatus: (id: string) => request(`/exam-analysis-reports/${id}/status`),
  
  // 删除考情分析报告
  deleteReport: (id: string) => request(`/exam-analysis-reports/${id}`, { method: 'DELETE' })
};
```

### 3. 下载工具

**文件路径**: `src/utils/reportDownload.ts`

**功能**:
- Markdown 格式下载
- PDF 格式下载（流式下载）
- 下载进度追踪
- 文件名生成

```typescript
export async function downloadReport(options: DownloadOptions): Promise<DownloadResult> {
  const { reportId, reportTitle, format, onProgress, onStatusChange } = options;
  
  onStatusChange?.('loading');
  
  try {
    let result: DownloadResult;
    
    if (format === 'md') {
      result = await downloadMarkdown(reportId, reportTitle, onProgress);
    } else {
      result = await downloadPDFFromServer(reportId, reportTitle, onProgress);
    }
    
    if (result.success) {
      onStatusChange?.('success', `下载成功: ${result.filename}`);
    } else {
      onStatusChange?.('error', result.error);
    }
    
    return result;
  } catch (error) {
    onStatusChange?.('error', errorMessage);
    return { success: false, error: errorMessage };
  }
}
```

### 4. UI/UX 设计规范

#### 4.1 状态标签样式

```typescript
const getStatusStyle = (status: string) => {
  switch (status) {
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200';
    case 'generating':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    case 'failed':
      return 'bg-red-100 text-red-700 border-red-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
};
```

#### 4.2 报告类型标签

```typescript
<span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
  report.reportType === 'single'
    ? 'bg-blue-100 text-blue-700'
    : 'bg-purple-100 text-purple-700'
}`}>
  {report.reportType === 'single' ? '纵向分析' : '横向对比'}
</span>
```

---

## 数据库设计

### SQL 建表脚本

**文件路径**: `backend/sql/create_exam_analysis_reports.sql`

```sql
-- 创建考情分析报告主表
CREATE TABLE IF NOT EXISTS exam_analysis_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_type VARCHAR(20) NOT NULL, -- 'single' 单门考试纵向分析, 'multiple' 多门考试横向分析
    title VARCHAR(255) NOT NULL,
    admin_id UUID NOT NULL,
    report_content TEXT NOT NULL, -- AI生成的完整报告内容（Markdown格式）
    analysis_data JSONB, -- 结构化分析数据
    ai_model VARCHAR(50) DEFAULT 'qwen3.5-plus',
    ai_response_time INTEGER, -- AI响应时间（毫秒）
    status VARCHAR(20) NOT NULL DEFAULT 'generating', -- 'generating', 'completed', 'failed'
    error_message TEXT, -- 错误信息（如果生成失败）
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    generated_at TIMESTAMP WITH TIME ZONE, -- 报告生成完成时间
    
    -- 外键约束
    CONSTRAINT fk_admin 
        FOREIGN KEY (admin_id) 
        REFERENCES users(id) 
        ON DELETE CASCADE,
    
    -- 检查约束
    CONSTRAINT chk_report_type CHECK (report_type IN ('single', 'multiple')),
    CONSTRAINT chk_status CHECK (status IN ('generating', 'completed', 'failed'))
);

-- 创建报告与考试关联表（多对多关系）
CREATE TABLE IF NOT EXISTS exam_analysis_report_exams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL,
    exam_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- 外键约束
    CONSTRAINT fk_report 
        FOREIGN KEY (report_id) 
        REFERENCES exam_analysis_reports(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_exam 
        FOREIGN KEY (exam_id) 
        REFERENCES exams(id) 
        ON DELETE CASCADE,
    
    -- 唯一约束：每个报告中同一考试只能出现一次
    CONSTRAINT uk_report_exam UNIQUE (report_id, exam_id)
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_admin_id 
    ON exam_analysis_reports(admin_id);
CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_status 
    ON exam_analysis_reports(status);
CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_report_type 
    ON exam_analysis_reports(report_type);
CREATE INDEX IF NOT EXISTS idx_exam_analysis_reports_created_at 
    ON exam_analysis_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exam_analysis_report_exams_report_id 
    ON exam_analysis_report_exams(report_id);
CREATE INDEX IF NOT EXISTS idx_exam_analysis_report_exams_exam_id 
    ON exam_analysis_report_exams(exam_id);

-- 创建触发器自动更新 updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_exam_analysis_reports_updated_at
    BEFORE UPDATE ON exam_analysis_reports
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

---

## 核心代码详解

### 1. AI Prompt 构建

**单门考试分析 Prompt 结构**:

```typescript
return `# 考情分析报告生成任务 - 单门考试纵向分析

## 考试基本信息
- 考试名称: ${exam.title}
- 题目总数: ${exam.totalQuestions}题
- 及格分数线: ${exam.passingScore}分
- 考试时长: ${exam.durationMinutes}分钟

## 整体考试数据
- 参与人数: ${overallStats.totalParticipants}人
- 通过人数: ${overallStats.passedCount}人
- 未通过人数: ${overallStats.failedCount}人
- 平均分: ${overallStats.avgScore}分
- 通过率: ${overallStats.passRate}%

## 学员考试情况明细
${participantsList}

## 分部门考试情况
${departmentList}

## 错题分布分析
${wrongQuestionsList}

## 任务要求
请基于以上考试数据，生成一份专业的考情分析报告...

## 输出格式要求
必须严格按照以下JSON格式输出：
\`\`\`json
{
  "reportContent": "完整的Markdown格式报告内容...",
  "analysisData": {
    "overallStats": { ... },
    "departmentStats": { ... },
    "topWrongQuestions": [ ... ],
    "weakKnowledgePoints": [ ... ],
    "needAttentionStudents": [ ... ],
    "excellentStudents": [ ... ],
    "trainingSuggestions": [ ... ]
  }
}
\`\`\`
`;
```

### 2. 表格渲染实现

**HTML Table 转 pdfmake**:

```typescript
function parseTable(tableElement: Element): any {
  const headers: any[] = [];
  const body: any[][] = [];

  // 解析表头
  const thead = tableElement.querySelector('thead');
  if (thead) {
    const headerRow = thead.querySelector('tr');
    if (headerRow) {
      Array.from(headerRow.children).forEach(th => {
        headers.push({
          text: th.textContent || '',
          bold: true,
          fillColor: '#f5f5f5',  // 表头背景色
          fontSize: 9,
          alignment: 'center',
        });
      });
    }
  }

  // 解析表格内容
  const tbody = tableElement.querySelector('tbody');
  const rows = tbody ? Array.from(tbody.children) : 
    Array.from(tableElement.children).filter(child => child.tagName.toLowerCase() === 'tr');

  rows.forEach(row => {
    const rowData: any[] = [];
    Array.from(row.children).forEach(cell => {
      rowData.push({
        text: cell.textContent || '',
        fontSize: 9,
        margin: [2, 2, 2, 2],
      });
    });
    if (rowData.length > 0) {
      body.push(rowData);
    }
  });

  // 构建 pdfmake 表格定义
  const tableBody = headers.length > 0 ? [headers, ...body] : body;

  return {
    table: {
      headerRows: headers.length > 0 ? 1 : 0,
      widths: headers.length > 0 ? 
        Array(headers.length).fill('*') : 
        (body[0] ? Array(body[0].length).fill('*') : ['*']),
      body: tableBody,
    },
    layout: {
      hLineWidth: (i: number, node: any) => 0.5,
      vLineWidth: (i: number, node: any) => 0.5,
      hLineColor: (i: number, node: any) => '#cccccc',
      vLineColor: (i: number, node: any) => '#cccccc',
      paddingLeft: (i: number, node: any) => 4,
      paddingRight: (i: number, node: any) => 4,
      paddingTop: (i: number, node: any) => 4,
      paddingBottom: (i: number, node: any) => 4,
    },
    margin: [0, 5, 0, 15],
  };
}
```

### 3. 流式下载实现

**PDF 流式下载**:

```typescript
async function downloadPDFFromServer(
  reportId: string,
  reportTitle: string,
  onProgress?: (progress: number) => void
): Promise<DownloadResult> {
  const filename = generateFilename(reportTitle, 'pdf');
  const apiUrl = `/api/exam-analysis-reports/${reportId}/download-pdf`;

  try {
    const token = localStorage.getItem('token');
    
    // 发起请求
    const response = await fetch(apiUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`下载失败: HTTP ${response.status}`);
    }

    // 获取 Content-Length 用于进度计算
    const contentLength = response.headers.get('content-length');
    const total = contentLength ? parseInt(contentLength, 10) : 0;

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('无法读取响应内容');
    }

    const chunks: Uint8Array[] = [];
    let received = 0;

    // 读取数据流并报告进度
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

    // 创建 Blob 并触发下载
    const blob = new Blob([allChunks], { type: 'application/pdf' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();

    // 清理内存
    link.remove();
    window.URL.revokeObjectURL(url);

    return { success: true, filename };
  } catch (error) {
    return { success: false, error: errorMessage };
  }
}
```

---

## 依赖安装

### 后端依赖

```bash
cd backend

# 核心依赖
npm install pdfmake jsdom marked axios

# 类型定义
npm install --save-dev @types/pdfmake @types/jsdom @types/marked
```

**package.json 依赖项**:
```json
{
  "dependencies": {
    "pdfmake": "^0.3.6",
    "jsdom": "^28.1.0",
    "marked": "^17.0.4",
    "axios": "^1.13.2"
  },
  "devDependencies": {
    "@types/pdfmake": "^0.3.2",
    "@types/jsdom": "^28.0.0",
    "@types/marked": "^5.0.2"
  }
}
```

### 字体文件

将 SIMHEI.TTF 字体文件放置在 `backend/assets/fonts/` 目录下：

```
backend/
  assets/
    fonts/
      SIMHEI.TTF    # 黑体字体文件
```

### 前端依赖

前端主要使用项目已有的依赖，无需额外安装。

---

## 开发步骤

### 步骤 1: 数据库初始化

```bash
# 执行 SQL 脚本
psql -U your_username -d your_database -f backend/sql/create_exam_analysis_reports.sql
```

### 步骤 2: 后端模型创建

1. 创建 `backend/src/models/ExamAnalysisReport.ts`
2. 创建 `backend/src/models/ExamAnalysisReportExam.ts`
3. 在 `backend/src/models/index.ts` 中注册模型

### 步骤 3: 后端服务实现

1. 创建 `backend/src/services/ExamAnalysisReportService.ts`
2. 实现数据准备、AI调用、报告生成逻辑
3. 创建 `backend/src/services/PdfService.ts`
4. 实现 Markdown 转 PDF 功能

### 步骤 4: 后端控制器和路由

1. 创建 `backend/src/controllers/ExamAnalysisReportController.ts`
2. 创建 `backend/src/routes/examAnalysisReportRoutes.ts`
3. 在 `backend/src/app.ts` 中注册路由

### 步骤 5: 前端组件开发

1. 创建 `src/components/ExamAnalysisReportModal.tsx`
2. 创建 `src/components/ExamAnalysisReportManager.tsx`
3. 创建 `pages/ExamAnalysisReports.tsx`
4. 在 `services/apiService.ts` 中添加 API 调用

### 步骤 6: 下载功能实现

1. 创建 `src/utils/reportDownload.ts`
2. 实现 Markdown 和 PDF 下载功能

### 步骤 7: 集成测试

```bash
# 编译后端
cd backend && npm run build

# 重启服务
pm2 restart smarttrain-backend

# 测试功能
# 1. 创建报告
# 2. 查看报告列表
# 3. 下载 Markdown
# 4. 下载 PDF
```

---

## 开发经验总结

### 1. AI 集成经验

**Prompt 工程要点**:
- 使用结构化数据输入，避免让 AI 自己计算统计值
- 明确指定输出格式（JSON），便于后续解析
- 设定明确的角色（教育数据分析师），提高输出质量
- 使用 `response_format: { type: 'json_object' }` 强制 JSON 输出

**重试机制设计**:
- 指数退避策略：2s -> 4s -> 8s
- 区分可重试错误（网络、429）和不可重试错误（401、403）
- 最大重试3次，避免无限重试

### 2. PDF 生成经验

**字体问题解决**:
- pdfmake 默认不支持中文，需要配置中文字体
- 使用 SIMHEI.TTF 黑体字体，支持简体中文
- 字体路径使用绝对路径，避免相对路径问题

**表格渲染优化**:
- pdfmake 不支持直接渲染 HTML 表格
- 需要手动解析 HTML table 标签，转换为 pdfmake 的 table 定义
- 表头添加背景色和加粗，提高可读性
- 设置合理的列宽（`*` 表示自动分配）

**异步处理**:
- `createPdfKitDocument` 是 async 函数，必须使用 await
- 需要传入 `urlResolver` 避免 `resolveUrls` 报错
- PDF 生成是流式过程，需要监听 `data` 和 `end` 事件

### 3. 前端开发经验

**状态轮询优化**:
- 使用 Set 存储正在生成的报告 ID
- 3秒轮询间隔，避免过于频繁
- 报告生成完成后立即停止轮询

**下载体验优化**:
- 使用流式下载，支持进度显示
- 文件名规范化，避免非法字符
- 支持中文文件名编码（encodeURIComponent）

**UI 设计要点**:
- 状态标签使用不同颜色区分（绿色-完成、黄色-生成中、红色-失败）
- 报告类型使用标签区分（蓝色-纵向、紫色-横向）
- 添加加载动画，提升用户体验

### 4. 性能优化经验

**数据库优化**:
- 为常用查询字段添加索引（admin_id、status、created_at）
- 使用复合索引优化管理员报告列表查询
- JSONB 类型存储结构化数据，支持灵活查询

**API 优化**:
- 报告生成异步处理，立即返回报告 ID
- 分页加载报告列表，避免大数据量
- 缓存可用考试列表，减少数据库查询

### 5. 常见问题及解决方案

**问题 1: AI 返回格式不正确**
- 解决：使用 `response_format: { type: 'json_object' }` 强制 JSON 输出
- 添加错误处理，解析失败时返回原始内容

**问题 2: PDF 中文显示乱码**
- 解决：配置中文字体（SIMHEI.TTF）
- 确保字体文件路径正确

**问题 3: 表格渲染失败**
- 解决：自定义 `parseTable` 函数，手动转换 HTML table
- 设置表格布局参数（边框、内边距、列宽）

**问题 4: 大报告下载超时**
- 解决：使用流式下载，分块读取响应
- 增加超时时间配置

### 6. 安全注意事项

1. **权限控制**: 所有报告相关 API 需要管理员权限
2. **数据隔离**: 用户只能查看自己创建的报告
3. **输入验证**: 验证报告类型和考试ID的合法性
4. **SQL 注入防护**: 使用 Sequelize ORM，避免原始 SQL

---

## 附录

### 文件清单

**后端文件**:
- `backend/src/models/ExamAnalysisReport.ts`
- `backend/src/models/ExamAnalysisReportExam.ts`
- `backend/src/services/ExamAnalysisReportService.ts`
- `backend/src/services/PdfService.ts`
- `backend/src/controllers/ExamAnalysisReportController.ts`
- `backend/src/routes/examAnalysisReportRoutes.ts`
- `backend/sql/create_exam_analysis_reports.sql`

**前端文件**:
- `pages/ExamAnalysisReports.tsx`
- `src/components/ExamAnalysisReportModal.tsx`
- `src/components/ExamAnalysisReportManager.tsx`
- `src/components/DownloadButton.tsx`
- `src/utils/reportDownload.ts`
- `services/apiService.ts`

**资源文件**:
- `backend/assets/fonts/SIMHEI.TTF`

### API 文档

详见代码注释和接口定义。

### 更新日志

- 2026-03-11: 初始版本，完成基础功能开发
- 2026-03-11: 修复 PDF 中文显示问题
- 2026-03-11: 优化表格渲染效果

---

**文档结束**
