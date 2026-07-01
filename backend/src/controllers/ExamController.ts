import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Exam from '../models/Exam';
import Question from '../models/Question';
import ExamResult from '../models/ExamResult';
import User from '../models/User';
import Course from '../models/Course';
import Notification from '../models/Notification';
import DocumentTask from '../models/DocumentTask';
import ExamExempt from '../models/ExamExempt';
import notificationService from '../services/NotificationService';
import knowledgeStackService from '../services/KnowledgeStackService';
import llmService from '../services/LLMService';
import pointService from '../services/PointService';
import learningReportService from '../services/LearningReportService';
import fillBlankGradingService from '../services/FillBlankGradingService';
import { io } from '../app';
import sequelize from '../models/index';
import { logDataModification } from '../utils/systemLog';
import { toBackendType, toFrontendType } from '../utils/questionTypeMapping';

interface AuthRequest extends Request {
  user?: any;
}

/**
 * Helper function to parse a date string as Beijing time (UTC+8)
 * @param dateString Date string in format 'YYYY-MM-DD HH:mm' or 'YYYY-MM-DDTHH:mm'
 * @returns Date object in correct timezone, or undefined if input is invalid
 */
const parseBeijingTime = (dateString: string | Date | undefined): Date | undefined => {
  if (!dateString) {
    return undefined;
  }
  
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

      // Validate exam paper type
      if (examData.examPaperType && !['online', 'manual_upload'].includes(examData.examPaperType)) {
        const errorMessage = 'examPaperType must be "online" or "manual_upload"';
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }

      // Validate score release mode
      if (examData.scoreReleaseMode && !['immediate', 'manual_review'].includes(examData.scoreReleaseMode)) {
        const errorMessage = 'scoreReleaseMode must be "immediate" or "manual_review"';
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }

      // Check if manual upload requires pdfUrl
      if (examData.examPaperType === 'manual_upload' && !examData.pdfUrl) {
        const errorMessage = 'pdfUrl is required for manual_upload exam paper type';
        return res.status(400).json({ message: errorMessage, error: errorMessage });
      }

      // Check if questions contain short_answer, force manual_review
      const hasShortAnswer = questions?.some((q: any) => q.type === 'short_answer' || q.type === 'essay');
      if (hasShortAnswer) {
        examData.scoreReleaseMode = 'manual_review';
      }

      // 3. Process exam data
      const processedExamData = {
        ...examData,
        deadline: parseBeijingTime(examData.deadline),
        dateCompleted: examData.dateCompleted ? parseBeijingTime(examData.dateCompleted) : null,
        totalQuestions: questions ? questions.length : 0,
        // Set status to 'draft' if no questions are provided, otherwise use the provided status or 'draft'
        status: (questions && questions.length > 0) ? (examData.status || 'draft') : 'draft',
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
            questionType: toBackendType(q.type),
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
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          analysis: questionData.analysis || ''
        };
      });
      
      console.log('ExamController.createExam - Response:', {
        message: 'Exam created successfully',
        examId: exam.id,
        questionCount: createdQuestions.length
      });
      
      // Send notification to users about new exam using NotificationService only if exam is published (pending status)
      try {
        if (processedExamData.status === 'pending') {
          await notificationService.sendNewExamNotification(exam.id);
        }
      } catch (notificationError) {
        console.error('Error sending exam notifications:', notificationError);
        // Continue execution even if notification fails
      }

      await logDataModification(
        req,
        'EXAM_CREATE',
        'EXAM',
        exam.id,
        exam.title,
        {
          newValue: createdExam?.toJSON(),
        }
      );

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
        isDeleted: false,
        // Only return exams with at least one question
        totalQuestions: { [Op.gt]: 0 }
      };

      // Only filter out draft exams for non-admin users or when no specific status filter is applied
      // Admins can see all exams including drafts when viewing all exams
      if (!isAdmin || status) {
        baseExamQuery.status = status || { [Op.ne]: 'draft' };
      } else if (status) {
        baseExamQuery.status = status;
      }

      if (courseId) baseExamQuery.courseId = courseId;
      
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
              type: toFrontendType(questionData.questionType),
              options: questionData.options || [],
              // Only include correctAnswer and analysis for admins
              ...(isAdmin && { correctAnswer: questionData.correctAnswer }),
              analysis: questionData.analysis || ''
            };
            return formattedQuestion;
          });
          
          // Calculate exam status based on exam status and deadline
          const now = new Date();
          // Ensure deadline is a Date object
          const deadline = typeof exam.deadline === 'string'
            ? new Date(exam.deadline)
            : exam.deadline;

          // Check if exam is in draft status
          const isDraft = exam.status === 'draft';
          const examStatus = isDraft ? '草稿' : (now > deadline ? '已结束' : '进行中');
          const derivedStatus = isDraft ? 'Draft' : (now <= deadline ? 'In Progress' : 'Closed');
          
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
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          explanation: questionData.analysis || '',
          knowledgePoint: questionData.knowledgePoint || ''
        };
      });
      
      // Calculate exam status based on exam status and deadline
      const now = new Date();
      // Ensure deadline is a Date object
      const deadline = typeof exam.deadline === 'string'
        ? new Date(exam.deadline)
        : exam.deadline;

      // Check if exam is in draft status
      const isDraft = exam.status === 'draft';
      const examStatus = isDraft ? '草稿' : (now > deadline ? '已结束' : '进行中');
      const derivedStatus = isDraft ? 'Draft' : (now <= deadline ? 'In Progress' : 'Closed');

      res.status(200).json({
        ...exam.toJSON(),
        questions: formattedQuestions,
        examStatus, // Add status based on deadline (Chinese for backward compatibility)
        derivedStatus // Add status based on deadline (English as requested)
      });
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
      
      // Save original status before update
      const originalStatus = exam.status;
      
      const { questions, department, ...examData } = req.body;
      
      // Convert date strings to Date objects if they're strings, using Beijing time
      const processedExamData: any = {
        ...examData
        // Temporarily removed department field until it's properly added to the database
      };
      
      // Only parse deadline if it's provided in the update data
      if (examData.deadline !== undefined) {
        processedExamData.deadline = parseBeijingTime(examData.deadline);
      }
      
      // Only parse dateCompleted if it's provided in the update data
      if (examData.dateCompleted !== undefined) {
        processedExamData.dateCompleted = examData.dateCompleted ? parseBeijingTime(examData.dateCompleted) : null;
      }

      // Validate exam paper type
      if (examData.examPaperType && !['online', 'manual_upload'].includes(examData.examPaperType)) {
        return res.status(400).json({ message: 'examPaperType must be "online" or "manual_upload"' });
      }

      // Validate score release mode
      if (examData.scoreReleaseMode && !['immediate', 'manual_review'].includes(examData.scoreReleaseMode)) {
        return res.status(400).json({ message: 'scoreReleaseMode must be "immediate" or "manual_review"' });
      }

      // Check if manual upload requires pdfUrl
      if (examData.examPaperType === 'manual_upload' && !examData.pdfUrl) {
        return res.status(400).json({ message: 'pdfUrl is required for manual_upload exam paper type' });
      }

      // Check if questions contain short_answer, force manual_review
      const hasShortAnswer = questions?.some((q: any) => q.type === 'short_answer' || q.type === 'essay');
      if (hasShortAnswer) {
        processedExamData.scoreReleaseMode = 'manual_review';
      }

      await exam.update(processedExamData);
      
      // Check if status changed to pending from another status
      let statusChangedToPending = originalStatus !== 'pending' && processedExamData.status === 'pending';
      
      // Always update questions if questions parameter is provided, even if it's an empty array
      if (questions !== undefined) {
        // Delete existing questions
        await Question.destroy({ where: { examId: exam.id } });
        
        // Create new questions if any
        if (questions.length > 0) {
          const questionsWithExamId = questions.map((q: any) => ({
            examId: exam.id,
            questionContent: q.text,
            questionType: toBackendType(q.type),
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            score: q.score || 10,
            difficulty: q.difficulty || 'medium',
            analysis: q.explanation || '',
            knowledgePoint: q.knowledgePoint || ''
          }));
          await Question.bulkCreate(questionsWithExamId);
        }
        
        // Update exam with total questions count and appropriate status
        const newStatusAfterQuestionUpdate = questions.length > 0 ? exam.status : 'draft';
        await exam.update({
          totalQuestions: questions.length,
          // Set status to 'draft' if no questions, otherwise keep the existing status
          status: newStatusAfterQuestionUpdate
        });
        
        // Check if status changed to pending after question update
        if (originalStatus !== 'pending' && newStatusAfterQuestionUpdate === 'pending') {
          statusChangedToPending = true;
        }
      }
      
      // Send notification if exam status changed to pending
      if (statusChangedToPending) {
        try {
          await notificationService.sendNewExamNotification(exam.id);
        } catch (notificationError) {
          console.error('Error sending exam notifications:', notificationError);
          // Continue execution even if notification fails
        }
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
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          explanation: questionData.analysis || '',
          knowledgePoint: questionData.knowledgePoint || ''
        };
      });

      await logDataModification(
        req,
        'EXAM_UPDATE',
        'EXAM',
        exam.id,
        exam.title,
        {
          oldValue: { status: originalStatus },
          newValue: updatedExam?.toJSON(),
        }
      );

      // Log exam publish if status changed to published
      if (originalStatus !== 'published' && processedExamData.status === 'published') {
        await logDataModification(
          req,
          'EXAM_PUBLISH',
          'EXAM',
          exam.id,
          exam.title,
          {
            newValue: { status: 'published' },
          }
        );
      }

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

      const oldValue = exam.toJSON();

      await Question.destroy({ where: { examId: exam.id } });
      await ExamResult.destroy({ where: { examId: exam.id } }); // 删除关联的考试结果
      await exam.destroy();

      await logDataModification(
        req,
        'EXAM_DELETE',
        'EXAM',
        req.params.id,
        oldValue.title,
        {
          oldValue,
        }
      );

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
      
      const { answers = {}, durationUsed } = req.body;
      const questions = await Question.findAll({ where: { examId: exam.id } });
      
      // 2. 计算成绩 - 未作答题目按0分处理
      // 支持5种题型：单选、多选、判断、单空填空、多空填空
      let totalEarnedScore = 0;
      let totalMaxScore = 0;
      let correctAnswers = 0; // 答对题数（整题全对才计数，用于报告统计）

      const { parseCorrectAnswer } = require('../utils/questionTypeMapping');

      // 手动上传考卷使用字符串匹配判分（忽略大小写、空格、常见分隔符和标点）
      const normalizeAnswerForMatch = (answer: string): string => {
        return (answer || '')
          .toLowerCase()
          .replace(/[\s,;|/\\、，；｜／＼\-（）()\[\]]+/g, '')
          .replace(/[.!?。！？]/g, '')
          .trim();
      };

      for (const question of questions) {
        const userAnswer = answers[question.id];
        const maxScore = question.score || 10;
        totalMaxScore += maxScore;

        let earnedScore = 0;
        let isFullyCorrect = false;

        if (exam.examPaperType === 'manual_upload') {
          if (question.questionType === 'essay') {
            // 简答题保留人工审核
            earnedScore = 0;
            isFullyCorrect = false;
          } else {
            const normalizedCorrect = normalizeAnswerForMatch(String(question.correctAnswer || ''));
            const normalizedUser = normalizeAnswerForMatch(String(userAnswer || ''));
            isFullyCorrect = normalizedCorrect.length > 0 && normalizedCorrect === normalizedUser;
            earnedScore = isFullyCorrect ? maxScore : 0;
          }
        } else {
          switch (question.questionType) {
          case 'single':
          case 'judgment': {
            isFullyCorrect = userAnswer === question.correctAnswer;
            earnedScore = isFullyCorrect ? maxScore : 0;
            break;
          }

          case 'multiple': {
            const parsed = parseCorrectAnswer(question.correctAnswer);
            const correctSet = new Set((parsed.values || []) as string[]);
            let userSet: Set<string>;
            if (Array.isArray(userAnswer)) {
              userSet = new Set(userAnswer.map(String));
            } else if (typeof userAnswer === 'string' && userAnswer.startsWith('[')) {
              try {
                const parsedUser = JSON.parse(userAnswer);
                userSet = new Set(Array.isArray(parsedUser) ? parsedUser.map(String) : [userAnswer]);
              } catch {
                userSet = new Set([userAnswer]);
              }
            } else {
              userSet = new Set(([userAnswer] as any[]).filter(Boolean).map(String));
            }
            isFullyCorrect = correctSet.size === userSet.size && [...correctSet].every(v => userSet.has(v));
            earnedScore = isFullyCorrect ? maxScore : 0;
            break;
          }

          case 'fill': {
            const gradingResult = fillBlankGradingService.compareAnswers(
              userAnswer,
              question.correctAnswer,
              { threshold: 0.85, enableSemanticGrading: true }
            );
            isFullyCorrect = gradingResult.isMatch;
            earnedScore = isFullyCorrect ? maxScore : 0;
            break;
          }

          case 'fill_multi': {
            const parsed = parseCorrectAnswer(question.correctAnswer);
            const correctArr = parsed.values || [];
            let userArr: string[];
            if (Array.isArray(userAnswer)) {
              userArr = userAnswer.map(String);
            } else if (typeof userAnswer === 'string' && userAnswer.startsWith('[')) {
              try {
                const parsedUser = JSON.parse(userAnswer);
                userArr = Array.isArray(parsedUser) ? parsedUser.map(String) : [userAnswer];
              } catch {
                userArr = [userAnswer];
              }
            } else {
              userArr = [userAnswer || ''];
            }

            let correctBlankCount = 0;
            for (let i = 0; i < correctArr.length; i++) {
              const result = fillBlankGradingService.compareAnswers(
                userArr[i] || '',
                correctArr[i],
                { threshold: 0.85, enableSemanticGrading: true }
              );
              if (result.isMatch) correctBlankCount++;
            }

            earnedScore = correctArr.length > 0
              ? (correctBlankCount / correctArr.length) * maxScore
              : 0;
            isFullyCorrect = earnedScore === maxScore;
            break;
          }

          case 'essay': {
            // 简答题需要人工判分，自动批改阶段得0分
            earnedScore = 0;
            isFullyCorrect = false;
            break;
          }

          default: {
            isFullyCorrect = userAnswer === question.correctAnswer;
            earnedScore = isFullyCorrect ? maxScore : 0;
          }
        }
      }

      totalEarnedScore += earnedScore;
        if (isFullyCorrect) correctAnswers++;
      }

      let score = totalMaxScore > 0 ? (totalEarnedScore / totalMaxScore) * 100 : 0;
      let passed = score >= exam.passingScore;

      // 判断是否有人工审核模式
      const isManualReview = exam.scoreReleaseMode === 'manual_review';
      const hasShortAnswer = questions.some((q: any) => q.questionType === 'essay');

      // 如果处于人工审核模式，成绩暂不生效，标记为待审核
      if (isManualReview || hasShortAnswer) {
        passed = false; // 等待人工审核后才确定是否通过
      }

      // 3. 在事务中查找并锁定用户的考试结果记录，防止并发提交导致重复积分。
      // SELECT FOR UPDATE 确保并发请求串行执行，wasPassed 读取准确。
      // exam_results 表的 uk_exam_results_exam_user 唯一约束 + PointService 的
      // uk_point_logs_user_source 唯一约束形成双重兜底保护。
      const t = await sequelize.transaction();
      let examResult;
      let wasPassed = false;

      try {
        examResult = await ExamResult.findOne({
          where: { examId: exam.id, userId: req.user?.id },
          transaction: t,
          lock: t.LOCK.UPDATE
        });

        wasPassed = examResult?.isPassed || false;

        if (examResult) {
          // 更新现有记录，不重复增加考试次数（已在startExam或consumeExamAttempt中增加）
          await examResult.update({
            score: isManualReview || hasShortAnswer ? 0 : score,
            isPassed: passed,
            answers: answers, // 保存用户的答案
            durationUsed: durationUsed || 0, // 保存考试用时（秒）
            reviewStatus: isManualReview || hasShortAnswer ? 'pending' : null,
            reviewedAt: null,
            reviewedBy: null,
            reviewComment: null,
            manualScore: null
          }, { transaction: t });
        } else {
          // 创建新记录，设置尝试次数为1（首次提交）
          examResult = await ExamResult.create({
            examId: exam.id,
            userId: req.user?.id,
            score: isManualReview || hasShortAnswer ? 0 : score,
            isPassed: passed,
            attemptNumber: 1,
            answers: answers, // 保存用户的答案
            durationUsed: durationUsed || 0, // 保存考试用时（秒）
            reviewStatus: isManualReview || hasShortAnswer ? 'pending' : null,
            reviewedAt: null,
            reviewedBy: null,
            reviewComment: null,
            manualScore: null
          }, { transaction: t });
        }

        await t.commit();
      } catch (error) {
        await t.rollback();
        throw error;
      }

      // 4. 考试通过时发放积分（只有首次通过时发放，且非人工审核模式）
      console.log(`[ExamController] submitExam: passed=${passed}, wasPassed=${wasPassed}, examId=${exam.id}, userId=${req.user?.id}`);
      if (passed && !wasPassed && !isManualReview && !hasShortAnswer) {
        console.log(`[ExamController] Awarding points for exam completion`);
        try {
          await pointService.earnPointsForExamCompletion(
            req.user?.id,
            exam.id,
            Math.round(score),
            exam.passingScore,
            exam.title
          );
        } catch (pointError) {
          console.error('Failed to award points for exam completion:', pointError);
        }
      } else if (!passed) {
        console.log(`[ExamController] Exam not passed, no points awarded`);
      } else if (wasPassed) {
        console.log(`[ExamController] Exam already passed before, no points awarded`);
      } else if (isManualReview || hasShortAnswer) {
        console.log(`[ExamController] Manual review mode, points will be awarded after review`);
      }

      // 5. 考试通过后生成AI学习报告（异步执行，不阻塞响应）
      // 人工审核模式下暂不生成报告，审核通过后再生成
      if (passed && req.user?.id && !isManualReview && !hasShortAnswer) {
        console.log(`[ExamController] Triggering AI learning report generation`);
        // 捕获所有需要的变量
        const userId = req.user.id;
        const examResultId = examResult.id;
        const examId = exam.id;
        const examTitle = exam.title;
        const examPassingScore = exam.passingScore;
        const examDurationMinutes = exam.durationMinutes;
        const examScore = score;
        const examAnswers = answers;
        const examQuestions = questions;
        const examCorrectAnswers = correctAnswers;
        
        // 保存 this 引用
        const self = this;
        
        // 异步执行，不阻塞响应
        setImmediate(async () => {
          try {
            console.log(`[ExamController] Starting report generation in setImmediate`);
            await self.generateLearningReportAsync(
              userId, 
              examResultId, 
              examId, 
              examTitle, 
              examScore, 
              examPassingScore, 
              examDurationMinutes, 
              examAnswers, 
              examQuestions, 
              examCorrectAnswers
            );
            console.log(`[ExamController] Report generation completed successfully`);
          } catch (error) {
            console.error(`[ExamController] Error in generateReport:`, error);
          }
        });
      } else if (passed && !req.user?.id) {
        console.error(`[ExamController] Cannot generate learning report: userId is undefined`);
      }
      
      // 6. 返回考试结果，包含考试模板信息和剩余次数
      const remainingAttempts = Math.max(0, exam.allowedAttempts - examResult.attemptNumber);

      await logDataModification(
        req,
        'EXAM_SUBMIT',
        'EXAM',
        exam.id,
        exam.title,
        {
          newValue: {
            score,
            passed,
            correctAnswers,
            totalQuestions: questions.length,
            attemptNumber: examResult.attemptNumber
          },
        }
      );

      res.status(200).json({
        message: isManualReview || hasShortAnswer
          ? '考试提交成功，成绩正在审核中，请耐心等待'
          : 'Exam submitted successfully',
        examResult: {
          ...examResult.toJSON(),
          exam: exam.toJSON(),
          remainingAttempts,
          allowedAttempts: exam.allowedAttempts,
          reviewStatus: examResult.reviewStatus,
          isPendingReview: isManualReview || hasShortAnswer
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

  /**
   * 异步生成AI学习报告
   * 使用箭头函数属性确保 this 上下文正确
   */
  private generateLearningReportAsync = async (
    userId: string | undefined,
    examResultId: string,
    examId: string,
    examTitle: string,
    score: number,
    passingScore: number,
    durationTotal: number,
    answers: Record<string, string>,
    questions: Question[],
    correctCount: number
  ): Promise<void> => {
    try {
      // 检查 userId 是否存在
      if (!userId) {
        console.error(`[ExamController] Cannot generate learning report: userId is undefined`);
        return;
      }

      console.log(`[ExamController] Starting async learning report generation for result ${examResultId}`);
      console.log(`[ExamController] Parameters: userId=${userId}, examId=${examId}, examTitle=${examTitle}, score=${score}`);

      // 首先检查是否已经有报告存在
      const existingReport = await learningReportService.getLearningReport(examResultId);
      console.log(`[ExamController] Existing report check:`, existingReport ? `found (id: ${existingReport.id}, isGenerated: ${existingReport.isGenerated})` : 'not found');
      
      if (existingReport && existingReport.isGenerated) {
        console.log(`[ExamController] Report already exists and is generated for result ${examResultId}, skipping generation`);
        return;
      }

      // 获取历史考试记录
      const examHistory = await learningReportService.getUserExamHistory(userId, examId, examResultId);

      // 获取错题详情
      const wrongQuestions = await learningReportService.getWrongQuestions(examId, answers, questions);

      // 获取考试结果以获取用时信息
      const examResult = await ExamResult.findByPk(examResultId);
      const durationUsed = examResult?.durationUsed || 0;

      // 构建当前考试数据
      const currentExam = {
        examId,
        examTitle,
        score,
        isPassed: score >= passingScore,
        passingScore,
        durationUsed,
        durationTotal: durationTotal * 60, // 转换为秒
        totalQuestions: questions.length,
        correctCount,
        wrongCount: questions.length - correctCount,
        wrongQuestions
      };

      // 生成学习报告
      console.log(`[ExamController] Calling learningReportService.generateLearningReport with examResultId: ${examResultId}`);
      const report = await learningReportService.generateLearningReport({
        userId,
        examResultId,
        currentExam,
        examHistory
      });

      if (report) {
        console.log(`[ExamController] Learning report generated successfully for result ${examResultId}`);
        // 验证报告是否已保存到数据库
        const savedReport = await learningReportService.getLearningReport(examResultId);
        console.log(`[ExamController] Verification - Report in database:`, savedReport ? `yes (isGenerated: ${savedReport.isGenerated})` : 'no');
      } else {
        console.error(`[ExamController] Failed to generate learning report for result ${examResultId}`);
      }
    } catch (error) {
      console.error(`[ExamController] Error in generateLearningReportAsync:`, error);
      // 不抛出错误，避免影响考试提交流程
    }
  }

  async getExamResult(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const userId = req.user?.id;
      console.log(`[ExamController] getExamResult called with examId: ${examId}, userId: ${userId}`);

      // 获取用户的考试结果，而不是直接获取考试模板
      const examResult = await ExamResult.findOne({
        where: {
          examId: examId,
          userId: userId
        }
      });
      
      console.log(`[ExamController] getExamResult: examResult found:`, examResult ? `yes (id: ${examResult.id})` : 'no');
      
      if (!examResult) {
        console.log(`[ExamController] getExamResult: No exam result found for examId=${examId}, userId=${userId}`);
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
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          analysis: questionData.analysis || ''
        };
      });

      // 返回包含完整信息的考试结果，确保包含所有需要的字段
      const responseData = {
        ...examResult.toJSON(),
        exam: exam.toJSON(),
        questions: formattedQuestions,
        answers: examResult.answers || {}, // 确保返回用户的答案
        passed: examResult.isPassed,
        score: examResult.score,
        attemptNumber: examResult.attemptNumber,
        attemptsUsed: examResult.attemptNumber, // 添加已用次数字段
        dateCompleted: examResult.updatedAt // 添加完成时间字段
      };
      console.log(`[ExamController] getExamResult: Returning result with id: ${responseData.id}`);
      res.status(200).json(responseData);
    } catch (error: any) {
      console.error('Error in getExamResult:', error);
      res.status(400).json({ message: 'Failed to get exam result', error: error.message });
    }
  }

  async startExam(req: AuthRequest, res: Response) {
    const transaction = await sequelize.transaction();
    try {
      // 1. 检查考试模板是否存在
      const exam = await Exam.findOne({
        where: { id: req.params.id },
        transaction
      });
      if (!exam) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // 检查考试是否已截止
      const now = new Date();
      if (now > exam.deadline) {
        await transaction.rollback();
        return res.status(403).json({ message: 'Exam deadline has passed' });
      }
      
      // 检查考试是否有题目
      if (exam.totalQuestions <= 0) {
        await transaction.rollback();
        return res.status(403).json({ message: '该考试没有题目，无法参加' });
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
          },
          transaction
        });
        
        // 如果没有课程进度记录或进度状态不是已完成
        if (!courseProgress || courseProgress.status !== 'completed') {
          await transaction.rollback();
          return res.status(403).json({
            message: '您需要先完成关联课程的学习（达到最低学习时长并使课程状态变为\'已完成\'）才能进入此考试',
            requireCourseCompletion: true,
            courseId: exam.courseId
          });
        }
      }
      
      // 2. 查找或创建用户的考试结果记录（使用事务锁定）
      let examResult = await ExamResult.findOne({
        where: {
          examId: exam.id,
          userId: req.user?.id
        },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      
      // 幂等性校验：如果5分钟内已经有过尝试，则视为重复请求，不扣减次数
      const IDEMPOTENCY_WINDOW_MS = 5 * 60 * 1000; // 5分钟
      if (examResult && examResult.lastAttemptAt) {
        const lastAttemptTime = new Date(examResult.lastAttemptAt).getTime();
        const currentTime = now.getTime();
        if (currentTime - lastAttemptTime < IDEMPOTENCY_WINDOW_MS) {
          await transaction.rollback();
          return res.status(429).json({ 
            message: '考试次数扣减过于频繁，请稍后再试',
            lastAttemptAt: examResult.lastAttemptAt,
            retryAfter: Math.ceil((IDEMPOTENCY_WINDOW_MS - (currentTime - lastAttemptTime)) / 1000)
          });
        }
      }
      
      if (!examResult) {
        // 创建新记录，设置尝试次数为1（首次进入考试）
        examResult = await ExamResult.create({
          examId: exam.id,
          userId: req.user?.id,
          score: 0,
          totalScore: exam.totalQuestions * 10,
          isPassed: false,
          answers: {},
          durationUsed: 0,
          attemptNumber: 1,
          lastAttemptAt: now
        }, { transaction });
      } else {
        // 增加考试次数并更新时间戳
        await examResult.update({
          attemptNumber: examResult.attemptNumber + 1,
          lastAttemptAt: now
        }, { transaction });
      }
      
      // 3. 获取考试题目
      const questions = await Question.findAll({ 
        where: { examId: exam.id },
        transaction 
      });
      
      // 4. 格式化题目数据，使其与前端期望的结构一致
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        // 映射字段名和类型
        return {
          id: questionData.id,
          text: questionData.questionContent,
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          analysis: questionData.analysis || ''
        };
      });
      
      // 5. 提交事务
      await transaction.commit();

      await logDataModification(
        req,
        'EXAM_START',
        'EXAM',
        exam.id,
        exam.title,
        {
          newValue: {
            attemptNumber: examResult.attemptNumber,
            remainingAttempts: Math.max(0, exam.allowedAttempts - examResult.attemptNumber)
          },
        }
      );

      // 6. 返回完整的考试信息，包括考试模板和格式化后的题目
      // 计算剩余考试次数
      const remainingAttempts = Math.max(0, exam.allowedAttempts - examResult.attemptNumber);

      res.status(200).json({
        message: 'Exam started successfully',
        ...exam.toJSON(),
        questions: formattedQuestions,
        attemptsUsed: examResult.attemptNumber,
        remainingAttempts: remainingAttempts,
        allowedAttempts: exam.allowedAttempts,
        userStatus: examResult.isPassed ? 'completed' : 'pending',
        examPaperType: exam.examPaperType,
        pdfUrl: exam.pdfUrl,
        scoreReleaseMode: exam.scoreReleaseMode,
        reviewStatus: examResult.reviewStatus
      });
    } catch (error: any) {
      await transaction.rollback();
      console.error('Error in startExam:', error);
      res.status(400).json({ message: 'Exam start failed', error: error.message });
    }
  }
  
  async generateExam(req: AuthRequest, res: Response) {
    // Set a global timeout for the entire generateExam method
    const timeout = setTimeout(() => {
      throw new Error('Exam generation timeout exceeded');
    }, 180000); // 180 seconds total timeout for the entire process
    
    try {
      // Get request parameters
      const { 
        courseContent, 
        questionType, 
        questionCount, 
        courseId,
        countChoice = 0,
        countMultipleChoice = 0,
        countTrueFalse = 0,
        countFillInBlank = 0,
        countFillInBlankMulti = 0
      } = req.body;

      // Validate required parameters
      if (!courseContent && !courseId) {
        clearTimeout(timeout);
        return res.status(400).json({ message: 'Either courseContent or courseId is required' });
      }

      // Calculate total questions if not provided
      const totalQuestions = countChoice + countMultipleChoice + countTrueFalse + countFillInBlank + countFillInBlankMulti;
      if (totalQuestions === 0) {
        clearTimeout(timeout);
        return res.status(400).json({ message: 'At least one question count must be greater than 0' });
      }
    
      // Get course-specific folder ID if courseId is provided
      let courseFolderId: string | null = null;
      let course: any = null;
      let courseTitle: string = '';
      if (courseId) {
        course = await Course.findByPk(courseId);
        if (course) {
          courseFolderId = course.ksFolderId;
          // 获取课程标题，支持 Sequelize 模型实例和普通对象
          courseTitle = course.get ? course.get('title') : course.title;
          console.log('Found course folder ID:', courseFolderId);
          console.log('Found course title:', courseTitle);
        }

        // Validate that courseFolderId exists for the course
        if (!courseFolderId) {
          clearTimeout(timeout);
          return res.status(400).json({ message: 'Course does not have an associated KnowledgeStack folder' });
        }
      } else {
        // If no courseId provided, return error as we need to use course-specific folder
        clearTimeout(timeout);
        return res.status(400).json({ message: 'CourseId is required for AI question generation' });
      }

      // 获取文件夹下所有文档的 chunks
      console.log('Getting all chunks from course folder:', courseFolderId);
      console.log('Course name:', courseTitle);
      let chunks: any[] = [];

      try {
        // Step 1: 获取文件夹下的所有文档
        // 传递 courseTitle 作为 folderName 以优化文件夹查找
        const folderContents = await knowledgeStackService.listFolderContents(
          courseFolderId,
          undefined,
          courseTitle
        );
        console.log(`Found ${folderContents.items?.length || 0} items in folder`);
        console.log(`Folder contents items:`, JSON.stringify(folderContents.items?.map((i: any) => ({ id: i.id, name: i.name, type: i.type, part_type: i.part_type })), null, 2));

        // Step 2: 筛选出文档（不是文件夹）- 新版API使用 part_type 字段
        const documents = folderContents.items?.filter((item: any) =>
          item.part_type === 'DOCUMENT' || item.type === 'document'
        ) || [];
        console.log(`Found ${documents.length} documents in folder`);
        console.log(`Documents list:`, JSON.stringify(documents.map((d: any) => ({ id: d.id, name: d.name })), null, 2));

        // Step 3: 逐个获取每个文档的 chunks，每个文档独立 try-catch
        // 避免一个大文档失败导致整个文件夹的文档都无法获取
        for (const doc of documents) {
          try {
            console.log(`Getting chunks for document: ${doc.name} (${doc.id})`);
            const docChunks = await knowledgeStackService.getAllChunksForDocument(doc.id);
            console.log(`  Found ${docChunks.length} chunks for document ${doc.name}`);
            chunks = chunks.concat(docChunks);
          } catch (docError: any) {
            console.error(`  Error getting chunks for document ${doc.name} (${doc.id}):`, docError.message);
            // 单个文档失败不影响其他文档，继续处理下一个
          }
        }

        console.log(`Total chunks collected: ${chunks.length}`);

        // 如果没有任何chunks获取成功，回退到搜索API
        if (chunks.length === 0 && documents.length > 0) {
          throw new Error('No chunks could be retrieved from any document');
        }
      } catch (error: any) {
        console.error('Error getting chunks from folder:', error.message);
        // 如果获取失败，回退到搜索 API
        console.log('Falling back to search API...');
        // 确保查询词不为空，KS API要求query至少1个字符
        const fallbackQuery = courseContent || course?.title || '培训';
        const searchQuery = fallbackQuery.trim().length > 0 ? fallbackQuery.trim() : '培训';
        console.log(`  Search query: "${searchQuery}"`);
        chunks = await knowledgeStackService.searchChunks(searchQuery, 50, courseFolderId);
      }
      
      let knowledgeContent = '';
      
      // Step 1: Filter TEXT and TABLE type chunks only (IMAGE excluded)
      // 新版API使用 'content' 字段，不是 'text'
      const validChunks = chunks.filter(chunk =>
        (chunk.chunk_type === 'TEXT' && chunk.content) ||
        (chunk.chunk_type === 'TABLE' && chunk.content)
      );
      console.log('Filtered valid TEXT and TABLE chunks:', validChunks.length, 'out of', chunks.length, 'total chunks');

      // If no valid chunks found, use courseContent or default content
      if (validChunks.length > 0) {
        console.log('Using all valid TEXT and TABLE chunks for question generation');

        // Step 2: Use all retrieved chunks without score-based filtering
        console.log(`Using all ${validChunks.length} TEXT and TABLE chunks for question generation`);

        // Step 3: Prepare chunks for LLM, including TEXT and TABLE types only
        const processedChunks = validChunks.map(chunk => {
          // Extract content based on chunk type
          // 新版API使用 'content' 字段
          let content = '';
          if (chunk.chunk_type === 'TEXT') {
            content = chunk.content || '';
          } else if (chunk.chunk_type === 'TABLE') {
            content = `[TABLE_START]\n${chunk.content || ''}\n[TABLE_END]`;
          }

          return {
            type: chunk.chunk_type,
            content: content,
            original: {
              id: chunk.id,
              seq_num: chunk.seq_num,
              document_version_id: chunk.document_version_id,
              content: chunk.content,
              score: chunk.score
            }
          };
        });
        
        // Step 4: Join all chunk contents for knowledge base
        knowledgeContent = processedChunks.map(chunk => chunk.content).join('\n\n');
        
        // Use processed chunks for generatePrompt
        chunks = processedChunks;
      } else {
        console.warn('No valid TEXT or TABLE chunks found in KnowledgeStack, using fallback content');
        knowledgeContent = courseContent || '请根据通用知识生成题目';
        // Create a mock chunk with the knowledge content
        chunks = [{ content: knowledgeContent }];
        console.log('Created mock chunk with content length:', knowledgeContent.length);
      }
      
      console.log('Final chunks for generation:', chunks.length, 'chunks');
      console.log('Knowledge content length:', knowledgeContent.length);
      if (knowledgeContent.length > 0) {
        console.log('Knowledge content preview:', knowledgeContent.substring(0, 200));
      }
      
      // Generate questions using LLMService for each question type
      const allGeneratedQuestions: any[] = [];
      
      // Process each question type separately
      if (countChoice > 0) {
        console.log('Generating', countChoice, 'single choice questions...');
        const singleChoicePrompt = llmService.generatePrompt(chunks, 'single_choice', countChoice);
        console.log('Single choice prompt length:', singleChoicePrompt.length);
        const singleChoiceQuestions = await llmService.generateQuestions(singleChoicePrompt, 'single_choice', countChoice);
        console.log('Single choice questions generated:', singleChoiceQuestions.length);
        allGeneratedQuestions.push(...singleChoiceQuestions);
      }

      if (countMultipleChoice > 0) {
        console.log('Generating', countMultipleChoice, 'multiple choice questions...');
        const multipleChoicePrompt = llmService.generatePrompt(chunks, 'multiple_choice', countMultipleChoice);
        console.log('Multiple choice prompt length:', multipleChoicePrompt.length);
        const multipleChoiceQuestions = await llmService.generateQuestions(multipleChoicePrompt, 'multiple_choice', countMultipleChoice);
        console.log('Multiple choice questions generated:', multipleChoiceQuestions.length);
        allGeneratedQuestions.push(...multipleChoiceQuestions);
      }

      if (countTrueFalse > 0) {
        console.log('Generating', countTrueFalse, 'true/false questions...');
        const trueFalsePrompt = llmService.generatePrompt(chunks, 'true_false', countTrueFalse);
        console.log('True/false prompt length:', trueFalsePrompt.length);
        const trueFalseQuestions = await llmService.generateQuestions(trueFalsePrompt, 'true_false', countTrueFalse);
        console.log('True/false questions generated:', trueFalseQuestions.length);
        allGeneratedQuestions.push(...trueFalseQuestions);
      }

      if (countFillInBlank > 0) {
        console.log('Generating', countFillInBlank, 'single blank fill-in-the-blank questions...');
        const fillInBlankPrompt = llmService.generatePrompt(chunks, 'fill_in_the_blank', countFillInBlank);
        console.log('Fill-in-the-blank prompt length:', fillInBlankPrompt.length);
        const fillInBlankQuestions = await llmService.generateQuestions(fillInBlankPrompt, 'fill_in_the_blank', countFillInBlank);
        console.log('Fill-in-the-blank questions generated:', fillInBlankQuestions.length);
        allGeneratedQuestions.push(...fillInBlankQuestions);
      }

      if (countFillInBlankMulti > 0) {
        console.log('Generating', countFillInBlankMulti, 'multi blank fill-in-the-blank questions...');
        const fillInBlankMultiPrompt = llmService.generatePrompt(chunks, 'fill_in_the_blank_multi', countFillInBlankMulti);
        console.log('Multi blank fill-in-the-blank prompt length:', fillInBlankMultiPrompt.length);
        const fillInBlankMultiQuestions = await llmService.generateQuestions(fillInBlankMultiPrompt, 'fill_in_the_blank_multi', countFillInBlankMulti);
        console.log('Multi blank fill-in-the-blank questions generated:', fillInBlankMultiQuestions.length);
        allGeneratedQuestions.push(...fillInBlankMultiQuestions);
      }
      
      console.log('Total questions generated:', allGeneratedQuestions.length);
      
      // Verify that we got the expected number of questions
      if (allGeneratedQuestions.length === 0) {
        clearTimeout(timeout);
        return res.status(500).json({ message: 'Failed to generate questions. Please try again.' });
      }
      
      // Format questions to match expected structure
      const formattedQuestions = allGeneratedQuestions.map((q, index) => ({
        id: q.id || `generated-${Date.now()}-${index}`,
        text: q.text,
        type: q.type,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        analysis: q.explanation || ''
      }));
      
      // Clear the timeout
      clearTimeout(timeout);
      
      res.status(200).json({
        message: 'Exam generated successfully',
        questions: formattedQuestions
      });
    } catch (error: any) {
      // Clear the timeout
      clearTimeout(timeout);
      
      console.error('Error generating exam:', {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
      res.status(400).json({ message: 'Exam generation failed', error: error.message, details: error.stack });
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
          avatar: user?.avatar || '/default-product.png',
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
      
      // Get associated course info
      const course = exam.courseId ? await Course.findByPk(exam.courseId, {
        attributes: ['id', 'title']
      }) : null;
      
      // Get exam questions
      const questions = await Question.findAll({ where: { examId } });
      
      // Format questions to match front-end expected structure
      const formattedQuestions = questions.map(question => {
        const questionData = question.toJSON();
        return {
          id: questionData.id,
          text: questionData.questionContent, // Map to front-end expected field name
          type: toFrontendType(questionData.questionType),
          options: questionData.options || [],
          correctAnswer: questionData.correctAnswer,
          analysis: questionData.analysis || ''
        };
      });

      // Calculate exam status based on exam status and deadline
      const now = new Date();
      // Ensure deadline is a Date object
      const deadline = typeof exam.deadline === 'string'
        ? new Date(exam.deadline)
        : exam.deadline;

      // Check if exam is in draft status
      const isDraft = exam.status === 'draft';
      const examStatus = isDraft ? '草稿' : (now > deadline ? '已结束' : '进行中');
      const derivedStatus = isDraft ? 'Draft' : (now <= deadline ? 'In Progress' : 'Closed');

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
      
      // Calculate involved participants (涉及人数): all users except inactive accounts, frozen accounts and enterprise admins
      const involvedUsers = allUsers.filter(user => user.status === 'active' && user.role !== 'ENTERPRISE_ADMIN' && !user.isFrozen);
      const involvedCount = involvedUsers.length;
      
      // Calculate pending participants (users who haven't taken the exam)
      const pendingParticipants = involvedUsers
        .filter(user => !completedUserIds.includes(user.id))
        .map(user => ({
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          userDepartment: user.department,
          userAvatar: user.avatar || '/default-product.png'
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
          userAvatar: user?.avatar || '/default-product.png',
          score: result.score,
          passed: result.isPassed,
          status: result.isPassed ? '通过' : '未通过',
          attemptNumber: result.attemptNumber,
          attemptsUsed: result.attemptNumber, // 添加已用次数字段
          dateCompleted: result.updatedAt // 添加完成时间字段，使用前端期望的字段名
        };
      });
      
      // Return complete dashboard data with expected structure
      // Get original exam data
      const examData = exam.toJSON();
      res.status(200).json({
        message: 'Exam dashboard retrieved successfully',
        exam_info: {
          ...examData,
          questions: formattedQuestions,
          // Keep original status field from database
          status: examData.status,
          // Add display status based on deadline
          examStatus: examStatus,
          derivedStatus: derivedStatus,
          courseName: course?.title || '无关联课程'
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

  async generateQuestionsByDocuments(req: AuthRequest, res: Response) {
    try {
      // Get request parameters
      const { 
        docIds, 
        totalQuestions, 
        userId, 
        questionTypes 
      } = req.body;
      
      // Validate required parameters
      if (!Array.isArray(docIds) || docIds.length === 0) {
        return res.status(400).json({ 
          message: 'docIds must be a non-empty array',
          error: 'INVALID_PARAMETER'
        });
      }
      
      // 强制校验 totalQuestions 类型
      let questionsToGenerate = 0;
      if (typeof totalQuestions === 'object') {
        // 如果前端传的是各题型总和
        questionsToGenerate = Object.values(totalQuestions).reduce((a: any, b: any) => a + b, 0) as number;
      } else {
        questionsToGenerate = parseInt(totalQuestions as any, 10);
      }
      
      if (isNaN(questionsToGenerate) || questionsToGenerate <= 0) {
        return res.status(400).json({ 
          message: 'Invalid question count',
          error: 'INVALID_PARAMETER'
        });
      }
      
      if (!userId) {
        return res.status(400).json({ 
          message: 'userId is required',
          error: 'INVALID_PARAMETER'
        });
      }
      
      // Generate task ID
      const taskId = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      // Step 1: Calculate question distribution
      console.log(`=== ExamController.generateQuestionsByDocuments called ===`);
      console.log(`  Task ID: ${taskId}`);
      console.log(`  Document IDs: ${docIds.join(', ')}`);
      console.log(`  Total Questions: ${questionsToGenerate}`);
      console.log(`  User ID: ${userId}`);
      console.log(`  Question Types:`, questionTypes);
      
      // Get document weights from request
      const documentWeights = req.body.documentWeights || [];
      console.log(`  Document Weights:`, documentWeights);
      
      // Calculate question distribution based on weights
      let distribution: Array<{ docId: string; count: number }> = [];
      
      if (documentWeights && documentWeights.length > 0) {
        // Create weight map
        const weightMap = new Map<string, number>();
        documentWeights.forEach((weightInfo: any) => {
          weightMap.set(weightInfo.id, weightInfo.weight || 1);
        });
        
        // Calculate total weight
        const totalWeight = docIds.reduce((sum, docId) => sum + (weightMap.get(docId) || 1), 0);
        console.log(`  Total Weight: ${totalWeight}`);
        
        // Distribute questions based on weights
        let remainingQuestions = questionsToGenerate;
        distribution = docIds.map((docId, index) => {
          const weight = weightMap.get(docId) || 1;
          const count = Math.floor((weight / totalWeight) * questionsToGenerate);
          const finalCount = index === docIds.length - 1 ? remainingQuestions : count;
          remainingQuestions -= count;
          return {
            docId,
            count: finalCount
          };
        });
      } else {
        // Default distribution if no weights provided
        const n = docIds.length;
        const baseQuestions = Math.floor(questionsToGenerate / n);
        const remainder = questionsToGenerate % n;
        
        distribution = docIds.map((docId, index) => ({
          docId,
          count: baseQuestions + (index < remainder ? 1 : 0)
        }));
      }
      
      console.log(`  Final Question Distribution:`, distribution);
      
      // Step 2: Create task record in database
      try {
        await DocumentTask.create({
          id: taskId,
          userId,
          status: 'pending',
          progress: 0,
          totalDocuments: docIds.length,
          completedDocuments: 0,
          progressData: []
        });
        console.log(`  Task record created in database: ${taskId}`);
      } catch (dbError: any) {
        console.error(`  Error creating task record:`, dbError);
        return res.status(500).json({
          message: 'Failed to create task record',
          error: 'DATABASE_ERROR',
          details: dbError.message
        });
      }
      
      // Step 3: Process each document asynchronously
      console.log(`  Step 3: Starting asynchronous processing...`);
      
      // Start processing in the background
      this.processDocumentQuestions(taskId, distribution, userId, questionTypes).catch(error => {
        console.error(`Error in background processing:`, error);
        // Update task status to failed
        DocumentTask.update(
          { 
            status: 'failed', 
            error: error.message || 'Unknown error occurred during processing'
          },
          { where: { id: taskId } }
        ).catch(updateError => {
          console.error(`Error updating task status to failed:`, updateError);
        });
      });
      
      // Return task ID immediately
      res.status(202).json({
        message: 'Question generation task started',
        taskId,
        totalDocuments: docIds.length,
        totalQuestions: questionsToGenerate,
        distribution
      });
      
    } catch (error: any) {
      console.error('Error starting document-based question generation:', error);
      res.status(500).json({
        message: 'Failed to start question generation task',
        error: 'INTERNAL_ERROR',
        details: error.message
      });
    }
  }

  /**
   * Process document questions asynchronously
   * @param taskId Task ID for tracking
   * @param distribution Question distribution per document
   * @param userId User ID
   * @param questionTypes Question types configuration
   */
  /**
   * Process questions generation for multiple documents asynchronously
   */
  private async processDocumentQuestions(taskId: string, distribution: Array<{ docId: string; count: number }>, userId: string, questionTypes?: any) {
    let task: DocumentTask | null = null;

    try {
      // Get task from database
      task = await DocumentTask.findByPk(taskId);
      if (!task) {
        console.error(`Task ${taskId} not found in database`);
        return;
      }

      // 防重锁：避免同一任务被多次触发
      if (task.status === 'processing') {
        console.warn(`Task ${taskId} is already in processing status, skipping`);
        return;
      }

      // 初始化 progressData，包含所有文档的初始状态
      const progressData: any[] = await Promise.all(
        distribution.map(async ({ docId }) => {
          const docDetails = await knowledgeStackService.getDocumentDetails(docId);
          // API 返回的字段是 'name'，不是 'title'
          const docName = docDetails?.name || docDetails?.title || `文档-${docId.substring(0, 8)}`;
          console.log(`  Document ${docId} name: ${docName}`);
          return {
            documentId: docId,
            documentName: docName,
            status: 'pending',
            questionCount: 0,
            error: null
          };
        })
      );

      // Update task status to processing with initial progress data
      await task.update({
        status: 'processing',
        progressData,
        totalDocuments: distribution.length,
        completedDocuments: 0,
        progress: 0
      });
      console.log(`=== Starting background processing for task ${taskId} ===`);

      const allGeneratedQuestions: any[] = [];

      console.log(`[DEBUG] Starting to process ${distribution.length} documents`);

      for (let i = 0; i < distribution.length; i++) {
        const { docId, count } = distribution[i];
        console.log(`[DEBUG] Processing document ${i + 1}/${distribution.length}: ${docId} (${count} questions)`);

        let docStatus = 'processing';
        let docError: string | null = null;
        let docQuestionCount = 0;
        let docName = docId;

        try {
          // Step 1: Get document details
          console.log(`[DEBUG] Step 1: Getting document details for ${docId}`);
          const docDetails = await knowledgeStackService.getDocumentDetails(docId);
          if (docDetails) {
            docName = docDetails.title || docId;
          }
          console.log(`[DEBUG] Document name: ${docName}`);

          // Step 2: Get all chunks for this document
          console.log(`[DEBUG] Step 2: Getting chunks for ${docId}`);
          const chunks = await knowledgeStackService.getAllChunksForDocument(docId);
          console.log(`[DEBUG] Retrieved ${chunks.length} chunks for document ${docId}`);

          if (chunks.length === 0) {
            console.warn(`[DEBUG] No chunks found for document ${docId}, marking as failed`);
            docStatus = 'failed';
            docError = 'No chunks found for document';
            // 不要在这里 continue，让代码继续执行到更新 progressData 的逻辑
          } else {
            console.log(`[DEBUG] Step 3: Preparing knowledge content for ${docId}`);

            // Step 3: Prepare knowledge content
            let knowledgeContent = '';
            if (chunks.length > 0) {
              // Process chunks like in generateExam method
              // 只支持 TEXT 和 TABLE 类型的 chunks (IMAGE 已排除)
              const processedChunks = chunks.map(chunk => {
                let content = '';
                // 新版API使用 'content' 字段，不是 'text'
                if (chunk.chunk_type === 'TEXT') {
                  content = chunk.content || '';
                } else if (chunk.chunk_type === 'TABLE') {
                  content = `[TABLE_START]\n${chunk.content || ''}\n[TABLE_END]`;
                } else if (chunk.content) {
                  content = chunk.content;
                }
                return { content };
              });
              knowledgeContent = processedChunks.map(chunk => chunk.content).join('\n\n');
            }

            console.log(`[DEBUG] Knowledge content length: ${knowledgeContent.length}`);

            // Step 4: Generate questions
            if (knowledgeContent.length > 0) {
              console.log(`[DEBUG] Step 4: Generating ${count} questions for document ${docId}`);

              // Determine question types to generate
              const typesToGenerate = questionTypes && Object.keys(questionTypes).length > 0
                ? Object.entries(questionTypes as Record<string, number>)
                    .filter(([_, count]) => count > 0)
                    .map(([type]) => type)
                : ['single_choice'];

              console.log(`[DEBUG] Question types to generate:`, typesToGenerate);

              // Generate questions for each type
              let totalGenerated = 0;
              for (let typeIndex = 0; typeIndex < typesToGenerate.length; typeIndex++) {
                const type = typesToGenerate[typeIndex];
                console.log(`[DEBUG] Processing type ${typeIndex + 1}/${typesToGenerate.length}: ${type}`);

                // Calculate questions per type for this document
                let typeCount: number;
                if (questionTypes) {
                  const typeQuestionCount = (questionTypes as Record<string, number>)[type] || 0;
                  const totalQuestionCount = Object.values(questionTypes as Record<string, number>).reduce((a: number, b: number) => a + b, 0);
                  if (totalQuestionCount > 0) {
                    typeCount = Math.floor((typeQuestionCount / totalQuestionCount) * count);
                  } else {
                    typeCount = count;
                  }
                } else {
                  typeCount = count;
                }
                console.log(`[DEBUG] Initial typeCount for ${type}: ${typeCount}`);

                // Compensate for remaining questions in the last iteration
                if (typeIndex === typesToGenerate.length - 1 && questionTypes) {
                  typeCount = count - totalGenerated;
                  console.log(`[DEBUG] Adjusted typeCount for last iteration: ${typeCount}`);
                }

                if (typeCount > 0) {
                  console.log(`[DEBUG] Generating ${typeCount} ${type} questions for document ${docId}`);
                  const prompt = llmService.generatePrompt([{ content: knowledgeContent }], type, typeCount);
                  const questions = await llmService.generateQuestions(prompt, type, typeCount);

                  console.log(`[DEBUG] Generated ${questions.length} ${type} questions for document ${docId}`);
                  allGeneratedQuestions.push(...questions);
                  docQuestionCount += questions.length;
                  totalGenerated += typeCount;
                } else {
                  console.log(`[DEBUG] Skipping type ${type} because typeCount is 0`);
                }
              }

              // 检查是否成功生成了题目
              if (docQuestionCount === 0) {
                docStatus = 'failed';
                docError = 'No questions were generated for this document. The AI service may be unavailable or the document content may be insufficient.';
                console.warn(`[DEBUG] Document ${docId} processing failed: no questions generated`);
              } else {
                docStatus = 'completed';
                console.log(`[DEBUG] Document ${docId} processing completed with ${docQuestionCount} questions`);
              }
            } else {
              console.warn(`[DEBUG] Knowledge content is empty for document ${docId}, marking as failed`);
              docStatus = 'failed';
              docError = 'No knowledge content extracted from document';
            }
          } // 闭合 else 块
        } catch (docError: any) {
          console.error(`[DEBUG] Error processing document ${docId}:`, docError.message);
          docStatus = 'failed';
          docError = docError.message;
        }

        console.log(`[DEBUG] Final status for document ${docId}: ${docStatus}, questions: ${docQuestionCount}`);
        
        // Update progress data for this document - find and update existing entry
        const docProgressIndex = progressData.findIndex(p => p.documentId === docId);
        if (docProgressIndex >= 0) {
          progressData[docProgressIndex] = {
            documentId: docId,
            documentName: docName,
            status: docStatus,
            questionCount: docQuestionCount,
            error: docError
          };
        }

        // Update task progress
        const completedCount = progressData.filter(p => p.status === 'completed').length;
        const totalCount = distribution.length;
        const progress = Math.round((completedCount / totalCount) * 100);

        await task.update({
          progress,
          completedDocuments: completedCount,
          totalDocuments: totalCount,
          progressData
        });
        
        console.log(`  Updated task progress: ${completedCount}/${totalCount} documents (${progress}%)`);
        
        // Step 5: Send progress notification via WebSocket
        console.log(`  Sending progress update for document ${i + 1}/${distribution.length}`);
        try {
          // Send progress update via socket.io
          const progressUpdate = {
            taskId,
            status: docStatus,
            progress,
            completedDocuments: completedCount,
            totalDocuments: totalCount,
            documentId: docId,
            documentName: docName,
            questionCount: docQuestionCount,
            error: docError
          };
          
          // Emit to user-specific room
          io.to(`user_${userId}`).emit('taskProgress', progressUpdate);
          console.log(`  Progress update sent via WebSocket to user ${userId}`);
        } catch (socketError) {
          console.error(`  Error sending progress update via WebSocket:`, socketError);
          // Fallback to notification service if WebSocket fails
          // notificationService.notifyProgress(userId, {
          //   taskId,
          //   current: i + 1,
          //   total: distribution.length,
          //   docId,
          //   status: docStatus
          // });
        }
      }
      
      console.log(`=== Background processing completed for task ${taskId} ===`);
      console.log(`  Total questions generated: ${allGeneratedQuestions.length}`);
      
      // 检查是否成功生成了题目
      if (allGeneratedQuestions.length === 0) {
        // 没有生成任何题目，标记任务为失败
        const failedDocs = progressData.filter(p => p.status === 'failed').length;
        const totalDocs = progressData.length;
        const errorMessage = failedDocs === totalDocs 
          ? 'All documents failed to generate questions. Please check the AI service availability or document content.'
          : `Failed to generate questions for ${failedDocs} out of ${totalDocs} documents.`;
        
        console.error(`[ERROR] Task ${taskId} failed: ${errorMessage}`);
        
        await task.update({
          status: 'failed',
          error: errorMessage,
          result: {
            questions: [],
            totalQuestions: 0
          },
          progress: 100
        });
        
        // Send failure notification via WebSocket
        try {
          const failureNotification = {
            taskId,
            status: 'failed',
            progress: 100,
            totalQuestions: 0,
            error: errorMessage,
            message: 'Question generation failed'
          };
          
          io.to(`user_${userId}`).emit('taskError', failureNotification);
          console.log(`  Failure notification sent via WebSocket to user ${userId}`);
        } catch (socketError) {
          console.error(`  Error sending failure notification via WebSocket:`, socketError);
        }
        
        return;
      }
      
      // Update task status to completed
      await task.update({
        status: 'completed',
        result: {
          questions: allGeneratedQuestions,
          totalQuestions: allGeneratedQuestions.length
        },
        progress: 100
      });
      
      // Step 6: Send completion notification via WebSocket
      try {
        // Send completion notification via socket.io
        const completionNotification = {
          taskId,
          status: 'completed',
          progress: 100,
          totalQuestions: allGeneratedQuestions.length,
          message: 'Question generation completed successfully'
        };
        
        // Emit to user-specific room
        io.to(`user_${userId}`).emit('taskComplete', completionNotification);
        console.log(`  Completion notification sent via WebSocket to user ${userId}`);
      } catch (socketError) {
        console.error(`  Error sending completion notification via WebSocket:`, socketError);
        // Fallback to notification service if WebSocket fails
        // notificationService.notifyComplete(userId, {
        //   taskId,
        //   totalQuestions: allGeneratedQuestions.length,
        //   questions: allGeneratedQuestions
        // });
      }
      
    } catch (error: any) {
      console.error(`Error in processDocumentQuestions for task ${taskId}:`, error);
      
      // Update task status to failed
      if (task) {
        await task.update({
          status: 'failed',
          error: error.message
        });
      }
      
      // Send error notification via WebSocket
      try {
        // Send error notification via socket.io
        const errorNotification = {
          taskId,
          status: 'failed',
          error: error.message,
          message: 'Question generation failed'
        };
        
        // Emit to user-specific room
        io.to(`user_${userId}`).emit('taskError', errorNotification);
        console.log(`  Error notification sent via WebSocket to user ${userId}`);
      } catch (socketError) {
        console.error(`  Error sending error notification via WebSocket:`, socketError);
        // Fallback to notification service if WebSocket fails
        // notificationService.notifyError(userId, {
        //   taskId,
        //   error: error.message
        // });
      }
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
      
      await logDataModification(
        req,
        'EXAM_UPDATE',
        'EXAM',
        examId,
        `重置考试次数`,
        {
          newValue: {
            examId,
            userId,
            attemptNumber: newAttemptNumber,
            resetType
          },
        }
      );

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
      // Support both 'YYYY-MM-DD HH:mm' and 'YYYY-MM-DDTHH:mm' formats
      const normalizedDeadline = deadline.replace('T', ' ');
      const [datePart, timePart] = normalizedDeadline.split(' ');
      const [year, month, day] = datePart.split('-').map(Number);
      const [hours, minutes] = timePart.split(':').map(Number);
      
      // Validate parsed values
      if (!year || !month || !day || hours === undefined || minutes === undefined) {
        return res.status(400).json({ message: 'Invalid deadline format. Expected: YYYY-MM-DD HH:mm or YYYY-MM-DDTHH:mm' });
      }
      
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
      
      const oldDeadline = exam.deadline;

      // Update the deadline
      await exam.update({
        deadline: newDeadline
      });

      await logDataModification(
        req,
        'EXAM_UPDATE',
        'EXAM',
        examId,
        exam.title,
        {
          oldValue: { deadline: oldDeadline },
          newValue: { deadline: newDeadline },
        }
      );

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
    const transaction = await sequelize.transaction();
    try {
      const examId = req.params.id;
      const userId = req.user?.id;
      
      if (!userId) {
        await transaction.rollback();
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Check if exam exists
      const exam = await Exam.findOne({
        where: { id: examId },
        transaction
      });
      if (!exam) {
        await transaction.rollback();
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Get or create exam result record (with lock)
      let examResult = await ExamResult.findOne({
        where: {
          examId,
          userId
        },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      
      const now = new Date();
      
      // 幂等性校验：如果5分钟内已经有过尝试，则视为重复请求，不扣减次数
      const IDEMPOTENCY_WINDOW_MS = 5 * 60 * 1000; // 5分钟
      if (examResult && examResult.lastAttemptAt) {
        const lastAttemptTime = new Date(examResult.lastAttemptAt).getTime();
        const currentTime = now.getTime();
        if (currentTime - lastAttemptTime < IDEMPOTENCY_WINDOW_MS) {
          await transaction.rollback();
          return res.status(429).json({ 
            message: '考试次数扣减过于频繁，请稍后再试',
            lastAttemptAt: examResult.lastAttemptAt,
            retryAfter: Math.ceil((IDEMPOTENCY_WINDOW_MS - (currentTime - lastAttemptTime)) / 1000)
          });
        }
      }
      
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
          attemptNumber: 1,
          lastAttemptAt: now
        }, { transaction });
      } else {
        // Increment attempt number for existing record and update timestamp
        await examResult.update({
          attemptNumber: examResult.attemptNumber + 1,
          lastAttemptAt: now
        }, { transaction });
      }
      
      // Commit transaction
      await transaction.commit();
      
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
      await transaction.rollback();
      console.error('Error in consumeExamAttempt:', error);
      res.status(500).json({ message: 'Failed to consume exam attempt', error: error.message });
    }
  }

  async checkExempt(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const userId = req.user?.id;
      
      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }
      
      // Check if exam exists
      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Check if user is exempt from this exam
      const exemptRecord = await ExamExempt.findOne({
        where: {
          examId,
          userId
        }
      });
      
      res.status(200).json({
        isExempt: !!exemptRecord,
        examId,
        userId,
        exemptReason: exemptRecord?.exemptReason || null
      });
    } catch (error: any) {
      console.error('Error in checkExempt:', error);
      res.status(500).json({ message: 'Failed to check exempt status', error: error.message });
    }
  }

  async getExemptUsers(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      
      // Check if exam exists
      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Get all exempt records for this exam
      const exemptRecords = await ExamExempt.findAll({
        where: { examId }
      });
      
      // Get user details for each exempt record
      const exempts = await Promise.all(
        exemptRecords.map(async (record) => {
          const user = await User.findByPk(record.userId, {
            attributes: ['id', 'name', 'email', 'department', 'avatar']
          });
          
          return {
            userId: record.userId,
            examId: record.examId,
            exemptDate: record.createdAt,
            exemptReason: record.exemptReason,
            user: user ? {
              id: user.id,
              name: user.name,
              email: user.email,
              department: user.department,
              avatar: user.avatar
            } : null
          };
        })
      );
      
      res.status(200).json({
        exempts,
        examId,
        total: exempts.length
      });
    } catch (error: any) {
      console.error('Error in getExemptUsers:', error);
      res.status(500).json({ message: 'Failed to get exempt users', error: error.message });
    }
  }

  async setExempt(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const { userId, reason } = req.body;
      const exemptBy = req.user?.id;
      
      if (!userId) {
        return res.status(400).json({ message: 'User ID is required' });
      }
      
      // Check if exam exists
      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Check if user exists
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }
      
      // Check if already exempt
      const existingExempt = await ExamExempt.findOne({
        where: { examId, userId }
      });
      
      if (existingExempt) {
        return res.status(400).json({ message: 'User is already exempt from this exam' });
      }
      
      // Create exempt record
      const exemptRecord = await ExamExempt.create({
        examId,
        userId,
        exemptBy,
        exemptReason: reason || null
      });

      await logDataModification(
        req,
        'EXAM_UPDATE',
        'EXAM',
        examId,
        `设置考试豁免`,
        {
          newValue: {
            userId,
            examId,
            exemptReason: reason,
            exemptBy
          },
        }
      );

      res.status(201).json({
        message: 'User exempted successfully',
        exempt: {
          userId: exemptRecord.userId,
          examId: exemptRecord.examId,
          exemptDate: exemptRecord.createdAt,
          exemptReason: exemptRecord.exemptReason
        }
      });
    } catch (error: any) {
      console.error('Error in setExempt:', error);
      res.status(500).json({ message: 'Failed to set exempt', error: error.message });
    }
  }

  async removeExempt(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const { userId } = req.body;
      
      if (!userId) {
        return res.status(400).json({ message: 'User ID is required' });
      }
      
      // Check if exam exists
      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }
      
      // Find and delete exempt record
      const exemptRecord = await ExamExempt.findOne({
        where: { examId, userId }
      });
      
      if (!exemptRecord) {
        return res.status(404).json({ message: 'Exempt record not found' });
      }
      
      await exemptRecord.destroy();

      await logDataModification(
        req,
        'EXAM_UPDATE',
        'EXAM',
        examId,
        `移除考试豁免`,
        {
          oldValue: {
            userId,
            examId,
            exemptRecord: exemptRecord.toJSON()
          },
        }
      );

      res.status(200).json({
        message: 'Exempt removed successfully',
        examId,
        userId
      });
    } catch (error: any) {
      console.error('Error in removeExempt:', error);
      res.status(500).json({ message: 'Failed to remove exempt', error: error.message });
    }
  }

  /**
   * 获取考试的学习报告（使用箭头函数保持this上下文）
   */
  getLearningReport = async (req: AuthRequest, res: Response) => {
    try {
      const { resultId } = req.params;
      const userId = req.user?.id;

      console.log(`[ExamController] getLearningReport called with resultId: ${resultId}, userId: ${userId}`);

      if (!resultId) {
        console.log(`[ExamController] getLearningReport: resultId is missing`);
        return res.status(400).json({ message: 'Exam result ID is required' });
      }

      if (!userId) {
        console.log(`[ExamController] getLearningReport: userId is missing`);
        return res.status(401).json({ message: 'User not authenticated' });
      }

      // 先查询该resultId对应的所有考试结果（不限制用户）用于调试
      const allResultsWithId = await ExamResult.findAll({
        where: { id: resultId }
      });
      console.log(`[ExamController] Found ${allResultsWithId.length} exam result(s) with id ${resultId}`);
      if (allResultsWithId.length > 0) {
        allResultsWithId.forEach((r, i) => {
          console.log(`[ExamController] Result ${i}: id=${r.id}, userId=${r.userId}, examId=${r.examId}, isPassed=${r.isPassed}`);
        });
      }

      // 验证考试结果存在且属于当前用户
      const examResult = await ExamResult.findOne({
        where: {
          id: resultId,
          userId: userId
        }
      });

      console.log(`[ExamController] ExamResult query with userId filter:`, examResult ? `found (id: ${examResult.id})` : 'not found');

      if (!examResult) {
        console.log(`[ExamController] Exam result not found for resultId=${resultId}, userId=${userId}`);
        return res.status(404).json({ 
          message: 'Exam result not found',
          debug: {
            resultId,
            userId,
            totalResultsWithId: allResultsWithId.length,
            resultUserIds: allResultsWithId.map(r => r.userId)
          }
        });
      }

      // 检查是否已通过考试
      if (!examResult.isPassed) {
        return res.status(403).json({ 
          message: 'Learning report is only available for passed exams',
          code: 'EXAM_NOT_PASSED'
        });
      }

      // 检查报告生成状态
      const reportStatus = await learningReportService.checkReportStatus(resultId);
      console.log(`[ExamController] Report status for result ${resultId}:`, reportStatus);

      // 如果报告正在生成中
      if (reportStatus.isGenerating) {
        return res.status(202).json({
          message: '学习报告正在生成中，请稍后再试',
          code: 'REPORT_GENERATING',
          status: 'generating'
        });
      }

      // 如果报告生成失败
      if (reportStatus.failed) {
        return res.status(500).json({
          message: '学习报告生成失败，请联系管理员',
          code: 'REPORT_GENERATION_FAILED',
          status: 'failed'
        });
      }

      // 获取学习报告
      const report = await learningReportService.getLearningReport(resultId);

      if (!report || !report.isGenerated) {
        // 报告尚未开始生成，触发异步生成
        console.log(`[ExamController] Report not found, triggering async generation for result ${resultId}`);
        
        // 异步触发报告生成
        this.triggerAsyncReportGeneration(examResult, userId);
        
        return res.status(202).json({
          message: '学习报告正在生成中，请稍后再试',
          code: 'REPORT_GENERATING',
          status: 'generating'
        });
      }

      res.status(200).json({
        message: 'Learning report retrieved successfully',
        report: {
          id: report.id,
          examResultId: report.examResultId,
          reportContent: report.reportContent,
          examAnalysis: report.examAnalysis,
          learningSuggestions: report.learningSuggestions,
          weakPoints: report.weakPoints,
          strongPoints: report.strongPoints,
          learningPlan: report.learningPlan,
          generatedAt: report.generatedAt,
          aiModel: report.aiModel
        }
      });
    } catch (error: any) {
      console.error('Error in getLearningReport:', error);
      res.status(500).json({ message: 'Failed to get learning report', error: error.message });
    }
  };

  /**
   * 触发异步报告生成（使用箭头函数保持this上下文）
   */
  private triggerAsyncReportGeneration = async (examResult: ExamResult, userId: string): Promise<void> => {
    try {
      const exam = await Exam.findByPk(examResult.examId);
      if (!exam) {
        console.error(`[ExamController] Cannot trigger report generation: exam not found for id ${examResult.examId}`);
        return;
      }

      const questions = await Question.findAll({ where: { examId: exam.id } });

      // 计算正确答案数
      let correctCount = 0;
      const answers = examResult.answers || {};
      questions.forEach((question) => {
        if (answers[question.id] === question.correctAnswer) {
          correctCount++;
        }
      });

      // 捕获所有需要的变量
      const examResultId = examResult.id;
      const examId = exam.id;
      const examTitle = exam.title;
      const examPassingScore = exam.passingScore;
      const examDurationMinutes = exam.durationMinutes;
      const examScore = examResult.score;
      const examAnswers = answers;
      const examQuestions = questions;
      const examCorrectAnswers = correctCount;

      // 异步执行，不阻塞响应
      setImmediate(async () => {
        try {
          console.log(`[ExamController] Starting async report generation in setImmediate for result ${examResultId}`);
          await this.generateLearningReportAsync(
            userId,
            examResultId,
            examId,
            examTitle,
            examScore,
            examPassingScore,
            examDurationMinutes,
            examAnswers,
            examQuestions,
            examCorrectAnswers
          );
          console.log(`[ExamController] Async report generation completed for result ${examResultId}`);
        } catch (error) {
          console.error(`[ExamController] Error in async report generation for result ${examResultId}:`, error);
        }
      });
    } catch (error) {
      console.error(`[ExamController] Failed to trigger async report generation:`, error);
    }
  }

  /**
   * 获取用户所有学习报告列表
   */
  async getUserLearningReports(req: AuthRequest, res: Response) {
    try {
      const userId = req.user?.id;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const offset = (page - 1) * limit;

      const { reports, total } = await learningReportService.getUserLearningReports(userId, {
        limit,
        offset
      });

      res.status(200).json({
        message: 'Learning reports retrieved successfully',
        reports: reports.map(report => ({
          id: report.id,
          examId: report.examId,
          examTitle: (report as any).exam?.title || '未知考试',
          isGenerated: report.isGenerated,
          generatedAt: report.generatedAt,
          weakPoints: report.weakPoints,
          strongPoints: report.strongPoints
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      });
    } catch (error: any) {
      console.error('Error in getUserLearningReports:', error);
      res.status(500).json({ message: 'Failed to get learning reports', error: error.message });
    }
  }

  // ===== 成绩审核相关 API =====

  /**
   * 获取考试下待审核的成绩列表
   */
  async getPendingReviews(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'ENTERPRISE_ADMIN';

      if (!isAdmin) {
        return res.status(403).json({ message: 'Permission denied' });
      }

      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }

      const pendingResults = await ExamResult.findAll({
        where: {
          examId,
          reviewStatus: 'pending'
        },
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'department', 'avatar']
        }]
      });

      // 获取题目用于展示正确答案
      const questions = await Question.findAll({ where: { examId } });
      const formattedQuestions = questions.map(q => ({
        id: q.id,
        text: q.questionContent,
        type: toFrontendType(q.questionType),
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        analysis: q.analysis || '',
        score: q.score || 10
      }));

      const formattedResults = pendingResults.map(result => {
        const resultData = result.toJSON();
        return {
          ...resultData,
          user: resultData.user || null,
          questions: formattedQuestions
        };
      });

      res.status(200).json({
        message: 'Pending reviews retrieved successfully',
        examId,
        pendingCount: formattedResults.length,
        results: formattedResults
      });
    } catch (error: any) {
      console.error('Error in getPendingReviews:', error);
      res.status(500).json({ message: 'Failed to get pending reviews', error: error.message });
    }
  }

  /**
   * 批量审核成绩
   */
  async reviewScores(req: AuthRequest, res: Response) {
    const t = await sequelize.transaction();
    try {
      const examId = req.params.id;
      const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'ENTERPRISE_ADMIN';

      if (!isAdmin) {
        await t.rollback();
        return res.status(403).json({ message: 'Permission denied' });
      }

      const { reviews } = req.body;
      if (!Array.isArray(reviews) || reviews.length === 0) {
        await t.rollback();
        return res.status(400).json({ message: 'reviews must be a non-empty array' });
      }

      const exam = await Exam.findByPk(examId, { transaction: t });
      if (!exam) {
        await t.rollback();
        return res.status(404).json({ message: 'Exam not found' });
      }

      const reviewedResults = [];

      for (const review of reviews) {
        const { resultId, status, manualScore, comment } = review;

        if (!resultId || !['approved', 'rejected'].includes(status)) {
          continue;
        }

        const examResult = await ExamResult.findOne({
          where: { id: resultId, examId },
          transaction: t,
          lock: t.LOCK.UPDATE
        });

        if (!examResult || examResult.reviewStatus !== 'pending') {
          continue;
        }

        const finalScore = manualScore !== undefined ? manualScore : examResult.score;
        const isPassed = finalScore >= exam.passingScore;

        await examResult.update({
          reviewStatus: status,
          reviewedBy: req.user?.id,
          reviewedAt: new Date(),
          reviewComment: comment || null,
          manualScore: manualScore !== undefined ? manualScore : null,
          score: finalScore,
          isPassed: status === 'approved' ? isPassed : false
        }, { transaction: t });

        reviewedResults.push({
          resultId,
          status,
          finalScore,
          isPassed: status === 'approved' ? isPassed : false
        });

        // 审核通过后发放积分
        if (status === 'approved' && isPassed) {
          try {
            await pointService.earnPointsForExamCompletion(
              examResult.userId,
              examId,
              Math.round(finalScore),
              exam.passingScore,
              exam.title
            );
          } catch (pointError) {
            console.error('Failed to award points after review:', pointError);
          }
        }
      }

      await t.commit();

      await logDataModification(
        req,
        'EXAM_REVIEW',
        'EXAM',
        examId,
        exam.title,
        {
          newValue: { reviewedCount: reviewedResults.length, results: reviewedResults }
        }
      );

      res.status(200).json({
        message: 'Scores reviewed successfully',
        reviewedCount: reviewedResults.length,
        results: reviewedResults
      });
    } catch (error: any) {
      await t.rollback();
      console.error('Error in reviewScores:', error);
      res.status(500).json({ message: 'Failed to review scores', error: error.message });
    }
  }

  /**
   * 一键审核所有待审核成绩
   */
  async reviewAllScores(req: AuthRequest, res: Response) {
    const t = await sequelize.transaction();
    try {
      const examId = req.params.id;
      const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'ENTERPRISE_ADMIN';

      if (!isAdmin) {
        await t.rollback();
        return res.status(403).json({ message: 'Permission denied' });
      }

      const { status, comment } = req.body;
      if (!['approved', 'rejected'].includes(status)) {
        await t.rollback();
        return res.status(400).json({ message: 'status must be "approved" or "rejected"' });
      }

      const exam = await Exam.findByPk(examId, { transaction: t });
      if (!exam) {
        await t.rollback();
        return res.status(404).json({ message: 'Exam not found' });
      }

      const pendingResults = await ExamResult.findAll({
        where: { examId, reviewStatus: 'pending' },
        transaction: t,
        lock: t.LOCK.UPDATE
      });

      const reviewedResults = [];

      for (const examResult of pendingResults) {
        const finalScore = examResult.score || 0;
        const isPassed = finalScore >= exam.passingScore;

        await examResult.update({
          reviewStatus: status,
          reviewedBy: req.user?.id,
          reviewedAt: new Date(),
          reviewComment: comment || null,
          isPassed: status === 'approved' ? isPassed : false
        }, { transaction: t });

        reviewedResults.push({
          resultId: examResult.id,
          status,
          finalScore,
          isPassed: status === 'approved' ? isPassed : false
        });

        // 审核通过后发放积分
        if (status === 'approved' && isPassed) {
          try {
            await pointService.earnPointsForExamCompletion(
              examResult.userId,
              examId,
              Math.round(finalScore),
              exam.passingScore,
              exam.title
            );
          } catch (pointError) {
            console.error('Failed to award points after review:', pointError);
          }
        }
      }

      await t.commit();

      await logDataModification(
        req,
        'EXAM_REVIEW_ALL',
        'EXAM',
        examId,
        exam.title,
        {
          newValue: { reviewedCount: reviewedResults.length, status }
        }
      );

      res.status(200).json({
        message: 'All pending scores reviewed successfully',
        reviewedCount: reviewedResults.length,
        status,
        results: reviewedResults
      });
    } catch (error: any) {
      await t.rollback();
      console.error('Error in reviewAllScores:', error);
      res.status(500).json({ message: 'Failed to review all scores', error: error.message });
    }
  }

  /**
   * 获取已审核的成绩列表
   */
  async getReviewedScores(req: AuthRequest, res: Response) {
    try {
      const examId = req.params.id;
      const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'ENTERPRISE_ADMIN';

      if (!isAdmin) {
        return res.status(403).json({ message: 'Permission denied' });
      }

      const exam = await Exam.findByPk(examId);
      if (!exam) {
        return res.status(404).json({ message: 'Exam not found' });
      }

      const reviewedResults = await ExamResult.findAll({
        where: {
          examId,
          reviewStatus: { [Op.ne]: null }
        },
        include: [{
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'department', 'avatar']
        }]
      });

      const formattedResults = reviewedResults.map(result => {
        const resultData = result.toJSON();
        return {
          ...resultData,
          user: resultData.user || null
        };
      });

      res.status(200).json({
        message: 'Reviewed scores retrieved successfully',
        examId,
        reviewedCount: formattedResults.length,
        results: formattedResults
      });
    } catch (error: any) {
      console.error('Error in getReviewedScores:', error);
      res.status(500).json({ message: 'Failed to get reviewed scores', error: error.message });
    }
  }
}