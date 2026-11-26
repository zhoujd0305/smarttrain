import axios from 'axios';
import { formatLLMError, logLLMError } from '../utils/llmError';

const SYSTEM_PROMPT = `你是一位专业的企业培训出题专家。你的任务是基于提供的课程文档，生成高质量的培训考试题目。

核心规则（必须逐条遵守）：
1. 多选题：必须包含4个或更多选项；correctAnswer字段的值必须是选项文本的JSON数组，例如["选项文本1","选项文本2"]
2. 单选题：必须包含4个选项；correctAnswer字段的值是其中一个选项的完整文本
3. 判断题：必须包含["正确","错误"]两个选项；correctAnswer字段的值只能是"正确"或"错误"
4. 单空填空题：text字段中必须包含"____"标记填空位置；options字段为空数组[]；correctAnswer字段的值是填空答案文本
5. 多空填空题：text字段中必须包含多个"____"标记每个填空位置，有几个空就有几个"____"；options字段为空数组[]；correctAnswer字段的值是所有填空答案的JSON数组，例如["答案1","答案2","答案3"]
6. 每道题必须包含explanation字段，解析内容不少于30个汉字，必须解释为什么这个答案是正确的
7. 所有题目内容必须基于提供的课程文档，不能编造文档中没有的信息
8. 输出必须是合法的JSON格式，只输出JSON对象，不要任何引言、说明文字或markdown代码块标记`;

const MAX_ATTEMPTS = 3;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

class LLMService {
  private apiKey: string;
  private apiUrl: string;
  private model: string;
  private fallbackModel: string;

  constructor() {
    this.apiKey = process.env.COREGPU_API_KEY || 'sk-HwTGIbfOBZ7GBIeC0qtiMP3MGTVFBmC6XEEkOXLdjiAltWhD';
    this.apiUrl = process.env.COREGPU_API_URL || 'https://ai.api.coregpu.cn/v1/chat/completions';
    this.model = process.env.COREGPU_MODEL || 'DeepSeek-V4.1-Flash';
    // 可选备用模型：主模型 429/5xx 时自动切换（默认不启用）
    this.fallbackModel = process.env.COREGPU_FALLBACK_MODEL || '';
  }

  /**
   * 构建请求体。Qwen3 系列默认开启思考（reasoning），会生成大量隐藏
   * reasoning tokens，出题这类结构化任务并不需要，且会显著拖慢速度、
   * 快速耗尽 TPM 配额。默认关闭，可用 COREGPU_ENABLE_THINKING=true 开启。
   * 注意：这些参数只对 Qwen3 模型追加，DeepSeek 等其他模型不会携带。
   */
  private buildRequestBody(model: string, prompt: string): any {
    const enableThinking = process.env.COREGPU_ENABLE_THINKING === 'true';

    const body: any = {
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 6000,
      top_p: 0.95,
      frequency_penalty: 0,
      presence_penalty: 0
    };

    if (!enableThinking) {
      if (/^Qwen3/i.test(model)) {
        // 新版网关/vLLM 两种参数名都兼容，同时传可避免不同后端实现的差异
        body.enable_thinking = false;
        body.chat_template_kwargs = { enable_thinking: false };
      } else if (/^DeepSeek/i.test(model)) {
        // DeepSeek-V4.1 系列默认开启思考，出题要求直接返回 JSON，关闭可避免
        // reasoning tokens 占用 max_tokens 导致 JSON 被截断
        body.thinking = { type: 'disabled' };
      }
    }

    return body;
  }

  private isRetryable(error: any): boolean {
    if (!error.response) {
      return true; // 网络错误/超时
    }
    const status = error.response.status;
    return status === 429 || status >= 500;
  }

