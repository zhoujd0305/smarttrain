# 考试管理模块设计文档

## 1. 数据库设计

### 1.1 现有表结构分析

**exam_results表**
| 字段名 | 类型 | 描述 |
|--------|------|------|
| id | UUID | 主键 |
| examId | UUID | 考试ID（外键） |
| userId | UUID | 用户ID（外键） |
| score | FLOAT | 分数 |
| status | ENUM | 状态（pending, completed, failed） |
| attemptsUsed | INTEGER | 已用次数 |
| dateCompleted | DATE | 完成日期 |
| createdAt | DATE | 创建时间 |
| updatedAt | DATE | 更新时间 |

**exams表**
| 字段名 | 类型 | 描述 |
|--------|------|------|
| id | UUID | 主键 |
| title | STRING | 考试标题 |
| courseId | UUID | 课程ID（外键） |
| userId | UUID | 用户ID（外键） |
| score | NUMBER | 分数 |
| totalQuestions | INTEGER | 总题数 |
| status | ENUM | 状态（pending, completed, draft, failed） |
| dateCompleted | DATE | 完成日期 |
| durationMinutes | INTEGER | 考试时长（分钟） |
| allowedAttempts | INTEGER | 允许尝试次数 |
| attemptsUsed | INTEGER | 已用次数 |
| deadline | DATE | 截止日期 |
| passingScore | FLOAT | 及格分数 |
| createdAt | DATE | 创建时间 |
| updatedAt | DATE | 更新时间 |

### 1.2 表结构修改

**1.2.1 修改exams表，添加软删除字段**
```sql
ALTER TABLE exams ADD COLUMN is_deleted BOOLEAN DEFAULT false;
ALTER TABLE exams ADD COLUMN deleted_at TIMESTAMP NULL;
```

**1.2.2 修改exam_results表，添加answers字段**
```sql
ALTER TABLE exam_results ADD COLUMN answers JSON NULL;
```

## 2. API 接口设计

### 2.1 查看考试答案

**GET /api/exams/:id/answers**
- 权限：管理员（ADMIN, ENTERPRISE_ADMIN）
- 请求参数：
  - id: 考试ID
  - userId: 可选，学员ID，用于查看特定学员的答案
- 返回结构：
  ```json
  {
    "success": true,
    "data": {
      "exam": {
        "id": "uuid",
        "title": "考试标题"
      },
      "participantAnswers": [
        {
          "userId": "uuid",
          "userName": "学员姓名",
          "department": "部门",
          "answers": [
            {
              "questionId": "uuid",
              "questionText": "问题文本",
              "userAnswer": "学员答案",
              "correctAnswer": "标准答案",
              "isCorrect": true
            }
          ]
        }
      ]
    }
  }
  ```

### 2.2 重置考试次数

**POST /api/exams/:examId/reset/:userId**
- 权限：管理员（ADMIN, ENTERPRISE_ADMIN）
- 请求参数：
  - examId: 考试ID
  - userId: 学员ID
  - body: {
      "resetType": "full" or "add",
      "addCount": 可选，当resetType为add时，增加的次数
    }
- 返回结构：
  ```json
  {
    "success": true,
    "message": "考试次数重置成功",
    "data": {
      "examId": "uuid",
      "userId": "uuid",
      "newAttemptsUsed": 0,
      "remainingAttempts": 3
    }
  }
  ```

### 2.3 删除考试（软删除）

**DELETE /api/exams/:id**
- 权限：管理员（ADMIN, ENTERPRISE_ADMIN）
- 请求参数：
  - id: 考试ID
- 返回结构：
  ```json
  {
    "success": true,
    "message": "考试删除成功",
    "data": {
      "examId": "uuid",
      "isDeleted": true
    }
  }
  ```

### 2.4 统计与数据筛选

**GET /api/exams/:id/statistics**
- 权限：管理员（ADMIN, ENTERPRISE_ADMIN）
- 请求参数：
  - id: 考试ID
  - department: 可选，部门筛选
  - withinDeadline: 可选，是否只统计截止日期前的结果
