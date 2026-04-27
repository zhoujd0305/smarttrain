/**
 * 测试数据准备脚本
 * 提供模拟的考试数据用于测试AI学习报告生成功能
 */

// 模拟考试题目数据
const mockQuestions = [
  {
    id: 'q1',
    questionContent: '根据《安全生产法》，生产经营单位的主要负责人对本单位安全生产工作负有下列职责，除了：',
    questionType: 'single',
    options: [
      'A. 建立、健全本单位安全生产责任制',
      'B. 组织制定本单位安全生产规章制度和操作规程',
      'C. 亲自操作所有危险设备',
      'D. 督促、检查本单位的安全生产工作'
    ],
    correctAnswer: 'C',
    analysis: '《安全生产法》第十八条规定，主要负责人的职责包括建立责任制、制定规章制度、督促检查等，但不包括亲自操作设备。',
    knowledgePoint: '安全生产法-主要负责人职责',
    difficulty: 'medium',
    score: 10
  },
  {
    id: 'q2',
    questionContent: '火灾发生时，以下哪种逃生方式是正确的？',
    questionType: 'single',
    options: [
      'A. 乘坐电梯快速下楼',
      'B. 用湿毛巾捂住口鼻，低姿前行',
      'C. 返回房间取贵重物品',
      'D. 躲在床下等待救援'
    ],
    correctAnswer: 'B',
    analysis: '火灾时电梯可能断电或成为烟囱，应使用湿毛巾捂住口鼻防止吸入有毒烟气，低姿前行避免高温烟气。',
    knowledgePoint: '消防安全-火灾逃生',
    difficulty: 'easy',
    score: 10
  },
  {
    id: 'q3',
    questionContent: '化学品泄漏时，应立即用大量水冲洗。',
    questionType: 'judgment',
    options: ['正确', '错误'],
    correctAnswer: '错误',
    analysis: '不同化学品泄漏处理方式不同，有些化学品遇水会发生剧烈反应或产生有毒气体，应根据化学品性质采取相应措施。',
    knowledgePoint: '化学品安全-泄漏处理',
    difficulty: 'hard',
    score: 10
  },
  {
    id: 'q4',
    questionContent: '三级安全教育包括：厂级教育、____教育、班组教育。',
    questionType: 'fill',
    options: [],
    correctAnswer: '车间',
    analysis: '三级安全教育是指厂级、车间级、班组级三个层次的安全教育，是新员工上岗前必须完成的安全培训。',
    knowledgePoint: '安全培训-三级教育',
    difficulty: 'easy',
    score: 10
  },
  {
    id: 'q5',
    questionContent: '以下哪些属于特种作业？（多选）',
    questionType: 'multiple',
    options: [
      'A. 电工作业',
      'B. 焊接与热切割作业',
      'C. 高处作业',
      'D. 普通办公室文员工作'
    ],
    correctAnswer: 'A,B,C',
    analysis: '特种作业是指容易发生事故，对操作者本人、他人的安全健康及设备、设施的安全可能造成重大危害的作业。',
    knowledgePoint: '特种作业-范围定义',
    difficulty: 'medium',
    score: 10
  },
  {
    id: 'q6',
    questionContent: '职业病防治工作坚持预防为主、防治结合的方针。',
    questionType: 'judgment',
    options: ['正确', '错误'],
    correctAnswer: '正确',
    analysis: '《职业病防治法》第三条规定，职业病防治工作坚持预防为主、防治结合的方针，建立用人单位负责、行政机关监管、行业自律、职工参与和社会监督的机制。',
    knowledgePoint: '职业病防治-基本方针',
    difficulty: 'easy',
    score: 10
  },
  {
    id: 'q7',
    questionContent: '安全标志分为禁止标志、警告标志、____标志和提示标志四类。',
    questionType: 'fill',
    options: [],
    correctAnswer: '指令',
    analysis: '安全标志分为禁止标志（红色）、警告标志（黄色）、指令标志（蓝色）和提示标志（绿色）四类。',
    knowledgePoint: '安全标识-标志分类',
    difficulty: 'medium',
    score: 10
  },
  {
    id: 'q8',
    questionContent: '以下哪种情况不需要办理动火作业许可证？',
    questionType: 'single',
    options: [
      'A. 在易燃易爆场所进行焊接作业',
      'B. 在固定动火区进行常规焊接',
      'C. 在仓库内进行切割作业',
      'D. 在油库附近进行明火作业'
    ],
    correctAnswer: 'B',
    analysis: '固定动火区是经过审批设置的专门动火区域，在此区域内进行常规焊接作业不需要单独办理动火许可证。',
    knowledgePoint: '动火作业-许可管理',
    difficulty: 'hard',
    score: 10
  },
  {
    id: 'q9',
    questionContent: '事故调查处理应遵循实事求是、尊重科学的原则。',
    questionType: 'judgment',
    options: ['正确', '错误'],
    correctAnswer: '正确',
    analysis: '《生产安全事故报告和调查处理条例》第四条规定，事故报告应当及时、准确、完整，任何单位和个人对事故不得迟报、漏报、谎报或者瞒报。',
    knowledgePoint: '事故调查-处理原则',
    difficulty: 'easy',
    score: 10
  },
  {
    id: 'q10',
    questionContent: '个人防护装备（PPE）包括以下哪些？（多选）',
    questionType: 'multiple',
    options: [
      'A. 安全帽',
      'B. 防护眼镜',
      'C. 防护手套',
      'D. 普通运动鞋'
    ],
    correctAnswer: 'A,B,C',
    analysis: '个人防护装备是指从业人员为防御物理、化学、生物等外界因素伤害所穿戴、配备和使用的各种护品的总称。',
    knowledgePoint: '个人防护-PPE范围',
    difficulty: 'easy',
    score: 10
  }
];

