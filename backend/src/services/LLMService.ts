import axios from 'axios';

class LLMService {
  private apiKey: string;
  private apiUrl: string;

  constructor() {
    this.apiKey = process.env.ALIYUN_API_KEY || 'sk-64bca1e97413475ead6a116f3298b757';
    this.apiUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
  }

  /**
   * 生成题目 (增加了 alreadyExaminedTopics 参数用于去重)Generate questions using Alibaba Qwen LLM
   * @param prompt Prompt for the LLM
   * @param alreadyExaminedTopics 之前轮次已考察的知识点清单
   * @returns Generated questions
   */
  async generateQuestions(prompt: string, questionType: string, questionCount: number,alreadyExaminedTopics: string = ""): Promise<any[]> {
    try {
      console.log('Calling Alibaba Qwen API for', questionType, 'questions...');
      console.log('API URL:', this.apiUrl);
      console.log('API Key present:', this.apiKey ? 'Yes (length: ' + this.apiKey.length + ')' : 'No');
      
      const response = await axios.post(
        this.apiUrl,
        {
          model: 'qwen-plus',
          messages: [
            {
              role: 'system',
              content: '你是一位专业的培训出题专家，能够根据给定的知识片段进行差异化、多维度的题目设计。'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          temperature: 0.8,
          max_tokens: 2500,
          top_p: 0.95,
          frequency_penalty: 0,
          presence_penalty: 0.6
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 60000 // 60秒超时
        }
      );

      // 检查响应结构
      if (!response.data || !response.data.choices || !response.data.choices[0] || !response.data.choices[0].message) {
        console.error('Invalid API response structure:', JSON.stringify(response.data, null, 2));
        return [];
      }

      const generatedContent = response.data.choices[0].message.content;
      console.log('Alibaba Qwen API response received, content length:', generatedContent.length);
      console.log('Response preview:', generatedContent.substring(0, 300));
      
      const questions = this.parseGeneratedQuestions(generatedContent, questionType, questionCount);
      console.log('Parsed', questions.length, 'questions from response');
      return questions;
    } catch (error: any) {
      console.error('Error generating questions with Alibaba Qwen:', error.message);
      if (error.response) {
        console.error('API Error Response:', {
          status: error.response.status,
          statusText: error.response.statusText,
          data: error.response.data
        });
      } else if (error.request) {
        console.error('API No Response:', error.request);
      } else {
        console.error('API Request Error:', error.message);
      }
      return [];
    }
  }

  /**
   * Parse generated questions from LLM response
   * @param content Generated content from LLM
   * @param questionType Type of questions to generate
   * @param questionCount Number of questions to generate
   * @param alreadyExaminedTopics 传入已考察的知识点字符串
   * @returns Parsed questions array
   */
  private parseGeneratedQuestions(content: string, questionType: string, questionCount: number,alreadyExaminedTopics: string = ""): any[] {
    // Remove markdown formatting and split by question numbers
    const cleanedContent = content.replace(/```json|```/g, '').trim();
    
    // Helper function to generate fallback questions
    const generateFallbackQuestions = (count: number): any[] => {
      const fallbackQuestions = [];
      for (let i = 0; i < count; i++) {
        fallbackQuestions.push({
          text: `这是一道${questionType === 'single_choice' ? '单选题' : questionType === 'true_false' ? '判断题' : '填空题'}`,
          type: questionType,
          options: questionType === 'true_false' ? ['正确', '错误'] : ['选项A', '选项B', '选项C', '选项D'],
          correctAnswer: questionType === 'true_false' ? '正确' : '选项A'
        });
      }
      return fallbackQuestions;
    };
    
    // Helper function to extract questions from text content
    const extractQuestionsFromText = (text: string, type: string, count: number): any[] => {
      const extractedQuestions: any[] = [];
      
      // Try different patterns to extract questions
      const patterns = [
        // Pattern 1: Numbered questions
        /(\d+)\.\s*([^\n]+)/g,
        // Pattern 2: Questions ending with ?
        /([^\n]+\?)\s*/g,
        // Pattern 3: Statements that could be questions
        /([^\n]+(?:应|应该|必须|不得|禁止)[^\n]+)/g
      ];
      
      for (const pattern of patterns) {
        let match;
        while ((match = pattern.exec(text)) && extractedQuestions.length < count) {
          const questionText = match[2] || match[1];
          if (questionText && questionText.length > 5) {
            extractedQuestions.push({
              text: questionText.trim(),
              type: type,
              options: type === 'true_false' ? ['正确', '错误'] : ['选项A', '选项B', '选项C', '选项D'],
              correctAnswer: type === 'true_false' ? '正确' : '选项A'
            });
          }
        }
        
        if (extractedQuestions.length >= count) {
          break;
        }
      }
      
      return extractedQuestions;
    };
    
    try {
      // Try to parse as JSON first
      console.log(`Raw cleaned content: ${cleanedContent.substring(0, 500)}...`);
      const parsed = JSON.parse(cleanedContent);
      
      // Handle both formats: {"questions": [...]} and directly [...]
      let questionsArray: any[] = [];
      if (Array.isArray(parsed)) {
        // Direct array format
        questionsArray = parsed;
      } else if (parsed.questions && Array.isArray(parsed.questions)) {
        // Object with questions array format
        questionsArray = parsed.questions;
      }
      
      console.log(`Parsed ${questionsArray.length} questions from response`);
      
      // If no questions found, try to extract questions from text
      if (questionsArray.length === 0) {
        console.warn('No questions array found in response, trying to extract questions from text');
        const extractedQuestions = extractQuestionsFromText(cleanedContent, questionType, questionCount);
        if (extractedQuestions.length > 0) {
          console.log(`Found ${extractedQuestions.length} potential questions in text`);
          questionsArray = extractedQuestions;
        }
      }
      
      // Filter questions by the requested type, but be more flexible
      const filteredQuestions = questionsArray.filter(q => {
        const qType = q.type || questionType;
        return qType === questionType || 
               (questionType === 'single_choice' && qType === 'single_choice') ||
               // Also allow questions without type
               !q.type;
      });
      
      console.log(`Filtered questions by type ${questionType}: ${filteredQuestions.length} questions`);
      
      // If no questions of the requested type, use all questions
      let finalQuestions = filteredQuestions.length > 0 ? filteredQuestions : questionsArray;
      
      // Process questions to ensure correct format
      let processedQuestions = finalQuestions.map((q, index) => {
        let correctAnswer = q.correctAnswer || '';
        let options = q.options || [];
        const currentType = q.type || questionType;
        
        // For all question types, ensure correctAnswer is not empty
        if (!correctAnswer) {
          console.warn(`Question ${index + 1} has no correct answer, type: ${currentType}`);
          // Set a default correct answer
          if (currentType === 'true_false') {
            correctAnswer = '正确';
          } else if (options.length > 0) {
            correctAnswer = options[0];
          } else {
            correctAnswer = '正确';
          }
        }
        
        // Ensure options array is not empty for choice questions
        if (currentType === 'single_choice' && options.length === 0) {
          console.warn(`Question ${index + 1} has no options, adding default options`);
          // Add default options
          options = ['选项A', '选项B', '选项C', '选项D'];
        }
        
        // For true_false questions, ensure options are correct
        if (currentType === 'true_false') {
          options = ['正确', '错误'];
        }
        
        // For single_choice questions
        if (currentType === 'single_choice' && options.length > 0) {
          // Ensure correctAnswer is one of the options
          if (correctAnswer && !options.includes(correctAnswer)) {
            // Try to find a matching option
            const matchingOption = options.find((opt: string) => 
              opt && correctAnswer && (opt.includes(correctAnswer) || correctAnswer.includes(opt))
            );
            if (matchingOption) {
              correctAnswer = matchingOption;
            } else {
              // Use first option as fallback
              correctAnswer = options[0] || '';
              console.warn(`Question ${index + 1}: Correct answer not in options, using first option as fallback`);
            }
          }
        }
        
        return {
          ...q,
          type: currentType,
          options: options,
          correctAnswer: correctAnswer,
          explanation: q.explanation || "",
          knowledge_point: q.knowledge_point || ""
        };
      }).slice(0, questionCount);
      
      // If we don't have enough questions, add fallback questions to reach the requested count
      if (processedQuestions.length < questionCount) {
        const missingCount = questionCount - processedQuestions.length;
        console.warn(`Only found ${processedQuestions.length} ${questionType} questions, adding ${missingCount} fallback questions to reach ${questionCount}`);
        const fallbackQuestions = generateFallbackQuestions(missingCount);
        processedQuestions = [...processedQuestions, ...fallbackQuestions];
      }
      
      console.log(`Returning ${processedQuestions.length} processed questions`);
      return processedQuestions;
    } catch (error) {
      console.error('Failed to parse JSON response:', error);
      console.error('Raw content:', content);
      
      // Try to extract questions from text when JSON parsing fails
      console.warn(`JSON parsing failed, trying to extract questions from text`);
      const extractedQuestions = extractQuestionsFromText(cleanedContent, questionType, questionCount);
      
      if (extractedQuestions.length > 0) {
        console.log(`Extracted ${extractedQuestions.length} questions from text`);
        // Add fallbacks if needed
        if (extractedQuestions.length < questionCount) {
          const missingCount = questionCount - extractedQuestions.length;
          const fallbackQuestions = generateFallbackQuestions(missingCount);
          return [...extractedQuestions, ...fallbackQuestions];
        }
        return extractedQuestions;
      }
      
      // Fallback: generate full requested number of questions when all parsing fails
      console.warn(`All parsing attempts failed, generating full set of ${questionType} questions`);
      return generateFallbackQuestions(questionCount);
    }
  }

  /**
   * Generate prompt for the LLM
   * @param chunks Relevant chunks from KnowledgeStack
   * @param questionType Type of questions to generate
   * @param questionCount Number of questions to generate
   * @returns Generated prompt
   */
  generatePrompt(chunks: any[], questionType: string, questionCount: number,alreadyExaminedTopics: string = ""): string {
    const knowledgeContent = chunks.map(chunk => chunk.content).join('\n\n');
    
    const typeMapping = {
      'single_choice': '单选题',
      'multiple_choice': '多选题',
      'true_false': '判断题',
      'fill_in_the_blank': '填空题'
    };
    
    const questionTypeCN = typeMapping[questionType as keyof typeof typeMapping] || '单选题';
    
    // 为不同题型提供更具体的示例
    const getExampleByType = (type: string) => {
      switch(type) {
        case 'single_choice':
          return {
            text: "根据课程内容，员工在办公区域应保持什么状态？",
            type: "single_choice",
            options: ["安静，不得大声喧哗", "活跃，促进团队交流", "随意，保持个人风格", "严肃，保持专业形象"],
            correctAnswer: "安静，不得大声喧哗",
            explanation: "### 考点分析：\n本题考察对员工办公区域行为规范的理解，核心知识点为课程中第1条明确规定的办公区域行为要求。\n\n### 解题思路：\n题干询问员工在办公区域应保持的状态，需从选项中找到与课程原文表述最匹配的内容。课程第1条明确指出员工在办公区域应保持安静，不得大声喧哗，直接对应选项A。\n\n### 答案推导：\n选项A与课程原文完全一致；选项B、C、D均未在课程中提及，属于干扰项。\n\n### 知识点拓展：\n保持办公区域安静是基本的职业素养，有助于创造良好的工作环境，提高工作效率。",
            knowledge_point: "办公区域行为规范"
          };
        case 'true_false':
          return {
            text: "根据课程内容，实习生可以最后一个离开办公区域。",
            type: "true_false",
            options: ["正确", "错误"],
            correctAnswer: "错误",
            explanation: "### 考点分析：\n本题考察对实习生行为规范的理解，核心知识点为课程中第4条关于实习生离岗顺序的规定。\n\n### 解题思路：\n题干陈述实习生可以最后一个离开办公区域，需判断其与课程内容是否一致。课程第4条明确规定实习生不能最后一个离开办公区域，因此题干陈述与课程内容相反。\n\n### 答案推导：\n课程原文使用不能这一否定词，题干使用可以这一肯定词，表述相反，因此判断为错误。\n\n### 知识点拓展：\n实习生作为职场新人，了解并遵守公司的各项行为规范是融入团队的重要一步。",
            knowledge_point: "办公区域行为规范"
          };
        case 'fill_in_the_blank':
          return {
            text: "根据课程内容，员工接待外部人员时应____。",
            type: "fill_in_the_blank",
            options: [],
            correctAnswer: "全程陪同",
            explanation: "### 考点分析：\n本题考察对员工接待外部人员行为规范的记忆，核心知识点为课程中第5条关于外部人员接待的要求。\n\n### 解题思路：\n题干要求填写员工接待外部人员时的正确行为，需从课程内容中找到对应的规定。课程第5条明确指出员工接待外部人员时应全程陪同，直接填写即可。\n\n### 答案推导：\n课程原文明确给出全程陪同这一要求，为唯一正确答案。\n\n### 知识点拓展：\n全程陪同外部人员不仅是对客人的尊重，也是保障公司安全的重要措施。",
            knowledgePoint: "接待外部人员规范"
          };
        default:
          return {
            text: "根据课程内容，以下哪项是正确的？",
            type: type,
            options: ["选项A", "选项B", "选项C", "选项D"],
            correctAnswer: "选项A",
            explanation: "详细解析内容",
            knowledgePoint: "总结的考点信息"
          };
      }
    };
    
    const exampleQuestion = getExampleByType(questionType);
    
    return `# 任务：基于课程内容【差异化】生成培训题目

你是一位专业的培训出题专家，你的目标是根据提供的知识片段，生成一组**无冗余、考点分布科学**的高质量题目，包括文本、表格和图片内容。

## 🚫 负面约束（严禁行为）
1. **禁止考点碰撞**：严禁在本次生成的题目中，重复考察已在“已知考点清单”中出现的知识点。
2. **禁止题干雷同**：严禁使用相似的案例背景或句式结构。
3. **严禁幻觉**：所有题目必须有文档原文支撑

## 🎯 差异化出题策略
1. **知识点避让**：如果下方提供了【已考察知识点清单】，请自动避开这些内容，转向挖掘文档中未被考察的细节、流程、参数或因果关系。
2. **颗粒度控制**：
   - 选择题：侧重于概念辨析、多项规则对比或流程顺序。
   - 填空题：侧重于核心术语、关键数字、法律条文或固定短语的精准记忆。
   - 判断题：侧重于易混淆的误区、绝对化描述或条件限制。

## 📝 输入上下文
- **唯一出题依据**：
${knowledgeContent}

- **已考察知识点清单（本次请务必避开以下内容）**：
${alreadyExaminedTopics || "暂无，这是首轮出题"}
**警告：如果生成的题目与上述清单中的知识点重合，该题目将被判定为无效。请务必搜索知识片段中尚未被挖掘但重要的知识点。**

## 核心要求
1. **严格基于课程内容**：所有题目必须直接来源于提供的知识片段，不得添加任何课程外的信息
2. **准确反映内容**：题目和选项必须准确反映课程内容，不得扭曲或夸大
3. **知识点覆盖**：
   - 每个题目必须考察不同的知识点，不得重复考察同一个知识点
   - 优先覆盖课程中的核心概念、定义、特点、规则等重要内容
   - 确保知识点分布均匀，涵盖课程的不同部分，包括文本、表格和图片内容
4. **难度适中**：题目难度要适合培训目标，避免过于简单或复杂
5. **题干多样性与相似度控制**：
   - 每道题目的题干表述方式必须显著不同，避免相似度过高
   - 题干文本重复率需严格控制在30%以下
   - 同一知识点的题目应至少包含3种以上不同的情境描述或问题类型
   - 避免使用相同或高度相似的数字、案例及表述结构
   - 使用不同的句式结构（疑问句、陈述句、条件句等）
   - 从不同角度考察知识点，确保每个题目都能独立考察知识点的不同侧面或应用能力
   - 对于同一知识点，应从不同应用场景、不同难度层次、不同考察维度进行设计
   - 避免简单重复测试同一知识点的相同表现形式
6. **解析要求**：
   - 每个题目必须包含详细的解析内容
   - 解析内容需包含：题目考点分析及相关知识点拓展
   - 解析语言通俗易懂，适合目标用户群体理解
   - 解析格式规范统一，确保不同题型解析呈现方式一致
7. **格式严格要求**：
   - 必须严格按照指定的JSON格式输出，不得添加任何额外内容
   - 输出内容必须是有效的JSON格式，确保可以直接被JSON.parse()解析
   - 不得在JSON外部添加任何说明文字、注释或其他内容

## 内容类型说明
- **[TEXT]**：普通文本内容
- **[TABLE_START]...[TABLE_END]**：表格内容，包含结构化数据
- **[IMAGE_START]...[IMAGE_END]**：图片内容，包含OCR识别文本和图片URL

## 题目类型与数量
- 生成题目数量：${questionCount}道
- 题目类型：${questionTypeCN}（${questionType}）

## 选项与答案要求
- 单选题：提供4个选项，1个正确答案，3个干扰项
- 多选题：提供4-5个选项，2个或以上正确答案
- 判断题：只有"正确"和"错误"两个选项，正确答案直接使用"正确"或"错误"
- 填空题：题目中必须包含下划线"____"表示填空位置，正确答案直接填写填空内容
- 干扰项必须基于课程内容的合理错误理解，具有迷惑性
- 正确答案必须明确标记，直接使用选项内容或准确的填空内容

## 图片和表格题目要求
- **图片相关题目**：可以考察图片中的OCR文本内容，或者基于图片描述生成题目
- **表格相关题目**：可以考察表格中的数据、关系或结论
- **引用内容**：在题目中可以引用图片URL或表格内容，让用户能够参考原始材料

## 课程内容（唯一出题依据）
${knowledgeContent}

## 输出格式
请严格按照以下JSON格式输出，不得添加任何额外内容：
{
  "questions": [
    {
      "text": "题目内容",
      "type": "${questionType}",
      "options": ["选项1", "选项2", "选项3", "选项4"],
      "correctAnswer": "正确答案",
      "explanation": "【考点分析】：... \\n【知识拓展】：...",
      "knowledge_point": "该题考察的精炼核心知识点（不超过15字，用于下一轮避重）"
    }
  ]
}

## 示例（请严格参考此格式）
{
  "questions": [
    {
      "text": "${exampleQuestion.text}",
      "type": "${exampleQuestion.type}",
      "options": ${JSON.stringify(exampleQuestion.options)},
      "correctAnswer": "${exampleQuestion.correctAnswer}",
      "explanation": "${exampleQuestion.explanation}",
      "knowledge_point": "${exampleQuestion.knowledge_point}"
    }
  ]
}

## 重要提示
1. 请确保生成的JSON格式完全正确，没有语法错误
2. 请确保所有题目都直接基于课程内容，不要添加课程中没有的信息
3. 请确保每个题目都有详细的解析内容
4. 请确保输出的内容只包含JSON格式，没有任何其他文字
5. 请立即开始生成题目，不要有任何引言或开场白

现在开始生成${questionCount}道${questionTypeCN}，严格按照指定格式输出。`;
  }
}

export default new LLMService();