- 返回结构：
  ```json
  {
    "success": true,
    "data": {
      "totalParticipants": 100,
      "averageScore": 75.5,
      "passRate": 85.0,
      "departmentStats": [
        {
          "department": "技术部",
          "participants": 50,
          "averageScore": 80.0,
          "passRate": 90.0
        },
        {
          "department": "市场部",
          "participants": 50,
          "averageScore": 71.0,
          "passRate": 80.0
        }
      ]
    }
  }
  ```

### 2.5 学员列表与成绩

**GET /api/exams/:id/participants**
- 权限：管理员（ADMIN, ENTERPRISE_ADMIN）
- 请求参数：
  - id: 考试ID
  - department: 可选，部门筛选
  - page: 可选，页码
  - limit: 可选，每页数量
- 返回结构：
  ```json
  {
    "success": true,
    "data": {
      "participants": [
        {
          "userId": "uuid",
          "userName": "学员姓名",
          "department": "部门",
          "status": "passed" or "failed",
          "score": 85,
          "examTime": "2023-10-01T10:00:00Z",
          "attemptsUsed": 1
        }
      ],
      "total": 100,
      "page": 1,
      "limit": 10
    }
  }
  ```

## 3. 核心业务逻辑

### 3.1 重置考试次数

```typescript
// 核心业务逻辑
async function resetExamAttempts(examId: string, userId: string, resetType: string, addCount?: number) {
  try {
    // 1. 验证考试存在且未被软删除
    const exam = await Exam.findByPk(examId, {
      where: { isDeleted: false }
    });
    
    if (!exam) {
      throw new Error('考试不存在或已被删除');
    }
    
    // 2. 查找学员的考试结果
    let examResult = await ExamResult.findOne({
      where: {
        examId,
        userId
      }
    });
    
    if (!examResult) {
      // 如果学员没有考试结果，创建一个新的
      examResult = await ExamResult.create({
        examId,
        userId,
        status: 'pending',
        attemptsUsed: 0,
        score: null,
        dateCompleted: null
      });
    }
    
    // 3. 根据重置类型更新尝试次数
    let newAttemptsUsed: number;
    
    if (resetType === 'full') {
      newAttemptsUsed = 0;
    } else if (resetType === 'add') {
      newAttemptsUsed = Math.max(0, examResult.attemptsUsed - (addCount || 1));
    } else {
      throw new Error('无效的重置类型');
    }
    
    // 4. 更新考试结果
    await examResult.update({
      attemptsUsed: newAttemptsUsed,
      status: 'pending' // 重置状态为待完成
    });
    
    // 5. 发送通知（占位函数）
    sendNotification(userId, {
      type: 'EXAM_ATTEMPT_RESET',
      title: '考试次数已重置',
      content: `您的"${exam.title}"考试次数已重置，剩余次数：${exam.allowedAttempts - newAttemptsUsed}`
    });
    
    // 6. 返回结果
    return {
      success: true,
      message: '考试次数重置成功',
      data: {
        examId,
        userId,
        newAttemptsUsed,
        remainingAttempts: exam.allowedAttempts - newAttemptsUsed
      }
    };
  } catch (error) {
    throw new Error(`重置考试次数失败：${error.message}`);
  }
}

// 通知发送占位函数
function sendNotification(userId: string, notification: any) {
  // TODO: 等待通知中心完善后集成
  console.log('发送通知：', userId, notification);
}
```

### 3.2 统计数据