// 模拟考试基本信息
const mockExamInfo = {
  id: 'exam-001',
  title: '安全生产基础知识考试',
  passingScore: 60,
  durationMinutes: 30,
  totalQuestions: 10,
  courseId: 'course-001'
};

// 模拟用户答案 - 场景1: 满分通过
const mockAnswersPerfect = {
  q1: 'C',
  q2: 'B',
  q3: '错误',
  q4: '车间',
  q5: 'A,B,C',
  q6: '正确',
  q7: '指令',
  q8: 'B',
  q9: '正确',
  q10: 'A,B,C'
};

// 模拟用户答案 - 场景2: 及格通过（60分）
const mockAnswersPass = {
  q1: 'C',        // 正确
  q2: 'B',        // 正确
  q3: '正确',      // 错误（应为"错误"）
  q4: '部门',      // 错误（应为"车间"）
  q5: 'A,B',       // 部分正确（漏选C）
  q6: '正确',      // 正确
  q7: '指示',      // 错误（应为"指令"）
  q8: 'B',        // 正确
  q9: '正确',      // 正确
  q10: 'A,B,C'     // 正确
};

// 模拟用户答案 - 场景3: 优秀通过（90分）
const mockAnswersExcellent = {
  q1: 'C',        // 正确
  q2: 'B',        // 正确
  q3: '错误',      // 正确
  q4: '车间',      // 正确
  q5: 'A,B,C',     // 正确
  q6: '正确',      // 正确
  q7: '指令',      // 正确
  q8: 'A',        // 错误（应为"B"）
  q9: '正确',      // 正确
  q10: 'A,B,C'     // 正确
};

// 模拟历史考试记录
const mockExamHistory = [
  {
    attemptNumber: 1,
    score: 45,
    isPassed: false,
    createdAt: new Date('2026-03-01T10:00:00Z')
  },
  {
    attemptNumber: 2,
    score: 55,
    isPassed: false,
    createdAt: new Date('2026-03-05T14:30:00Z')
  }
];

// 模拟用户信息
const mockUserInfo = {
  id: 'user-001',
  name: '张三',
  department: '生产部'
};

// 生成不同场景的测试数据
function generateTestData(scenario) {
  let answers;
  let durationUsed;
  
  switch (scenario) {
    case 'perfect':
      answers = mockAnswersPerfect;
      durationUsed = 900; // 15分钟，较快
      break;
    case 'pass':
      answers = mockAnswersPass;
      durationUsed = 1500; // 25分钟，较慢
      break;
    case 'excellent':
      answers = mockAnswersExcellent;
      durationUsed = 1200; // 20分钟，适中
      break;
    default:
      answers = mockAnswersPass;
      durationUsed = 1500;
  }
  
  // 计算得分和正确数
  let correctCount = 0;
  const wrongQuestions = [];
  
  mockQuestions.forEach(q => {
    const userAnswer = answers[q.id];
    const isCorrect = userAnswer === q.correctAnswer;
    
    if (isCorrect) {
      correctCount++;
    } else {
      wrongQuestions.push({
        questionId: q.id,
        questionContent: q.questionContent,
        questionType: q.questionType,
        userAnswer: userAnswer || '未作答',
        correctAnswer: q.correctAnswer,
        analysis: q.analysis,
        knowledgePoint: q.knowledgePoint,
        difficulty: q.difficulty,
        options: q.options
      });
    }
  });
  
  const score = (correctCount / mockQuestions.length) * 100;
  
  return {
    userId: mockUserInfo.id,
    examId: mockExamInfo.id,
    examTitle: mockExamInfo.title,
    score,
    isPassed: score >= mockExamInfo.passingScore,
    passingScore: mockExamInfo.passingScore,
    durationUsed,
    durationTotal: mockExamInfo.durationMinutes * 60,
    totalQuestions: mockQuestions.length,
    correctCount,
    wrongCount: mockQuestions.length - correctCount,
    wrongQuestions,
    answers,
    examHistory: mockExamHistory,
    allQuestions: mockQuestions
  };
}

// 导出测试数据
module.exports = {
  mockQuestions,
  mockExamInfo,
  mockAnswersPerfect,
  mockAnswersPass,
  mockAnswersExcellent,
  mockExamHistory,
  mockUserInfo,
  generateTestData
};

// 如果直接运行此脚本，打印测试数据示例
if (require.main === module) {
  console.log('=== 测试数据示例 ===\n');
  
  console.log('1. 满分场景:');
  const perfectData = generateTestData('perfect');
  console.log(`   得分: ${perfectData.score}, 正确数: ${perfectData.correctCount}/${perfectData.totalQuestions}`);
  console.log(`   错题数: ${perfectData.wrongQuestions.length}`);
  console.log(`   用时: ${perfectData.durationUsed}秒\n`);
  
  console.log('2. 及格场景:');
  const passData = generateTestData('pass');
  console.log(`   得分: ${passData.score}, 正确数: ${passData.correctCount}/${passData.totalQuestions}`);
  console.log(`   错题数: ${passData.wrongQuestions.length}`);
  console.log(`   错题知识点: ${passData.wrongQuestions.map(q => q.knowledgePoint).join(', ')}\n`);
  
  console.log('3. 优秀场景:');
  const excellentData = generateTestData('excellent');
  console.log(`   得分: ${excellentData.score}, 正确数: ${excellentData.correctCount}/${excellentData.totalQuestions}`);
  console.log(`   错题数: ${excellentData.wrongQuestions.length}`);
  console.log(`   错题知识点: ${excellentData.wrongQuestions.map(q => q.knowledgePoint).join(', ')}\n`);
  
  console.log('=== 测试数据准备完成 ===');
}
