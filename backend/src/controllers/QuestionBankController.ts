import { Request, Response } from 'express';
import { Op, fn } from 'sequelize';
import QuestionBank from '../models/QuestionBank';
import Course from '../models/Course';
import Question from '../models/Question';
import llmService from '../services/LLMService';
import knowledgeStackService from '../services/KnowledgeStackService';
import { logDataModification } from '../utils/systemLog';
import { toBackendType, toFrontendType } from '../utils/questionTypeMapping';

interface AuthRequest extends Request {
  user?: any;
}

export class QuestionBankController {
  // 创建题库
  async createQuestionBank(req: AuthRequest, res: Response) {
    try {
      const { courseId } = req.body;
      
      // 验证参数
      if (!courseId) {
        return res.status(400).json({ message: 'CourseId is required' });
      }
      
      // 获取课程信息
      const course = await Course.findByPk(courseId);
      if (!course) {
        return res.status(404).json({ message: 'Course not found' });
      }
      
      // 自动生成题库名称：课程名 + "-题库"
      const bankName = `${course.title}-题库`;
      
      // 创建题库
      const questionBank = await QuestionBank.create({
        name: bankName,
        courseId: courseId
      });

      await logDataModification(
        req,
        'QUESTION_BANK_CREATE',
        'QUESTION_BANK',
        questionBank.id,
        questionBank.name,
        {
          newValue: questionBank.toJSON(),
        }
      );

      res.status(201).json({
        message: 'Question bank created successfully',
        questionBank
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Question bank creation failed', error: error.message });
    }
  }
  
  // 获取所有题库
  async getAllQuestionBanks(req: AuthRequest, res: Response) {
    try {
      const { courseId, page, limit } = req.query;
      
      // 分页参数
      const pageNum = parseInt(page as string) || 1;
      const limitNum = parseInt(limit as string) || 10;
      const offset = (pageNum - 1) * limitNum;
      
      // 查询条件
      const whereClause: any = {};
      if (courseId) {
        whereClause.courseId = courseId;
      }
      
      // 查询题库
      const questionBanks = await QuestionBank.findAndCountAll({
        where: whereClause,
        include: [
          {
            model: Course,
            as: 'course',
            attributes: ['id', 'title', 'ksFolderId']
          }
        ],
        offset,
        limit: limitNum,
        order: [['createdAt', 'DESC']]
      });
      
      // 为每个题库添加题目数量统计
      const questionBanksWithStats = await Promise.all(
        questionBanks.rows.map(async (bank) => {
          const bankData = bank.toJSON();
          
          // 统计不同类型题目的数量
          const [singleCount, multipleCount, judgmentCount, fillCount, fillMultiCount] = await Promise.all([
            Question.count({ where: { questionBankId: bank.id, questionType: 'single' } }),
            Question.count({ where: { questionBankId: bank.id, questionType: 'multiple' } }),
            Question.count({ where: { questionBankId: bank.id, questionType: 'judgment' } }),
            Question.count({ where: { questionBankId: bank.id, questionType: 'fill' } }),
            Question.count({ where: { questionBankId: bank.id, questionType: 'fill_multi' } }),
          ]);

          return {
            ...bankData,
            questionStats: {
              single: singleCount,
              multiple: multipleCount,
              judgment: judgmentCount,
              fill: fillCount,
              fill_multi: fillMultiCount,
              total: singleCount + multipleCount + judgmentCount + fillCount + fillMultiCount
            }
          };
        })
      );
      
      res.status(200).json({
        message: 'Question banks retrieved successfully',
        questionBanks: questionBanksWithStats,
        total: questionBanks.count,
        page: pageNum,
        limit: limitNum
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get question banks', error: error.message });
    }
  }
  
  // 获取单个题库详情
  async getQuestionBankById(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      
      // 查询题库
      const questionBank = await QuestionBank.findByPk(id, {
        include: [
          {
            model: Course,
            as: 'course',
            attributes: ['id', 'title', 'ksFolderId']
          }
        ]
      });
      
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }
      
      // 统计不同类型题目的数量
      const [singleCount, multipleCount, judgmentCount, fillCount, fillMultiCount] = await Promise.all([
        Question.count({ where: { questionBankId: id, questionType: 'single' } }),
        Question.count({ where: { questionBankId: id, questionType: 'multiple' } }),
        Question.count({ where: { questionBankId: id, questionType: 'judgment' } }),
        Question.count({ where: { questionBankId: id, questionType: 'fill' } }),
        Question.count({ where: { questionBankId: id, questionType: 'fill_multi' } }),
      ]);

      const bankData = questionBank.toJSON();

      res.status(200).json({
        message: 'Question bank retrieved successfully',
        questionBank: {
          ...bankData,
          questionStats: {
            single: singleCount,
            multiple: multipleCount,
            judgment: judgmentCount,
            fill: fillCount,
            fill_multi: fillMultiCount,
            total: singleCount + multipleCount + judgmentCount + fillCount + fillMultiCount
          }
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get question bank', error: error.message });
    }
  }
  
  // 更新题库
  async updateQuestionBank(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { name } = req.body;
      
      // 查询题库
      const questionBank = await QuestionBank.findByPk(id);
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }
      
      const oldValue = questionBank.toJSON();

      // 更新题库
      await questionBank.update({ name });

      await logDataModification(
        req,
        'QUESTION_BANK_UPDATE',
        'QUESTION_BANK',
        questionBank.id,
        questionBank.name,
        {
          oldValue,
          newValue: questionBank.toJSON(),
        }
      );

      res.status(200).json({
        message: 'Question bank updated successfully',
        questionBank
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Question bank update failed', error: error.message });
    }
  }
  
  // 删除题库
  async deleteQuestionBank(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      
      // 查询题库
      const questionBank = await QuestionBank.findByPk(id);
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }
      
      const oldValue = questionBank.toJSON();

      // 删除关联的题目
      await Question.destroy({ where: { questionBankId: id } });

      // 删除题库
      await questionBank.destroy();

      await logDataModification(
        req,
        'QUESTION_BANK_DELETE',
        'QUESTION_BANK',
        id,
        oldValue.name,
        {
          oldValue,
        }
      );

      res.status(200).json({ message: 'Question bank deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete question bank', error: error.message });
    }
  }
  
  // 从题库获取题目列表
  async getQuestionsByBankId(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { questionType } = req.query;
      
      // 查询条件
      const whereClause: any = { questionBankId: id };
      if (questionType) {
        // 将前端类型映射到数据库类型（支持前后端两种命名风格）
        const typeMap: Record<string, string> = {
          'single': 'single',
          'single_choice': 'single',
          'judgment': 'judgment',
          'true_false': 'judgment',
          'fill': 'fill',
          'fill_in_the_blank_single': 'fill',
          'multiple': 'multiple',
          'multiple_choice': 'multiple',
          'fill_multi': 'fill_multi',
          'fill_in_the_blank_multi': 'fill_multi'
        };
        whereClause.questionType = typeMap[questionType as string] || questionType;
      }
      
      // 查询题目
      const questions = await Question.findAll({
        where: whereClause,
        order: [['createdAt', 'DESC']]
      });
      
      // 格式化题目
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent,
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          score: questionData.score,
          difficulty: questionData.difficulty,
          analysis: questionData.analysis
        };
      });

      res.status(200).json({
        message: 'Questions retrieved successfully', 
        questions: formattedQuestions 
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get questions', error: error.message });
    }
  }
  
  // 向题库添加题目
  async addQuestionToBank(req: AuthRequest, res: Response) {
    try {
      const { bankId } = req.params;
      const { questions } = req.body;
      
      // 验证参数
      if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({ message: 'Questions array is required' });
      }
      
      // 查询题库
      const questionBank = await QuestionBank.findByPk(bankId);
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }
      
      // 添加题目
      const questionsWithBankId = questions.map((q: any) => ({
        questionBankId: bankId,
        questionContent: q.text,
        questionType: toBackendType(q.type),
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        score: q.score || 10,
        difficulty: q.difficulty || 'medium',
        analysis: q.analysis || ''
      }));
      
      const createdQuestions = await Question.bulkCreate(questionsWithBankId);

      await logDataModification(
        req,
        'QUESTION_CREATE',
        'QUESTION',
        bankId,
        `批量添加${createdQuestions.length}道题目`,
        {
          newValue: {
            bankId,
            count: createdQuestions.length,
            questions: createdQuestions.map(q => q.id)
          },
        }
      );

      res.status(201).json({ message: 'Questions added to bank successfully' });
    } catch (error: any) {
      res.status(400).json({ message: 'Failed to add questions to bank', error: error.message });
    }
  }
  
  // 从题库删除题目
  async removeQuestionFromBank(req: AuthRequest, res: Response) {
    try {
      const { bankId, questionId } = req.params;
      
      // 查询题目（用于日志记录）
      const question = await Question.findOne({
        where: {
          id: questionId,
          questionBankId: bankId
        }
      });

      if (!question) {
        return res.status(404).json({ message: 'Question not found in this bank' });
      }

      const oldValue = question.toJSON();

      // 删除题目
      await question.destroy();

      await logDataModification(
        req,
        'QUESTION_DELETE',
        'QUESTION',
        questionId,
        oldValue.questionContent?.substring(0, 50) || 'Unknown',
        {
          oldValue,
        }
      );

      res.status(200).json({ message: 'Question removed from bank successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to remove question from bank', error: error.message });
    }
  }

  // 更新题库中的题目
  async updateQuestionInBank(req: AuthRequest, res: Response) {
    try {
      const { bankId, questionId } = req.params;
      const { text, type, options, correctAnswer, analysis, score, difficulty } = req.body;
      
      // 查询题目
      const question = await Question.findOne({
        where: { 
          id: questionId, 
          questionBankId: bankId 
        }
      });
      
      if (!question) {
        return res.status(404).json({ message: 'Question not found in this bank' });
      }

      const oldValue = question.toJSON();

      // 更新题目数据
      const updateData: any = {};
      if (text !== undefined) updateData.questionContent = text;
      if (type !== undefined) {
        updateData.questionType = toBackendType(type);
      }
      if (options !== undefined) updateData.options = options;
      if (correctAnswer !== undefined) updateData.correctAnswer = correctAnswer;
      if (analysis !== undefined) updateData.analysis = analysis;
      if (score !== undefined) updateData.score = score;
      if (difficulty !== undefined) updateData.difficulty = difficulty;

      await question.update(updateData);

      await logDataModification(
        req,
        'QUESTION_UPDATE',
        'QUESTION',
        questionId,
        question.questionContent?.substring(0, 50) || 'Unknown',
        {
          oldValue,
          newValue: question.toJSON(),
        }
      );

      res.status(200).json({
        message: 'Question updated successfully',
        question: {
          id: question.id,
          text: question.questionContent,
          type: toFrontendType(question.questionType),
          options: question.options,
          correctAnswer: question.correctAnswer,
          analysis: question.analysis,
          score: question.score,
          difficulty: question.difficulty
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to update question', error: error.message });
    }
  }
  
  // AI智能生成题目并保存到题库
  async generateQuestionsForBank(req: AuthRequest, res: Response) {
    try {
      const { bankId } = req.params;
      const {
        countChoice = 0,
        countMultipleChoice = 0,
        countTrueFalse = 0,
        countFillInBlank = 0,
        countFillInBlankMulti = 0
      } = req.body;

      // 验证参数
      if (countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti === 0) {
        return res.status(400).json({ message: 'At least one question count must be greater than 0' });
      }
      
      // 查询题库
      const questionBank = await QuestionBank.findByPk(bankId);
      
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }
      
      // 查询关联的课程
      const course = await Course.findByPk(questionBank.courseId);
      if (!course || !course.ksFolderId) {
        return res.status(400).json({ message: 'Course does not have an associated KnowledgeStack folder' });
      }
      
      console.log('=== AI智能出题 - 开始获取知识库内容 ===');
      console.log(`课程ID: ${course.id}`);
      console.log(`课程名称: ${course.title}`);
      console.log(`课程KS文件夹ID: ${course.ksFolderId}`);

      // 获取课程标题，支持 Sequelize 模型实例和普通对象
      const courseTitle = course.get ? course.get('title') : course.title;
      console.log(`课程标题(提取): ${courseTitle}`);

      // 步骤1: 获取课程文件夹下的文档列表
      console.log('\n步骤1: 获取课程文件夹内容...');
      // 传递 courseTitle 作为 folderName 以优化文件夹查找
      const folderContents = await knowledgeStackService.listFolderContents(course.ksFolderId, undefined, courseTitle);
      console.log(`文件夹内容:`, JSON.stringify(folderContents, null, 2));
      
      // 过滤出文档类型的内容
      const documents = folderContents.items?.filter((item: any) => item.part_type === 'DOCUMENT') || [];
      console.log(`找到 ${documents.length} 个文档`);
      
      if (documents.length === 0) {
        console.warn('课程文件夹中没有找到文档');
        return res.status(400).json({ 
          message: 'Course folder does not contain any documents',
          debug: { folderContents }
        });
      }
      
      // 步骤2: 检查每个文档的状态
      console.log('\n步骤2: 检查文档状态...');
      for (const doc of documents) {
        console.log(`  文档: ${doc.name}`);
        console.log(`    - ID: ${doc.id}`);
        console.log(`    - Path Part ID: ${doc.path_part_id}`);
        console.log(`    - 状态: ${doc.status || 'N/A'}`);
        console.log(`    - 版本: ${doc.version || 'N/A'}`);
      }
      
      // 步骤3: 获取文档的所有 chunks
      console.log(`\n步骤3: 获取文档的所有 chunks...`);
      let allChunks: any[] = [];

      // 并行获取每个文档的 chunks（KS 只读接口，互不依赖）
      const chunkResults = await Promise.all(
        documents.map(async (doc: any) => {
          try {
            console.log(`  获取文档 "${doc.name}" 的 chunks...`);
            const docChunks = await knowledgeStackService.getAllChunksForDocument(doc.id);
            console.log(`    ✅ 获取到 ${docChunks.length} 个 chunks`);
            return docChunks;
          } catch (error: any) {
            console.error(`    ❌ 获取文档 "${doc.name}" 的 chunks 失败:`, error.message);
            return [];
          }
        })
      );
      allChunks = chunkResults.flat();

      console.log(`\n总共获取到 ${allChunks.length} 个 chunks`);

      // 步骤4: 处理和过滤 chunks
      console.log('\n步骤4: 处理和过滤 chunks...');

      // 只保留 TEXT 和 TABLE 类型的 chunks
      const validChunks = allChunks.filter((chunk: any) => {
        const hasContent = chunk.content && chunk.content.trim().length > 0;
        const isValidType = chunk.chunk_type === 'TEXT' || chunk.chunk_type === 'TABLE';
        return hasContent && isValidType;
      });

      console.log(`有效 chunks 数量: ${validChunks.length}`);

      // 打印前几个chunks的详细信息用于调试
      if (validChunks.length > 0) {
        console.log('\n前3个有效 chunks 详情:');
        validChunks.slice(0, 3).forEach((chunk: any, index: number) => {
          console.log(`  Chunk ${index + 1}:`);
          console.log(`    - Type: ${chunk.chunk_type}`);
          console.log(`    - Content Preview: ${chunk.content?.substring(0, 100)}...`);
        });
      }

      let knowledgeContent = '';
      if (validChunks.length > 0) {
        // 处理有效块
        const processedChunks = validChunks.map((chunk: any) => {
          let content = '';
          if (chunk.chunk_type === 'TEXT') {
            content = chunk.content;
          } else if (chunk.chunk_type === 'TABLE') {
            content = `[TABLE_START]\n${chunk.content}\n[TABLE_END]`;
          }
          return content;
        });

        knowledgeContent = processedChunks.join('\n\n');
        console.log(`\n知识内容总长度: ${knowledgeContent.length} 字符`);
      } else {
        console.warn('No valid TEXT or TABLE chunks found in KnowledgeStack, using fallback content');
        knowledgeContent = '请根据通用知识生成题目';
      }
      
      // 步骤5: 生成题目
      console.log('\n步骤5: 生成题目...');
      const allGeneratedQuestions: any[] = [];
      
      // 生成单选题
      if (countChoice > 0) {
        console.log(`  生成 ${countChoice} 道单选题...`);
        const singleChoicePrompt = llmService.generatePrompt(
          [{ content: knowledgeContent }], 
          'single_choice', 
          countChoice
        );
        const singleChoiceQuestions = await llmService.generateQuestions(
          singleChoicePrompt, 
          'single_choice', 
          countChoice
        );
        console.log(`  ✅ 生成 ${singleChoiceQuestions.length} 道单选题`);
        allGeneratedQuestions.push(...singleChoiceQuestions);
      }
      
      // 生成多选题
      if (countMultipleChoice > 0) {
        console.log(`  生成 ${countMultipleChoice} 道多选题...`);
        const multipleChoicePrompt = llmService.generatePrompt(
          [{ content: knowledgeContent }],
          'multiple_choice',
          countMultipleChoice
        );
        const multipleChoiceQuestions = await llmService.generateQuestions(
          multipleChoicePrompt,
          'multiple_choice',
          countMultipleChoice
        );
        console.log(`  ✅ 生成 ${multipleChoiceQuestions.length} 道多选题`);
        allGeneratedQuestions.push(...multipleChoiceQuestions);
      }

      // 生成判断题
      if (countTrueFalse > 0) {
        console.log(`  生成 ${countTrueFalse} 道判断题...`);
        const trueFalsePrompt = llmService.generatePrompt(
          [{ content: knowledgeContent }],
          'true_false',
          countTrueFalse
        );
        const trueFalseQuestions = await llmService.generateQuestions(
          trueFalsePrompt,
          'true_false',
          countTrueFalse
        );
        console.log(`  ✅ 生成 ${trueFalseQuestions.length} 道判断题`);
        allGeneratedQuestions.push(...trueFalseQuestions);
      }

      // 生成单空填空题
      if (countFillInBlank > 0) {
        console.log(`  生成 ${countFillInBlank} 道单空填空题...`);
        const fillInBlankPrompt = llmService.generatePrompt(
          [{ content: knowledgeContent }],
          'fill_in_the_blank',
          countFillInBlank
        );
        const fillInBlankQuestions = await llmService.generateQuestions(
          fillInBlankPrompt,
          'fill_in_the_blank',
          countFillInBlank
        );
        console.log(`  ✅ 生成 ${fillInBlankQuestions.length} 道单空填空题`);
        allGeneratedQuestions.push(...fillInBlankQuestions);
      }

      // 生成多空填空题
      if (countFillInBlankMulti > 0) {
        console.log(`  生成 ${countFillInBlankMulti} 道多空填空题...`);
        const fillInBlankMultiPrompt = llmService.generatePrompt(
          [{ content: knowledgeContent }],
          'fill_in_the_blank_multi',
          countFillInBlankMulti
        );
        const fillInBlankMultiQuestions = await llmService.generateQuestions(
          fillInBlankMultiPrompt,
          'fill_in_the_blank_multi',
          countFillInBlankMulti
        );
        console.log(`  ✅ 生成 ${fillInBlankMultiQuestions.length} 道多空填空题`);
        allGeneratedQuestions.push(...fillInBlankMultiQuestions);
      }
      
      console.log(`\n=== AI智能出题完成，共生成 ${allGeneratedQuestions.length} 道题目 ===`);
      
      // 格式化题目
      const formattedQuestions = allGeneratedQuestions.map(q => ({
        text: q.text,
        type: q.type,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        score: 10,
        difficulty: 'medium',
        analysis: q.explanation || ''
      }));
      
      res.status(200).json({ 
        message: 'Questions generated successfully', 
        questions: formattedQuestions,
        debug: {
          documentsFound: documents.length,
          chunksFound: allChunks.length,
          validChunks: validChunks.length,
          knowledgeContentLength: knowledgeContent.length
        }
      });
    } catch (error: any) {
      console.error('Error generating questions:', error);
      res.status(400).json({ message: 'Failed to generate questions', error: error.message });
    }
  }
  
  // 保存AI生成的题目到题库
  async saveGeneratedQuestionsToBank(req: AuthRequest, res: Response) {
    try {
      const { bankId } = req.params;
      const { questions } = req.body;
      
      // 验证参数
      if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({ message: 'Questions array is required' });
      }
      
      // 查询题库
      const questionBank = await QuestionBank.findByPk(bankId);
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }
      
      // 保存题目到题库
      const questionsToSave = questions.map((q: any) => ({
        questionBankId: bankId,
        questionContent: q.text,
        questionType: toBackendType(q.type),
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        score: q.score || 10,
        difficulty: q.difficulty || 'medium',
        analysis: q.analysis || ''
      }));
      
      const savedQuestions = await Question.bulkCreate(questionsToSave);

      await logDataModification(
        req,
        'QUESTION_CREATE',
        'QUESTION',
        bankId,
        `AI生成并保存${savedQuestions.length}道题目`,
        {
          newValue: {
            bankId,
            count: savedQuestions.length,
            source: 'AI_GENERATED',
            questions: savedQuestions.map(q => q.id)
          },
        }
      );

      res.status(201).json({
        message: 'Questions saved to bank successfully',
        savedCount: questions.length
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Failed to save questions to bank', error: error.message });
    }
  }
  
  // 从题库随机抽取题目
  async extractQuestionsFromBank(req: AuthRequest, res: Response) {
    try {
      const { bankId } = req.params;
      const {
        countSingle = 0,
        countMultiple = 0,
        countJudgment = 0,
        countFill = 0,
        countFillMulti = 0
      } = req.body;

      // 验证参数
      if (countSingle + countMultiple + countJudgment + countFill + countFillMulti === 0) {
        return res.status(400).json({ message: 'At least one question count must be greater than 0' });
      }

      // 查询题库
      const questionBank = await QuestionBank.findByPk(bankId);
      if (!questionBank) {
        return res.status(404).json({ message: 'Question bank not found' });
      }

      // 统计题库中各类型题目的实际可用数量
      const [
        availableSingleCount,
        availableMultipleCount,
        availableJudgmentCount,
        availableFillCount,
        availableFillMultiCount
      ] = await Promise.all([
        Question.count({ where: { questionBankId: bankId, questionType: 'single' } }),
        Question.count({ where: { questionBankId: bankId, questionType: 'multiple' } }),
        Question.count({ where: { questionBankId: bankId, questionType: 'judgment' } }),
        Question.count({ where: { questionBankId: bankId, questionType: 'fill' } }),
        Question.count({ where: { questionBankId: bankId, questionType: 'fill_multi' } }),
      ]);

      // 计算实际要抽取的数量（取请求数量和可用数量的较小值）
      const actualCountSingle = Math.min(countSingle, availableSingleCount);
      const actualCountMultiple = Math.min(countMultiple, availableMultipleCount);
      const actualCountJudgment = Math.min(countJudgment, availableJudgmentCount);
      const actualCountFill = Math.min(countFill, availableFillCount);
      const actualCountFillMulti = Math.min(countFillMulti, availableFillMultiCount);

      // 抽取不同类型的题目
      const extractedQuestions: any[] = [];

      // 抽取单选题
      if (actualCountSingle > 0) {
        const singleQuestions = await Question.findAll({
          where: { questionBankId: bankId, questionType: 'single' },
          order: [fn('RANDOM')],
          limit: actualCountSingle
        });
        extractedQuestions.push(...singleQuestions);
      }

      // 抽取多选题
      if (actualCountMultiple > 0) {
        const multipleQuestions = await Question.findAll({
          where: { questionBankId: bankId, questionType: 'multiple' },
          order: [fn('RANDOM')],
          limit: actualCountMultiple
        });
        extractedQuestions.push(...multipleQuestions);
      }

      // 抽取判断题
      if (actualCountJudgment > 0) {
        const judgmentQuestions = await Question.findAll({
          where: { questionBankId: bankId, questionType: 'judgment' },
          order: [fn('RANDOM')],
          limit: actualCountJudgment
        });
        extractedQuestions.push(...judgmentQuestions);
      }

      // 抽取单空填空题
      if (actualCountFill > 0) {
        const fillQuestions = await Question.findAll({
          where: { questionBankId: bankId, questionType: 'fill' },
          order: [fn('RANDOM')],
          limit: actualCountFill
        });
        extractedQuestions.push(...fillQuestions);
      }

      // 抽取多空填空题
      if (actualCountFillMulti > 0) {
        const fillMultiQuestions = await Question.findAll({
          where: { questionBankId: bankId, questionType: 'fill_multi' },
          order: [fn('RANDOM')],
          limit: actualCountFillMulti
        });
        extractedQuestions.push(...fillMultiQuestions);
      }

      // 格式化题目
      const formattedQuestions = extractedQuestions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent,
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          score: questionData.score,
          difficulty: questionData.difficulty,
          analysis: questionData.analysis
        };
      });

      res.status(200).json({
        message: 'Questions extracted successfully', 
        questions: formattedQuestions,
        extractedCounts: {
          single: extractedQuestions.filter(q => q.questionType === 'single').length,
          multiple: extractedQuestions.filter(q => q.questionType === 'multiple').length,
          judgment: extractedQuestions.filter(q => q.questionType === 'judgment').length,
          fill: extractedQuestions.filter(q => q.questionType === 'fill').length,
          fill_multi: extractedQuestions.filter(q => q.questionType === 'fill_multi').length
        },
        availableCounts: {
          single: availableSingleCount,
          multiple: availableMultipleCount,
          judgment: availableJudgmentCount,
          fill: availableFillCount,
          fill_multi: availableFillMultiCount
        }
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Failed to extract questions', error: error.message });
    }
  }
}

export default new QuestionBankController();