```typescript
// 核心业务逻辑
async function getExamStatistics(examId: string, department?: string, withinDeadline?: boolean) {
  try {
    // 1. 验证考试存在
    const exam = await Exam.findByPk(examId, {
      where: { isDeleted: false }
    });
    
    if (!exam) {
      throw new Error('考试不存在或已被删除');
    }
    
    // 2. 构建查询条件
    const whereClause: any = {
      examId,
      status: 'completed' // 只统计已完成的考试
    };
    
    // 3. 获取所有相关的考试结果和用户信息
    const examResults = await ExamResult.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          attributes: ['name', 'department']
        }
      ]
    });
    
    // 4. 计算统计数据
    let filteredResults = examResults;
    
    // 根据部门筛选
    if (department) {
      filteredResults = filteredResults.filter(result => 
        result.user.department === department
      );
    }
    
    // 根据截止日期筛选
    if (withinDeadline) {
      const deadline = new Date(exam.deadline);
      filteredResults = filteredResults.filter(result => 
        new Date(result.dateCompleted) <= deadline
      );
    }
    
    const totalParticipants = filteredResults.length;
    const passedParticipants = filteredResults.filter(result => 
      result.score >= exam.passingScore
    ).length;
    
    const averageScore = totalParticipants > 0 
      ? filteredResults.reduce((sum, result) => sum + (result.score || 0), 0) / totalParticipants
      : 0;
    
    const passRate = totalParticipants > 0 
      ? (passedParticipants / totalParticipants) * 100
      : 0;
    
    // 5. 按部门分组统计
    const departmentStats = filteredResults.reduce((stats, result) => {
      const dept = result.user.department;
      if (!stats[dept]) {
        stats[dept] = {
          department: dept,
          participants: 0,
          totalScore: 0,
          passed: 0
        };
      }
      
      stats[dept].participants++;
      stats[dept].totalScore += result.score || 0;
      
      if (result.score >= exam.passingScore) {
        stats[dept].passed++;
      }
      
      return stats;
    }, {} as any);
    
    // 转换为数组并计算平均分和通过率
    const departmentStatsArray = Object.values(departmentStats).map(dept => ({
      ...dept,
      averageScore: dept.totalScore / dept.participants,
      passRate: (dept.passed / dept.participants) * 100
    }));
    
    // 6. 返回结果
    return {
      success: true,
      data: {
        totalParticipants,
        averageScore,
        passRate,
        departmentStats: departmentStatsArray
      }
    };
  } catch (error) {
    throw new Error(`获取考试统计数据失败：${error.message}`);
  }
}
```

## 4. 前端组件设计

### 4.1 组件结构

**考试管理页面**
- `ExamManagementPage` - 主页面容器
  - `ExamListTable` - 考试列表表格
    - `ExamDeleteButton` - 删除考试按钮（带确认弹窗）
  - `ExamDetails` - 考试详情页
    - `ExamAnswersSection` - 答案查看区域
      - `AnswerItem` - 单个答案项
    - `ExamStatistics` - 统计数据区域
      - `StatsChart` - 统计图表
      - `DepartmentFilter` - 部门筛选器
    - `ParticipantList` - 学员列表
      - `ParticipantItem` - 单个学员项
        - `ResetAttemptModal` - 重置考试次数弹窗

### 4.2 状态管理

```typescript
// 前端状态管理示例
interface ExamState {
  exams: Exam[];
  currentExam: Exam | null;
  examAnswers: AnswerData[];
  participants: Participant[];
  statistics: StatisticsData;
  filters: {
    department: string | null;
    withinDeadline: boolean;
  };
  loading: boolean;
  error: string | null;
}

// 状态操作示例
const examReducer = (state: ExamState, action: ExamAction): ExamState => {
  switch (action.type) {
    case 'FETCH_EXAMS_SUCCESS':
      return { ...state, exams: action.payload, loading: false };
    case 'FETCH_EXAM_DETAILS_SUCCESS':
      return { ...state, currentExam: action.payload, loading: false };
    case 'FETCH_EXAM_ANSWERS_SUCCESS':
      return { ...state, examAnswers: action.payload, loading: false };
    case 'FETCH_PARTICIPANTS_SUCCESS':
      return { ...state, participants: action.payload, loading: false };
    case 'FETCH_STATISTICS_SUCCESS':
      return { ...state, statistics: action.payload, loading: false };
    case 'SET_FILTERS':
      return { ...state, filters: { ...state.filters, ...action.payload } };
    case 'RESET_ATTEMPT_SUCCESS':
      // 更新参与者列表中的尝试次数
      return {
        ...state,
        participants: state.participants.map(participant => 
          participant.userId === action.payload.userId
            ? { ...participant, attemptsUsed: action.payload.newAttemptsUsed }
            : participant
        )
      };
    case 'DELETE_EXAM_SUCCESS':
      // 从列表中移除已删除的考试
      return {
        ...state,
        exams: state.exams.filter(exam => exam.id !== action.payload)
      };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false };
    default:
      return state;
  }
};
```

