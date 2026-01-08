import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Exam from '../models/Exam';
import Question from '../models/Question';
import ExamResult from '../models/ExamResult';
import User from '../models/User';
import Notification from '../models/Notification';
import notificationService from '../services/NotificationService';

interface AuthRequest extends Request {
  user?: any;
}

/**
 * Helper function to parse a date string as Beijing time (UTC+8)
 * @param dateString Date string in format 'YYYY-MM-DD HH:mm' or 'YYYY-MM-DDTHH:mm'
 * @returns Date object in correct timezone
 */
const parseBeijingTime = (dateString: string | Date): Date => {
  if (dateString instanceof Date) {
    return dateString;
  }
  
  // Normalize the date string to use space as separator
  const normalizedDate = dateString.replace('T', ' ');
  const [datePart, timePart] = normalizedDate.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours, minutes] = timePart.split(':').map(Number);
  
  // Create date with Beijing time (UTC+8)
  return new Date(Date.UTC(year, month - 1, day, hours - 8, minutes));
}

export class ExamController {
  async createExam(req: AuthRequest, res: Response) {
    try {
      // Log request details
      console.log('ExamController.createExam - Request received:', {
        body: req.body,
        user: req.user,
        headers: req.headers,
        method: req.method
      });
      
      const { questions, department, ...examData } = req.body;
      
      // 1. Validate required fields
      const requiredFields = ['title', 'courseId', 'durationMinutes', 'allowedAttempts', 'deadline', 'passingScore'];
      const missingFields = requiredFields.filter(field => !examData[field]);
      
      if (missingFields.length > 0) {
        const errorMessage = `Missing required fields: ${missingFields.join(', ')}`;
        console.error('ExamController.createExam - Validation error:', errorMessage);
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }
      
      // 2. Validate field types and values
      if (typeof examData.durationMinutes !== 'number' || examData.durationMinutes <= 0) {
        const errorMessage = 'durationMinutes must be a positive number';
        console.error('ExamController.createExam - Validation error:', errorMessage);
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }
      
      if (typeof examData.allowedAttempts !== 'number' || examData.allowedAttempts <= 0) {
        const errorMessage = 'allowedAttempts must be a positive number';
        console.error('ExamController.createExam - Validation error:', errorMessage);
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }
      
      if (typeof examData.passingScore !== 'number' || examData.passingScore < 0 || examData.passingScore > 100) {
        const errorMessage = 'passingScore must be a number between 0 and 100';
        console.error('ExamController.createExam - Validation error:', errorMessage);
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }
      
      if (typeof examData.deadline !== 'string' && !(examData.deadline instanceof Date)) {
        const errorMessage = 'deadline must be a string or Date object';
        console.error('ExamController.createExam - Validation error:', errorMessage);
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }
      
      // 3. Process exam data
      const processedExamData = {
        ...examData,
        deadline: parseBeijingTime(examData.deadline),
        dateCompleted: examData.dateCompleted ? parseBeijingTime(examData.dateCompleted) : null,
        totalQuestions: questions ? questions.length : 0,
        status: examData.status || 'draft',
        userId: req.user?.id || null,
        attemptsUsed: examData.attemptsUsed || 0,
        isDeleted: examData.isDeleted || false,
        // Temporarily removed department field until it's properly added to the database
      };
      
      console.log('ExamController.createExam - Processed exam data:', processedExamData);
      
      // 4. Create exam
      const exam = await Exam.create(processedExamData);
      
      console.log('ExamController.createExam - Exam created:', exam.id);
      
      // 5. Create questions if provided
        if (questions && questions.length > 0) {
          console.log('ExamController.createExam - Creating questions:', questions.length);
          const questionsWithExamId = questions.map((q: any) => ({
            examId: exam.id,
            questionContent: q.text,
            questionType: q.type === 'single_choice' ? 'single' : q.type === 'true_false' ? 'judgment' : 'fill',
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            score: q.score || 10,
            difficulty: q.difficulty || 'medium',
            analysis: q.analysis || ''
          }));
          await Question.bulkCreate(questionsWithExamId);
          console.log('ExamController.createExam - Questions created successfully');
        }
      
      // 6. Return response
      const createdExam = await Exam.findByPk(exam.id, {
        attributes: {
          exclude: ['department']
        }
      });
      const createdQuestions = await Question.findAll({ where: { examId: exam.id } });
      
      // Format questions to match front-end expected structure
      const formattedCreatedQuestions = createdQuestions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent, // Map to front-end expected field name
          type: questionData.questionType === 'single' ? 'single_choice' : 
                questionData.questionType === 'judgment' ? 'true_false' : 
                questionData.questionType === 'fill' ? 'fill_in_the_blank' : 
                questionData.questionType === 'multiple' ? 'multiple_choice' : 
                questionData.questionType,
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer
        };
      });
      
      console.log('ExamController.createExam - Response:', {
        message: 'Exam created successfully',
        examId: exam.id,
        questionCount: createdQuestions.length
      });
      
      // Send notification to users about new exam using NotificationService
      try {
        await notificationService.sendNewExamNotification(exam.id);
      } catch (notificationError) {
        console.error('Error sending exam notifications:', notificationError);
        // Continue execution even if notification fails
      }
      
      res.status(201).json({ 
        message: 'Exam created successfully', 
        exam: {
          ...createdExam?.toJSON(),
          questions: formattedCreatedQuestions
        } 
      });
    } catch (error: any) {
      console.error('ExamController.createExam - Error:', {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
      
      // Provide more specific error messages for common database errors
      if (error.name === 'SequelizeValidationError' || error.name === 'SequelizeUniqueConstraintError') {
        const validationErrors = error.errors.map((err: any) => err.message).join(', ');
        return res.status(400).json({ message: `Validation error: ${validationErrors}`, error: validationErrors, details: error.errors });
      }
      
      if (error.name === 'SequelizeForeignKeyConstraintError') {
        return res.status(400).json({ message: 'Foreign key constraint error. Please check the courseId and userId values.', error: error.message });
      }
      
      res.status(400).json({ message: 'Exam creation failed', error: error.message, stack: process.env.NODE_ENV === 'development' ? error.stack : undefined });
    }
  }

  async getAllExams(req: AuthRequest, res: Response) {
    try {
      const { courseId, status, page, limit } = req.query;
      const currentUserId = req.user?.id;
      
      // Get pagination parameters
      const pageNum = parseInt(page as string) || 1;
      const limitNum = parseInt(limit as string) || 10;
      const offset = (pageNum - 1) * limitNum;
      
      // Check if user is admin to determine if they can see correct answers
      const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'ENTERPRISE_ADMIN';
      
      // Build base query for exams
      const baseExamQuery: any = {
        isDeleted: false
      };
      
      if (courseId) baseExamQuery.courseId = courseId;
      if (status) baseExamQuery.status = status;
      
      // Get total count of exams
      const total = await Exam.count({
        where: baseExamQuery
      });
      
      // Get paginated exams (admins see all, regular users see all exams)
      // Note: We don't filter by userId here because all users should be able to access all exams
      const exams = await Exam.findAll({
        where: baseExamQuery,
        offset,
        limit: limitNum
      });
      
      // Get exam results for the current user
      const examResults = currentUserId ? await ExamResult.findAll({
        where: {
          userId: currentUserId
        }
      }) : [];
      
      // Create a map of examId to examResult for quick lookup
      const examResultMap = new Map<string, typeof examResults[0]>();
      examResults.forEach(result => {
        examResultMap.set(result.examId, result);
      });
      
      // Get questions for each exam and format them
      const examsWithDetails = await Promise.all(
        exams.map(async (exam) => {
          const questions = await Question.findAll({ where: { examId: exam.id } });
          
          // Format questions based on user role
          const formattedQuestions = questions.map(question => {
            const questionData = question.toJSON();
            const formattedQuestion = {
              id: questionData.id,
              text: questionData.questionContent, // Map to front-end expected field name
              type: questionData.questionType === 'single' ? 'single_choice' : 
                    questionData.questionType === 'judgment' ? 'true_false' : 
                    questionData.questionType === 'fill' ? 'fill_in_the_blank' : 
                    questionData.questionType === 'multiple' ? 'multiple_choice' : 
                    questionData.questionType,
              options: questionData.options || [],
              // Only include correctAnswer for admins
              ...(isAdmin && { correctAnswer: questionData.correctAnswer })
            };
            return formattedQuestion;
          });
          
          // Calculate exam status based on deadline
          const now = new Date();
          // Ensure deadline is a Date object
          const deadline = typeof exam.deadline === 'string' 
            ? new Date(exam.deadline) 
            : exam.deadline;
          
          const examStatus = now > deadline ? '已结束' : '进行中';
          const derivedStatus = now <= deadline ? 'In Progress' : 'Closed';
          
          // Get the user's exam result if it exists
          const examResult = examResultMap.get(exam.id);
          
          // Determine if the exam should be in pending or history list
          let listType: 'pending' | 'history' = 'pending';
          let userStatus = examResult?.isPassed ? 'completed' : 'pending';
          
          if (examResult) {
            const isPassed = examResult.isPassed;
            const attemptsExhausted = examResult.attemptNumber >= exam.allowedAttempts;
            
            // Move to history list if passed or attempts exhausted
            if (isPassed || attemptsExhausted) {
              listType = 'history';
            }
            
            // Update status for pending exams
            if (listType === 'pending') {
              userStatus = 'pending'; // 复习/重考状态
            }
          }
          
          return { 
            ...exam.toJSON(), 
            questions: formattedQuestions,
            examStatus, // Add status based on deadline (Chinese for backward compatibility)
            derivedStatus, // Add status based on deadline (English as requested)
            attemptsUsed: examResult?.attemptNumber || 0,
            remainingAttempts: exam.allowedAttempts - (examResult?.attemptNumber || 0),
            userStatus,
            listType,
            passed: examResult?.isPassed || null,
            score: examResult?.score || null,
            dateCompleted: null // Use null since we don't have this field in the schema
          };
        })
      );
      
      // Separate exams into pending and history lists
      const pendingExams = examsWithDetails.filter(exam => exam.listType === 'pending');
      const historyExams = examsWithDetails.filter(exam => exam.listType === 'history');
      
      // Return both lists in the response with pagination info
      res.status(200).json({
        pendingExams,
        historyExams,
        total,
        page: pageNum,
        limit: limitNum
      });
    } catch (error: any) {
      console.error('Error in getAllExams:', error);
      res.status(500).json({ message: 'Failed to get exams', error: error.message });
    }
  }

  async getExamById(req: AuthRequest, res: Response) {
    try {
      // 移除 userId 过滤，考试模板对所有用户可见
      const exam = await Exam.findOne({
        where: { id: req.params.id },
        attributes: {
          exclude: ['department'] // Exclude department field from select clause
        }
      });
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Skip department permission check since we're excluding the field for now
      // We'll re-enable this once the department field is properly added to the database
      
      const questions = await Question.findAll({ where: { examId: exam.id } });
      
      // Format questions to match front-end expected structure
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent, // Map to front-end expected field name
          type: questionData.questionType === 'single' ? 'single_choice' : 
                questionData.questionType === 'judgment' ? 'true_false' : 
                questionData.questionType === 'fill' ? 'fill_in_the_blank' : 
                questionData.questionType === 'multiple' ? 'multiple_choice' : 
                questionData.questionType,
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer
        };
      });
      
      res.status(200).json({ ...exam.toJSON(), questions: formattedQuestions });
    } catch (error: any) {
      console.error('Error in getExamById:', error);
      res.status(500).json({ message: 'Failed to get exam', error: error.message });
    }
  }

  async updateExam(req: AuthRequest, res: Response) {
    try {
      // 移除 userId 过滤，考试模板对所有用户可见
      const exam = await Exam.findOne({
        where: { id: req.params.id }
      });
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      const { questions, department, ...examData } = req.body;
      
      // Convert date strings to Date objects if they're strings, using Beijing time
      const processedExamData = {
        ...examData,
        deadline: parseBeijingTime(examData.deadline),
        dateCompleted: examData.dateCompleted ? parseBeijingTime(examData.dateCompleted) : null
        // Temporarily removed department field until it's properly added to the database
      };
      
      await exam.update(processedExamData);
      
      // Always update questions if questions parameter is provided, even if it's an empty array
      if (questions !== undefined) {
        // Delete existing questions
        await Question.destroy({ where: { examId: exam.id } });
        
        // Create new questions if any
        if (questions.length > 0) {
          const questionsWithExamId = questions.map((q: any) => ({
            examId: exam.id,
            questionContent: q.text,
            questionType: q.type === 'single_choice' ? 'single' : q.type === 'true_false' ? 'judgment' : 'fill',
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            score: q.score || 10,
            difficulty: q.difficulty || 'medium',
            analysis: q.analysis || ''
          }));
          await Question.bulkCreate(questionsWithExamId);
        }
        
        // Update total questions count
        await exam.update({ totalQuestions: questions.length });
      }
      
      // Return the updated exam with questions, excluding department field
      const updatedExam = await Exam.findByPk(exam.id, {
        attributes: {
          exclude: ['department']
        }
      });
      const updatedQuestions = await Question.findAll({ where: { examId: exam.id } });
      
      // Format questions to match front-end expected structure
      const formattedUpdatedQuestions = updatedQuestions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent, // Map to front-end expected field name
          type: questionData.questionType === 'single' ? 'single_choice' : 
                questionData.questionType === 'judgment' ? 'true_false' : 
                questionData.questionType === 'fill' ? 'fill_in_the_blank' : 
                questionData.questionType === 'multiple' ? 'multiple_choice' : 
                questionData.questionType,
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer
        };
      });
      
      res.status(200).json({ 
        message: 'Exam updated successfully', 
        exam: {
          ...updatedExam?.toJSON(),
          questions: formattedUpdatedQuestions
        } 
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Exam update failed', error: error.message });
    }
  }

  async deleteExam(req: AuthRequest, res: Response) {
    try {
      // 移除 userId 过滤，考试模板对所有用户可见
      const exam = await Exam.findOne({
        where: { id: req.params.id }
      });
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      await Question.destroy({ where: { examId: exam.id } });
      await ExamResult.destroy({ where: { examId: exam.id } }); // 删除关联的考试结果
      await exam.destroy();
      
      res.status(200).json({ message: 'Exam deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete exam', error: error.message });
    }
  }

  async deleteExamByCourse(req: AuthRequest, res: Response) {
    try {
      const courseId = req.params.courseId;
      
      // Build where clause without userId filter
      const whereClause: any = {
        courseId
      };
      
      // Find all exams for this course
      const exams = await Exam.findAll({ 
        where: whereClause
      });
      
      // Delete all questions and exam results for these exams
      for (const exam of exams) {
        await Question.destroy({ where: { examId: exam.id } });
        await ExamResult.destroy({ where: { examId: exam.id } }); // 删除关联的考试结果
      }
      
      // Delete all exams for this course
      await Exam.destroy({ 
        where: whereClause
      });
      
      res.status(200).json({ message: 'Exams deleted successfully' });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to delete exams by course', error: error.message });
    }
  }

  async getExamsByCourse(req: AuthRequest, res: Response) {
    try {
      // Build where clause
      const whereClause: any = {
        courseId: req.params.courseId
      };
      // Only add userId to where clause if it exists
      if (req.user?.id) {
        whereClause.userId = req.user.id;
      }
      
      const exams = await Exam.findAll({ 
        where: whereClause,
        attributes: {
          exclude: ['department'] // Exclude department field from select clause
        }
      });
      res.status(200).json(exams);
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get exams by course', error: error.message });
    }
  }

  async submitExam(req: AuthRequest, res: Response) {
    try {
      // 1. 检查考试模板是否存在
      const exam = await Exam.findOne({
        where: { id: req.params.id }
      });
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      const { answers = {} } = req.body;
      const questions = await Question.findAll({ where: { examId: exam.id } });
      
      // 2. 计算成绩 - 未作答题目按0分处理
      let correctAnswers = 0;
      questions.forEach((question) => {
        // 获取用户答案，使用question.id作为键
        const userAnswer = answers[question.id];
        // 检查用户答案是否与正确答案匹配
        if (userAnswer === question.correctAnswer) {
          correctAnswers++;
        }
      });
      
      const score = (correctAnswers / questions.length) * 100;
      const passed = score >= exam.passingScore;
      
      // 3. 查找或创建用户的考试结果记录
      let examResult = await ExamResult.findOne({
        where: {
          examId: exam.id,
          userId: req.user?.id
        }
      });
      
      if (examResult) {
        // 更新现有记录，不重复增加考试次数（已在startExam或consumeExamAttempt中增加）
        await examResult.update({
          score,
          isPassed: passed,
          answers: answers // 保存用户的答案
        });
      } else {
        // 创建新记录，设置尝试次数为1（首次提交）
        examResult = await ExamResult.create({
          examId: exam.id,
          userId: req.user?.id,
          score,
          isPassed: passed,
          attemptNumber: 1,
          answers: answers // 保存用户的答案
        });
      }
      
      // 4. 返回考试结果，包含考试模板信息和剩余次数
      const remainingAttempts = Math.max(0, exam.allowedAttempts - examResult.attemptNumber);
      
      res.status(200).json({
        message: 'Exam submitted successfully',
        examResult: {
          ...examResult.toJSON(),
          exam: exam.toJSON(),
          remainingAttempts,
          allowedAttempts: exam.allowedAttempts
        },
        score,
        passed,
        correctAnswers,
        totalQuestions: questions.length
      });
    } catch (error: any) {
      console.error('Error in submitExam:', error);
      res.status(400).json({ message: 'Exam submission failed', error: error.message });
    }
  }

  async getExamResult(req: AuthRequest, res: Response) {
    try {
      // 获取用户的考试结果，而不是直接获取考试模板
      const examResult = await ExamResult.findOne({
        where: {
          examId: req.params.id,
          userId: req.user?.id
        }
      });
      
      if (!examResult) {
        return res.status(404).json({ message: 'Exam result not found' });
      }
      
      // 获取考试信息
      const exam = await Exam.findByPk(req.params.id, {
        attributes: {
          exclude: ['department']
        }
      });
      
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // 获取考试问题，包含正确答案
      const questions = await Question.findAll({ where: { examId: req.params.id } });
      
      // Format questions to match front-end expected structure
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent, // Map to front-end expected field name
          type: questionData.questionType === 'single' ? 'single_choice' : 
                questionData.questionType === 'judgment' ? 'true_false' : 
                questionData.questionType === 'fill' ? 'fill_in_the_blank' : 
                questionData.questionType === 'multiple' ? 'multiple_choice' : 
                questionData.questionType,
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer
        };
      });
      
      // 返回包含完整信息的考试结果，确保包含所有需要的字段
      res.status(200).json({
        ...examResult.toJSON(),
        exam: exam.toJSON(),
        questions: formattedQuestions,
        answers: examResult.answers || {}, // 确保返回用户的答案
        passed: examResult.isPassed,
        score: examResult.score,
        attemptNumber: examResult.attemptNumber,
        attemptsUsed: examResult.attemptNumber, // 添加已用次数字段
        dateCompleted: examResult.updatedAt // 添加完成时间字段
      });
    } catch (error: any) {
      console.error('Error in getExamResult:', error);
      res.status(400).json({ message: 'Failed to get exam result', error: error.message });
    }
  }

  async startExam(req: AuthRequest, res: Response) {
    try {
      // 1. 检查考试模板是否存在
      const exam = await Exam.findOne({
        where: { id: req.params.id }
      });
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // 检查考试是否已截止
      const now = new Date();
      if (now > exam.deadline) {
        return res.status(403).json({ message: 'Exam deadline has passed' });
      }
      
      // 检查是否要求完成课程学习
      if (exam.requireCourseCompletion) {
        // 引入 CourseProgress 模型
        const CourseProgress = require('../models/CourseProgress').default;
        
        // 检查学员的课程进度
        const courseProgress = await CourseProgress.findOne({
          where: {
            courseId: exam.courseId,
            userId: req.user?.id
          }
        });
        
        // 如果没有课程进度记录或进度状态不是已完成
        if (!courseProgress || courseProgress.status !== 'completed') {
          return res.status(403).json({
            message: '您需要先完成关联课程的学习（达到最低学习时长并使课程状态变为\'已完成\'）才能进入此考试',
            requireCourseCompletion: true,
            courseId: exam.courseId
          });
        }
      }
      
      // 2. 查找或创建用户的考试结果记录
      let examResult = await ExamResult.findOne({
        where: {
          examId: exam.id,
          userId: req.user?.id
        }
      });
      
      if (!examResult) {
        // 创建新记录，设置尝试次数为1（首次进入考试）
        examResult = await ExamResult.create({
          examId: exam.id,
          userId: req.user?.id,
          score: 0,
          totalScore: exam.totalQuestions * 10, // 假设每个问题10分
          isPassed: false,
          answers: {}, // 使用空对象代替null，避免数据库约束错误
          durationUsed: 0, // 设置默认值
          attemptNumber: 1
        });
      } else {
        // 增加考试次数
        await examResult.update({
          attemptNumber: examResult.attemptNumber + 1
        });
      }
      
      // 3. 获取考试题目
      const questions = await Question.findAll({ where: { examId: exam.id } });
      
      // 4. 格式化题目数据，使其与前端期望的结构一致
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        // 映射字段名和类型
        return {
          id: questionData.id,
          text: questionData.questionContent, // 后端字段名映射为前端期望的text
          type: questionData.questionType === 'single' ? 'single_choice' : 
                questionData.questionType === 'judgment' ? 'true_false' : 
                questionData.questionType === 'fill' ? 'fill_in_the_blank' :
                questionData.questionType === 'multiple' ? 'multiple_choice' :
                questionData.questionType, // 映射题目类型
          options: questionData.options || [], // 保持options字段不变
          correctAnswer: questionData.correctAnswer // 保持correctAnswer字段不变
        };
      });
      
      // 5. 返回完整的考试信息，包括考试模板和格式化后的题目
      // 计算剩余考试次数
      const remainingAttempts = Math.max(0, exam.allowedAttempts - examResult.attemptNumber);
      
      res.status(200).json({
        message: 'Exam started successfully',
        ...exam.toJSON(),
        questions: formattedQuestions,
        attemptsUsed: examResult.attemptNumber,
        remainingAttempts: remainingAttempts,
        allowedAttempts: exam.allowedAttempts,
        userStatus: examResult.isPassed ? 'completed' : 'pending'
      });
    } catch (error: any) {
      console.error('Error in startExam:', error);
      res.status(400).json({ message: 'Exam start failed', error: error.message });
    }
  }
  
  async generateExam(req: AuthRequest, res: Response) {
    try {
      // Mock exam generation for now
      res.status(200).json({
        message: 'Exam generated successfully',
        questions: [
          {
            text: 'What is AI?',
            type: 'single_choice',
            options: ['Artificial Intelligence', 'Automated Integration', 'Advanced Interface', 'None of the above'],
            correctAnswer: 'Artificial Intelligence'
          },
          {
            text: 'Python is a programming language.',
            type: 'true_false',
            options: ['正确', '错误'],
            correctAnswer: '正确'
          }
        ]
      });
    } catch (error: any) {
      res.status(400).json({ message: 'Exam generation failed', error: error.message });
    }
  }

  async getExamStatistics(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      
      // Mock statistics for now
      res.status(200).json({
        message: 'Exam statistics retrieved successfully',
        examId,
        totalParticipants: 100,
        averageScore: 75.5,
        passRate: 85,
        timeToComplete: 45,
        scoreDistribution: {
          '0-50': 10,
          '51-70': 25,
          '71-85': 40,
          '86-100': 25
        }
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get exam statistics', error: error.message });
    }
  }

  async getExamParticipants(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      
      // Get exam details
      const exam = await Exam.findByPk(examId, {
        attributes: {
          exclude: ['department']
        }
      });
      
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Get exam results for all participants
      const examResults = await ExamResult.findAll({
        where: {
          examId
        }
      });
      
      // Get all users with full information
      const allUsers = await User.findAll();
      
      // Create a map of user IDs to user details for quick lookup
      const usersMap = new Map<string, any>();
      allUsers.forEach(user => usersMap.set(user.id, user));
      
      // Format participants data
      const participants = examResults.map(result => {
        const user = usersMap.get(result.userId);
        return {
          userId: result.userId,
          name: user?.name || '未知用户',
          email: user?.email || '',
          department: user?.department || '未分配',
          avatar: user?.avatar || 'https://via.placeholder.com/150',
          score: result.score,
          status: result.isPassed ? 'completed' : 'failed',
          dateCompleted: result.updatedAt,
          attemptsUsed: result.attemptNumber
        };
      });
      
      res.status(200).json({
        message: 'Exam participants retrieved successfully',
        examId,
        participants
      });
    } catch (error: any) {
      res.status(500).json({ message: 'Failed to get exam participants', error: error.message });
    }
  }

  async getExamDashboard(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      
      // Get exam details
      const exam = await Exam.findByPk(examId, {
        attributes: {
          exclude: ['department']
        }
      });
      
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Get exam questions
      const questions = await Question.findAll({ where: { examId } });
      
      // Format questions to match front-end expected structure
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent, // Map to front-end expected field name
          type: questionData.questionType === 'single' ? 'single_choice' : 
                questionData.questionType === 'judgment' ? 'true_false' : 
                questionData.questionType === 'fill' ? 'fill_in_the_blank' : 
                questionData.questionType === 'multiple' ? 'multiple_choice' : 
                questionData.questionType,
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer
        };
      });
      
      // Get exam results for participants
      const completedResults = await ExamResult.findAll({
        where: {
          examId
        }
      });
      
      // Get user IDs from completed results
      const completedUserIds = completedResults.map(result => result.userId);
      
      // Get all users with full information
      const allUsers = await User.findAll();
      
      // Get users information for completed results
      const usersMap = new Map<string, any>();
      allUsers.forEach(user => usersMap.set(user.id, user));
      
      // Calculate involved participants (涉及人数): all users except inactive accounts and enterprise admins
      const involvedUsers = allUsers.filter(user => user.status === 'active' && user.role !== 'ENTERPRISE_ADMIN');
      const involvedCount = involvedUsers.length;
      
      // Calculate pending participants (users who haven't taken the exam)
      const pendingParticipants = involvedUsers
        .filter(user => !completedUserIds.includes(user.id))
        .map(user => ({
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userDepartment: user.department,
          userAvatar: user.avatar || 'https://via.placeholder.com/150'
        }));
      
      // Calculate completed count: users who have completed the exam (completed, failed, or used all attempts)
      const completedCount = completedResults.length;
      
      // Calculate average score
      const averageScore = completedResults.length > 0 
        ? completedResults.reduce((sum, result) => sum + result.score, 0) / completedResults.length 
        : 0;
      
      // Calculate pass count: users who passed the exam
      const passCount = completedResults.filter(result => result.isPassed).length;
      
      // Calculate pass rate: pass count / involved count
      const passRate = involvedCount > 0 ? (passCount / involvedCount) * 100 : 0;
      
      // Get statistics by department
      const departmentStats = completedResults.reduce((stats: any, result) => {
        const user = usersMap.get(result.userId);
        const dept = user?.department || '未分配';
        if (!stats[dept]) {
          stats[dept] = {
            count: 0,
            totalScore: 0,
            passCount: 0
          };
        }
        stats[dept].count += 1;
        stats[dept].totalScore += result.score;
        if (result.isPassed) {
          stats[dept].passCount += 1;
        }
        return stats;
      }, {});
      
      // Format department statistics
      const formattedDeptStats = Object.entries(departmentStats).map(([dept, data]: [string, any]) => ({
        department: dept,
        participantCount: data.count,
        averageScore: data.totalScore / data.count,
        passRate: (data.passCount / data.count) * 100
      }));
      
      // Ensure departmentStats is always an array, even when empty
      const safeDeptStats = formattedDeptStats || [];
      
      // Format completed participants
      const completedList = completedResults.map(result => {
        const user = usersMap.get(result.userId);
        return {
          id: result.id,
          userId: result.userId,
          userName: user?.name || '未知用户',
          userEmail: user?.email || '',
          userDepartment: user?.department || '未分配',
          userAvatar: user?.avatar || 'https://via.placeholder.com/150',
          score: result.score,
          passed: result.isPassed,
          status: result.isPassed ? '通过' : '未通过',
          attemptNumber: result.attemptNumber,
          attemptsUsed: result.attemptNumber, // 添加已用次数字段
          dateCompleted: result.updatedAt // 添加完成时间字段，使用前端期望的字段名
        };
      });
      
      // Return complete dashboard data with expected structure
      res.status(200).json({
        message: 'Exam dashboard retrieved successfully',
        exam_info: {
          ...exam.toJSON(),
          questions: formattedQuestions,
          status: new Date() > new Date(exam.deadline) ? '已结束' : '进行中'
        },
        participants: {
          completed_list: completedList,
          pending_list: pendingParticipants
        },
        statistics: {
          totalParticipants: involvedCount, // 涉及人数：所有活跃非企业管理员用户
          completed: completedCount, // 完成人数：已经完成考试的人数
          pending: pendingParticipants.length,
          averageScore: averageScore,
          passRate: passRate, // 通过率：通过人数 / 涉及人数
          departmentStats: safeDeptStats
        }
      });
    } catch (error: any) {
      console.error('Error in getExamDashboard:', error);
      res.status(500).json({ message: 'Failed to get exam dashboard', error: error.message });
    }
  }

  async resetExamAttempts(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.examId;
      const userId = req.params.userId;
      
      // Handle case where req.body might be undefined
      const { resetType = 'full', addCount = 1 } = req.body || {};
      
      // Find the exam result record
      const examResult = await ExamResult.findOne({
        where: {
          examId,
          userId
        }
      });
      
      if (!examResult) {
        // If no record exists, create a new one with 0 attempts used
        await ExamResult.create({
          examId,
          userId,
          score: 0,
          isPassed: false,
          attemptNumber: 0,
          answers: {}
        });
        
        return res.status(200).json({
          message: 'Exam attempts reset successfully',
          examId,
          userId,
          attemptNumber: 0
        });
      }
      
      // Calculate new attempts used based on reset type
      let newAttemptNumber = examResult.attemptNumber;
      
      if (resetType === 'full') {
        // Full reset: set attempts used to 0
        newAttemptNumber = 0;
      } else if (resetType === 'partial') {
        // Partial reset: add count (which means reducing used attempts by addCount)
        // Ensure we don't go below 0
        newAttemptNumber = Math.max(0, examResult.attemptNumber - addCount);
      }
      
      // Update the exam result record
      await examResult.update({
        attemptNumber: newAttemptNumber,
        isPassed: false,
        score: 0,
        answers: {}
      });
      
      // Send notification to the user about reset attempts
      try {
        const exam = await Exam.findByPk(examId);
        if (exam) {
          await Notification.create({
            userId,
            type: 'system',
            title: `考试次数已重置：${exam.title}`,
            content: `管理员已重置您在考试中的次数，您现在有 ${exam.allowedAttempts - newAttemptNumber} 次剩余机会。`,
            read: false,
            sender: '系统',
            avatar: 'https://picsum.photos/100/100?random=system'
          });
        }
      } catch (notificationError) {
        console.error('Error sending reset attempts notification:', notificationError);
        // Continue execution even if notification fails
      }
      
      res.status(200).json({
        message: 'Exam attempts reset successfully',
        examId,
        userId,
        attemptNumber: newAttemptNumber
      });
    } catch (error: any) {
      console.error('Error in resetExamAttempts:', error);
      res.status(500).json({ message: 'Failed to reset exam attempts', error: error.message });
    }
  }

  async extendExamDeadline(req: AuthRequest, res: Response) {
    try {
      // Check if user is admin
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        return res.status(403).json({ message: 'Permission denied' });
      }
      
      const examId = req.params.id;
      const { deadline } = req.body;
      
      // Validate input
      if (!deadline) {
        return res.status(400).json({ message: 'Missing deadline parameter' });
      }
      
      // Parse deadline as Beijing time (UTC+8)
      const [datePart, timePart] = deadline.split(' ');
      const [year, month, day] = datePart.split('-').map(Number);
      const [hours, minutes] = timePart.split(':').map(Number);
      // Create date with Beijing time (UTC+8)
      const newDeadline = new Date(Date.UTC(year, month - 1, day, hours - 8, minutes));
      // Verify the date is valid
      if (isNaN(newDeadline.getTime())) {
        return res.status(400).json({ message: 'Invalid deadline format' });
      }
      
      // Find the exam
      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Update the deadline
      await exam.update({
        deadline: newDeadline
      });
      
      res.status(200).json({ 
        message: 'Exam deadline extended successfully',
        examId,
        newDeadline
      });
    } catch (error: any) {
      console.error('Error in extendExamDeadline:', error);
      res.status(500).json({ message: 'Failed to extend exam deadline', error: error.message });
    }
  }

  async consumeExamAttempt(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Check if exam exists
      const exam = await Exam.findOne({
        where: { id: examId }
      });
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Get or create exam result record
      let examResult = await ExamResult.findOne({
        where: {
          examId,
          userId
        }
      });
      
      if (!examResult) {
        // Create new exam result if it doesn't exist
        examResult = await ExamResult.create({
          examId,
          userId,
          score: 0,
          totalScore: exam.totalQuestions * 10,
          isPassed: false,
          answers: {},
          durationUsed: 0,
          attemptNumber: 1 // First attempt
        });
      } else {
        // Increment attempt number for existing record
        await examResult.update({
          attemptNumber: examResult.attemptNumber + 1
        });
      }
      
      // Return updated exam result with remaining attempts
      const remainingAttempts = Math.max(0, exam.allowedAttempts - examResult.attemptNumber);
      
      res.status(200).json({
        message: 'Exam attempt consumed successfully',
        examId,
        userId,
        attemptNumber: examResult.attemptNumber,
        remainingAttempts,
        allowedAttempts: exam.allowedAttempts
      });
    } catch (error: any) {
      console.error('Error in consumeExamAttempt:', error);
      res.status(500).json({ message: 'Failed to consume exam attempt', error: error.message });
    }
  }
}