  private getRetryDelay(error: any, attempt: number): number {
    const retryAfter = Number(error?.response?.headers?.['retry-after']);
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
      return Math.min(retryAfter * 1000, 30000);
    }
    // 429 通常与 TPM/QPS 有关，等久一点更容易恢复
    const base = error?.response?.status === 429 ? 4000 : 1500;
    return Math.min(base * Math.pow(2, attempt - 1), 20000) + Math.floor(Math.random() * 500);
  }

  private async requestQuestions(model: string, prompt: string): Promise<string | null> {
    const response = await axios.post(
      this.apiUrl,
      this.buildRequestBody(model, prompt),
      {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 180000 // 180秒超时（关闭思考后实际远小于此值）
      }
    );

    if (!response.data || !response.data.choices || !response.data.choices[0] || !response.data.choices[0].message) {
      console.error('Invalid API response structure:', JSON.stringify(response.data, null, 2));
      return null;
    }

    if (response.data.usage) {
      console.log(
        `  Token usage: prompt=${response.data.usage.prompt_tokens}, ` +
        `completion=${response.data.usage.completion_tokens}, ` +
        `reasoning=${response.data.usage.completion_tokens_details?.reasoning_tokens ?? 0}`
      );
    }

    return response.data.choices[0].message.content;
  }

  /**
   * 生成题目 (增加了 alreadyExaminedTopics 参数用于去重)Generate questions using Alibaba Qwen LLM
   * @param prompt Prompt for the LLM
   * @param alreadyExaminedTopics 之前轮次已考察的知识点清单
   * @returns Generated questions
   */
  async generateQuestions(prompt: string, questionType: string, questionCount: number, alreadyExaminedTopics: string = ""): Promise<any[]> {
    const models = [this.model];
    if (this.fallbackModel && this.fallbackModel !== this.model) {
      models.push(this.fallbackModel);
    }

    console.log('Calling LLM API for', questionType, 'questions...');
    console.log('API URL:', this.apiUrl);
    console.log('Model:', this.model, this.fallbackModel ? `(fallback: ${this.fallbackModel})` : '');
    console.log('API Key present:', this.apiKey ? 'Yes (length: ' + this.apiKey.length + ')' : 'No');

    let lastError: any = null;

    for (const model of models) {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
          const generatedContent = await this.requestQuestions(model, prompt);
          if (generatedContent === null) {
            return [];
          }

          console.log('LLM API response received, content length:', generatedContent.length);
          console.log('Response preview:', generatedContent.substring(0, 300));

          const questions = this.parseGeneratedQuestions(generatedContent, questionType, questionCount);
          console.log('Parsed', questions.length, 'questions from response');
          return questions;
        } catch (error: any) {
          lastError = error;
          const status = error.response?.status;
          logLLMError('Error generating questions', error, {
            model,
            attempt: `${attempt}/${MAX_ATTEMPTS}`,
            questionType,
          });

          const canFallback = models.length > 1 && model !== models[models.length - 1];
          // 429 通常是 TPM/QPS 限流，重试意义不大，直接切备用模型更快
          if (!this.isRetryable(error) || attempt === MAX_ATTEMPTS || (status === 429 && canFallback)) {
            break; // 换下一个模型（如果配置了）
          }

          const waitMs = this.getRetryDelay(error, attempt);
          console.log(`  Retrying in ${waitMs}ms...`);
          await sleep(waitMs);
        }
      }

      if (models.length > 1 && model !== models[models.length - 1]) {
        console.warn(`Primary model ${model} failed, falling back to ${models[models.length - 1]}`);
      }
    }

    console.error(`All model attempts failed: ${formatLLMError(lastError)}`);
    return [];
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
      const typeLabel =
        questionType === 'single_choice' ? '单选题' :
        questionType === 'multiple_choice' ? '多选题' :
        questionType === 'true_false' ? '判断题' :
        questionType === 'fill_in_the_blank_multi' ? '多空填空题' : '单空填空题';

      for (let i = 0; i < count; i++) {
        let correctAnswer: string;
        let options: string[];

        if (questionType === 'true_false') {
          options = ['正确', '错误'];
          correctAnswer = '正确';
        } else if (questionType === 'fill_in_the_blank') {
          options = [];
          correctAnswer = '答案';
        } else if (questionType === 'fill_in_the_blank_multi') {
          options = [];
          correctAnswer = '["答案1","答案2"]';
        } else if (questionType === 'multiple_choice') {
          options = ['选项A', '选项B', '选项C', '选项D'];
          correctAnswer = '["选项A","选项B"]';
        } else {
          options = ['选项A', '选项B', '选项C', '选项D'];
          correctAnswer = '选项A';
        }

        fallbackQuestions.push({
          text: `这是一道${typeLabel}`,
          type: questionType,
          options,
          correctAnswer,
          explanation: `本题考察${typeLabel}相关知识，需要根据课程内容进行判断和选择。`,
          knowledge_point: `${typeLabel}考点`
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

    // Helper function to validate question quality
    const validateQuestion = (q: any, index: number, expectedType: string): { valid: boolean; reason?: string } => {
      const type = q.type || expectedType;
      const text = q.text || '';
      const explanation = q.explanation || '';
      const correctAnswer = q.correctAnswer || '';

      // 基础校验：题目文本
      if (!text || text.length < 5) {
        return { valid: false, reason: `Question ${index + 1}: text too short or missing` };
      }

      // 解析校验：必须有 explanation 且不少于20字
      if (!explanation || explanation.length < 20) {
        return { valid: false, reason: `Question ${index + 1}: explanation too short or missing (length: ${explanation.length})` };
      }

      // 多选题校验
      if (type === 'multiple_choice') {
        const options = q.options || [];
        if (!Array.isArray(options) || options.length < 4) {
          return { valid: false, reason: `Question ${index + 1}: multiple choice must have at least 4 options, got ${options.length}` };
        }
        // 检测是否使用了选项编号作为 correctAnswer
        const optionLabels = ['选项A', '选项B', '选项C', '选项D', '选项E', 'A', 'B', 'C', 'D', 'E'];
        if (optionLabels.includes(correctAnswer)) {
          return { valid: false, reason: `Question ${index + 1}: correctAnswer uses option label "${correctAnswer}" instead of text` };
        }
        // 检测 options 是否全是默认占位符
        const defaultOptions = ['选项A', '选项B', '选项C', '选项D'];
        const isAllDefault = Array.isArray(options) && options.length === 4 && options.every((opt: string, i: number) => opt === defaultOptions[i]);
        if (isAllDefault) {
          return { valid: false, reason: `Question ${index + 1}: options are all default placeholders` };
        }
      }

      // 单选题校验
      if (type === 'single_choice') {
        const options = q.options || [];
        if (!Array.isArray(options) || options.length < 2) {
          return { valid: false, reason: `Question ${index + 1}: single choice must have at least 2 options` };
        }
      }

      // 判断题校验
      if (type === 'true_false') {
        if (correctAnswer !== '正确' && correctAnswer !== '错误') {
          return { valid: false, reason: `Question ${index + 1}: true_false correctAnswer must be "正确" or "错误"` };
        }
      }

      // 填空题校验
      if (type === 'fill_in_the_blank' || type === 'fill_in_the_blank_multi') {
        if (!correctAnswer) {
          return { valid: false, reason: `Question ${index + 1}: fill blank must have correctAnswer` };
        }
        // 填空题 text 必须包含 "____"
        if (!text.includes('____')) {
          return { valid: false, reason: `Question ${index + 1}: fill blank text must contain "____"` };
        }
      }

      // 单选题/多选题 text 必须以问号结尾
      if (type === 'single_choice' || type === 'multiple_choice') {
        if (!text.trim().endsWith('?') && !text.trim().endsWith('？')) {
          return { valid: false, reason: `Question ${index + 1}: choice question text must end with "?" or "？"` };
        }
      }

      // 检测 text 中是否包含 prompt 中的约束关键词（AI 容易把 prompt 约束混入输出）
      const promptKeywords = ['强制规范', '严禁编造', '不符合', '该选项属', '系统判定为无效', '填空规范', '直接摘录原文'];
      const foundKeyword = promptKeywords.find(kw => text.includes(kw));
      if (foundKeyword) {
        return { valid: false, reason: `Question ${index + 1}: text contains prompt keyword "${foundKeyword}"` };
      }

      // 检测 explanation 是否过于简单（如只有"解析"两个字）
      if (explanation.length < 10 || explanation === '解析' || explanation === '解析内容' || explanation.startsWith('解析\n') || explanation.startsWith('解析：')) {
        return { valid: false, reason: `Question ${index + 1}: explanation is too simple or placeholder` };
      }

      // 检测 correctAnswer 是否包含选项编号（处理后的 JSON 数组形式）
      if (type === 'multiple_choice' || type === 'fill_in_the_blank_multi') {
        try {
          if (correctAnswer.startsWith('[')) {
            const parsedArr = JSON.parse(correctAnswer);
            if (Array.isArray(parsedArr)) {
              const optionLabels = ['选项A', '选项B', '选项C', '选项D', '选项E', 'A', 'B', 'C', 'D', 'E'];
              const hasLabel = parsedArr.some((ans: string) => optionLabels.includes(ans));
              if (hasLabel) {
                return { valid: false, reason: `Question ${index + 1}: correctAnswer array contains option label` };
              }
            }
          }
        } catch {
          // JSON parse failed, let it pass for now
        }
      }

      return { valid: true };
    };

    try {
      // Try to parse as JSON first
      console.log(`Raw cleaned content: ${cleanedContent.substring(0, 500)}...`);

      // More tolerant JSON parsing: some models wrap JSON in prose or return
      // a bare object instead of {"questions": [...]}.
      const parseJson = (raw: string): any | null => {
        try {
          return JSON.parse(raw);
        } catch {
          // fall through
        }
        const start = raw.search(/[\[{]/);
        const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
        if (start >= 0 && end > start) {
          try {
            return JSON.parse(raw.slice(start, end + 1));
          } catch {
            return null;
          }
        }
        return null;
      };

      // 模型可能返回后端题型标识（single/multiple/judgment/fill/fill_multi），
      // 统一归一化为前端标识，避免整批题目被过滤。
      const normalizeQuestionType = (rawType?: string): string => {
        const t = (rawType || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
        const aliases: Record<string, string> = {
          single: 'single_choice',
          singlechoice: 'single_choice',
          '单选': 'single_choice',
          '单选题': 'single_choice',
          multiple: 'multiple_choice',
          multiplechoice: 'multiple_choice',
          '多选': 'multiple_choice',
          '多选题': 'multiple_choice',
          truefalse: 'true_false',
          true_or_false: 'true_false',
          judgment: 'true_false',
          judgement: 'true_false',
          '判断': 'true_false',
          '判断题': 'true_false',
          fill: 'fill_in_the_blank',
          fill_in_blank: 'fill_in_the_blank',
          '填空': 'fill_in_the_blank',
          '填空题': 'fill_in_the_blank',
          fill_multi: 'fill_in_the_blank_multi',
          multi_fill: 'fill_in_the_blank_multi',
          '多空填空题': 'fill_in_the_blank_multi'
        };
        return aliases[t] || rawType || questionType;
      };

      const parsed = parseJson(cleanedContent);
      if (parsed === null) {
        throw new Error('Response is not valid JSON');
      }

      // Handle {"questions": [...]}, a direct array, a single question object,
      // or any other object whose only array value holds the questions.
      let questionsArray: any[] = [];
      if (Array.isArray(parsed)) {
        questionsArray = parsed;
      } else if (Array.isArray(parsed.questions)) {
        questionsArray = parsed.questions;
      } else if (Array.isArray(parsed.data)) {
        questionsArray = parsed.data;
      } else if (parsed.text) {
        questionsArray = [parsed];
      } else if (parsed && typeof parsed === 'object') {
        const arrayValue = Object.values(parsed).find(value => Array.isArray(value));
        if (arrayValue) {
          questionsArray = arrayValue as any[];
        }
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
        const qType = normalizeQuestionType(q.type);
        return qType === questionType || !q.type;
      });

      console.log(`Filtered questions by type ${questionType}: ${filteredQuestions.length} questions`);

      // If no questions of the requested type, use all questions
      let finalQuestions = filteredQuestions.length > 0 ? filteredQuestions : questionsArray;

      // Process questions to ensure correct format
      let processedQuestions = finalQuestions.map((q, index) => {
        let correctAnswer = q.correctAnswer || '';
        let options = q.options || [];
        const currentType = normalizeQuestionType(q.type);
        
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
        if ((currentType === 'single_choice' || currentType === 'multiple_choice') && options.length === 0) {
          console.warn(`Question ${index + 1} has no options, adding default options`);
          options = ['选项A', '选项B', '选项C', '选项D'];
        }

        // For true_false questions, ensure options are correct
        if (currentType === 'true_false') {
          options = ['正确', '错误'];
        }

        // For single_choice questions
        if (currentType === 'single_choice' && options.length > 0) {
          if (correctAnswer && !options.includes(correctAnswer)) {
            const matchingOption = options.find((opt: string) =>
              opt && correctAnswer && (opt.includes(correctAnswer) || correctAnswer.includes(opt))
            );
            if (matchingOption) {
              correctAnswer = matchingOption;
            } else {
              correctAnswer = options[0] || '';
              console.warn(`Question ${index + 1}: Correct answer not in options, using first option as fallback`);
            }
          }
        }

        // For multiple_choice questions: ensure correctAnswer is a JSON array string
        if (currentType === 'multiple_choice') {
          if (!correctAnswer.startsWith('[')) {
            // If it's comma-separated, convert to JSON array
            if (correctAnswer.includes(',')) {
              correctAnswer = JSON.stringify(correctAnswer.split(',').map((s: string) => s.trim()));
            } else if (options.length > 0 && options.includes(correctAnswer)) {
              correctAnswer = JSON.stringify([correctAnswer]);
            } else {
              correctAnswer = JSON.stringify([options[0] || '']);
              console.warn(`Question ${index + 1}: Multiple choice correctAnswer invalid, using fallback`);
            }
          }
        }

        // For fill_in_the_blank_multi: ensure correctAnswer is a JSON array string
        if (currentType === 'fill_in_the_blank_multi') {
          if (!correctAnswer.startsWith('[')) {
            if (correctAnswer.includes(',')) {
              correctAnswer = JSON.stringify(correctAnswer.split(',').map((s: string) => s.trim()));
            } else {
              correctAnswer = JSON.stringify([correctAnswer]);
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
      }).filter((q, index) => {
        const validation = validateQuestion(q, index, questionType);
        if (!validation.valid) {
          console.warn(`[Quality Filter] ${validation.reason}`);
        }
        return validation.valid;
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
      'fill_in_the_blank': '单空填空题',
      'fill_in_the_blank_multi': '多空填空题'
    };
    
    const questionTypeCN = typeMapping[questionType as keyof typeof typeMapping] || '单选题';
    
    // 为不同题型提供更具体的示例（explanation使用\\n以便嵌入prompt时不破坏JSON结构）
    const getExampleByType = (type: string) => {
      switch(type) {
        case 'single_choice':
          return {
            text: "根据课程内容，员工在办公区域应保持什么状态？",
            type: "single_choice",
            options: ["安静，不得大声喧哗", "活跃，促进团队交流", "随意，保持个人风格", "严肃，保持专业形象"],
            correctAnswer: "安静，不得大声喧哗",
            explanation: "本题考察员工办公区域行为规范。课程第1条明确指出员工应保持安静，不得大声喧哗，与正确选项完全一致。",
            knowledge_point: "办公区域行为规范"
          };
        case 'true_false':
          return {
            text: "根据课程内容，实习生可以最后一个离开办公区域。",
            type: "true_false",
            options: ["正确", "错误"],
            correctAnswer: "错误",
            explanation: "本题考察实习生行为规范。课程第4条明确规定实习生不能最后一个离开办公区域，题干表述与原文相反，故答案为错误。",
            knowledge_point: "办公区域行为规范"
          };
        case 'multiple_choice':
          return {
            text: "根据课程内容，员工在办公区域应遵守哪些规定？",
            type: "multiple_choice",
            options: ["保持安静，不得大声喧哗", "全程陪同外部人员", "可以随意使用办公设备", "最后一个离开需检查安全"],
            correctAnswer: "[\"保持安静，不得大声喧哗\",\"全程陪同外部人员\"]",
            explanation: "本题考察员工办公区域行为规范。保持安静和全程陪同外部人员在课程原文中有明确表述，属于正确选项。",
            knowledge_point: "办公区域行为规范"
          };
        case 'fill_in_the_blank':
          return {
            text: "根据课程内容，员工接待外部人员时应____。",
            type: "fill_in_the_blank",
            options: [],
            correctAnswer: "全程陪同",
            explanation: "本题考察员工接待外部人员行为规范。课程第5条明确指出员工接待外部人员时应全程陪同，直接填写即可。",
            knowledge_point: "接待外部人员规范"
          };
        case 'fill_in_the_blank_multi':
          return {
            text: "根据课程内容，员工接待外部人员时应____，在办公区域应____，不得____。",
            type: "fill_in_the_blank_multi",
            options: [],
            correctAnswer: "[\"全程陪同\",\"保持安静\",\"大声喧哗\"]",
            explanation: "本题考察员工多项行为规范。三个空分别对应外部人员接待、办公区域行为和禁止事项，答案均可在课程原文中直接找到。",
            knowledge_point: "行为规范综合"
          };
        default:
          return {
            text: "根据课程内容，以下哪项是正确的？",
            type: type,
            options: ["安静", "活跃", "随意", "严肃"],
            correctAnswer: "安静",
            explanation: "本题考察对课程内容的理解，正确选项与课程原文表述一致。",
            knowledge_point: "课程核心知识点"
          };
      }
    };
    
    const exampleQuestion = getExampleByType(questionType);

    // 多选题/多空填空题的 correctAnswer 已经是 JSON 数组字符串，不需要外层引号
    const isJsonArrayAnswer = questionType === 'multiple_choice' || questionType === 'fill_in_the_blank_multi';
    const correctAnswerInExample = isJsonArrayAnswer
      ? exampleQuestion.correctAnswer
      : `"${exampleQuestion.correctAnswer}"`;

    const avoidTopicsSection = alreadyExaminedTopics
      ? `## 已考察知识点（本次请严格避开）\n${alreadyExaminedTopics}\n\n`
      : '';

    const fieldRequirements = (() => {
      switch(questionType) {
        case 'multiple_choice':
          return '每道题必须包含：text（题干，问句形式）、type（固定值"multiple_choice"）、options（4个以上选项的数组）、correctAnswer（选项文本的JSON数组，如["文本1","文本2"]）、explanation（解析不少于30字）、knowledge_point（知识点名称）。特别注意：correctAnswer必须是options中存在的选项文本，不能用"选项A/B/C/D"或"A/B/C/D"等编号。';
        case 'fill_in_the_blank_multi':
          return '每道题必须包含：text（题干，包含多个"____"标记每个填空位置，有几个空就有几个"____"）、type（固定值"fill_in_the_blank_multi"）、options（空数组[]）、correctAnswer（所有填空答案的JSON数组，如["答案1","答案2","答案3"]）、explanation（解析不少于30字）、knowledge_point（知识点名称）。';
        case 'fill_in_the_blank':
          return '每道题必须包含：text（题干，包含一个"____"标记填空位置）、type（固定值"fill_in_the_blank"）、options（空数组[]）、correctAnswer（填空答案文本）、explanation（解析不少于30字）、knowledge_point（知识点名称）。';
        case 'true_false':
          return '每道题必须包含：text（题干，陈述句形式）、type（固定值"true_false"）、options（["正确","错误"]）、correctAnswer（只能是"正确"或"错误"）、explanation（解析不少于30字）、knowledge_point（知识点名称）。';
        case 'single_choice':
          return '每道题必须包含：text（题干，问句形式）、type（固定值"single_choice"）、options（4个选项的数组）、correctAnswer（其中一个选项的完整文本）、explanation（解析不少于30字）、knowledge_point（知识点名称）。';
        default:
          return '每道题必须包含：text、type、options、correctAnswer、explanation、knowledge_point六个字段，缺一不可。';
      }
    })();

    return `课程文档：
${knowledgeContent}

请基于上述课程文档，生成 ${questionCount} 道 ${questionTypeCN}。

字段要求：${fieldRequirements}

输出示例（严格遵循此JSON结构）：
{
  "questions": [
    {
      "text": "${exampleQuestion.text}",
      "type": "${questionType}",
      "options": ${JSON.stringify(exampleQuestion.options)},
      "correctAnswer": ${correctAnswerInExample},
      "explanation": "${exampleQuestion.explanation}",
      "knowledge_point": "${exampleQuestion.knowledge_point}"
    }
  ]
}

${avoidTopicsSection}要求：
- 每道题必须包含text、type、options、correctAnswer、explanation、knowledge_point这6个字段，缺一不可
- 所有字段都必须有实际内容，不能留空或省略
- 只输出JSON对象，不要任何其他文字说明`;
  }
}

export default new LLMService();