## 5. 前端组件实现建议

### 5.1 考试列表表格（ExamListTable）

- 使用虚拟滚动处理大量考试数据
- 支持排序和筛选
- 每行包含考试标题、课程名称、状态、截止日期、操作按钮
- 操作按钮：查看详情、编辑、删除

### 5.2 答案查看区域（ExamAnswersSection）

- 支持切换查看标准答案和学员答案
- 学员答案显示时，高亮正确/错误答案
- 支持按学员筛选答案
- 支持分页查看大量答案

### 5.3 统计数据区域（ExamStatistics）

- 使用Chart.js绘制统计图表（柱状图、饼图等）
- 显示关键指标：参与人数、平均分、通过率
- 支持按部门筛选查看不同部门的统计数据
- 支持导出统计数据为Excel

### 5.4 学员列表（ParticipantList）

- 支持按部门、状态筛选
- 支持排序（按姓名、分数、考试时间等）
- 每行显示学员姓名、部门、状态、分数、考试时间、操作按钮
- 操作按钮：查看详细答案、重置考试次数

### 5.5 重置考试次数弹窗（ResetAttemptModal）

- 显示当前剩余次数和已用次数
- 提供两种重置方式：完全重置（清零）和增加次数
- 增加次数时支持自定义增加数量
- 包含确认和取消按钮
- 操作成功后显示提示信息

## 6. 安全性考虑

1. **权限验证**：所有管理操作必须验证用户是否为管理员（ADMIN或ENTERPRISE_ADMIN）
2. **数据验证**：对所有API请求参数进行严格验证
3. **软删除**：删除操作采用软删除，避免误删导致数据丢失
4. **SQL注入防护**：使用ORM的参数化查询，避免SQL注入攻击
5. **跨域保护**：启用CORS保护，限制允许的请求来源
6. **敏感数据保护**：考试答案等敏感数据仅允许管理员查看

## 7. 性能优化

1. **数据库索引**：为频繁查询的字段添加索引，如examId, userId, department等
2. **分页查询**：学员列表和答案列表采用分页查询，避免一次性加载大量数据
3. **虚拟滚动**：前端使用虚拟滚动处理长列表，提高渲染性能
4. **缓存策略**：对统计数据等不经常变化的数据进行缓存
5. **懒加载**：按需加载考试详情和答案数据

## 8. 测试计划

1. **单元测试**：测试核心业务逻辑函数，如resetExamAttempts, getExamStatistics等
2. **集成测试**：测试API接口与数据库的交互
3. **端到端测试**：测试完整的用户流程，如查看答案、重置考试次数、删除考试等
4. **性能测试**：测试大量数据下的系统性能
5. **安全性测试**：测试权限验证、数据保护等安全性措施

## 9. 部署计划

1. **数据库迁移**：执行ALTER TABLE语句添加软删除字段
2. **后端部署**：部署更新后的后端代码
3. **前端部署**：部署更新后的前端代码
4. **测试验证**：验证所有功能正常工作
5. **监控上线**：上线后监控系统性能和错误日志

## 10. 后续优化

1. **通知中心集成**：完善通知中心后，替换sendNotification()占位函数
2. **批量操作**：支持批量重置考试次数、批量删除考试等批量操作
3. **导出功能**：支持导出考试结果、统计数据等为Excel或PDF
4. **高级筛选**：支持更复杂的筛选条件，如按日期范围、分数范围筛选
5. **实时数据**：添加实时数据更新，如考试进行中的实时统计
6. **多语言支持**：添加多语言支持，满足国际化需求