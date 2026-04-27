import { Router } from 'express';
import questionBankController from '../controllers/QuestionBankController';
import { authenticateJWT, checkUserFrozen } from '../middleware/auth';

const router = Router();

// 题库管理路由
router.use(authenticateJWT, checkUserFrozen);

// 创建题库
router.post('/question-banks', questionBankController.createQuestionBank);

// 获取所有题库
router.get('/question-banks', questionBankController.getAllQuestionBanks);

// 获取单个题库
router.get('/question-banks/:id', questionBankController.getQuestionBankById);

// 更新题库
router.put('/question-banks/:id', questionBankController.updateQuestionBank);

// 删除题库
router.delete('/question-banks/:id', questionBankController.deleteQuestionBank);

// 获取题库中的题目
router.get('/question-banks/:id/questions', questionBankController.getQuestionsByBankId);

// 向题库添加题目
router.post('/question-banks/:bankId/questions', questionBankController.addQuestionToBank);

// 从题库删除题目
router.delete('/question-banks/:bankId/questions/:questionId', questionBankController.removeQuestionFromBank);

// 更新题库中的题目
router.put('/question-banks/:bankId/questions/:questionId', questionBankController.updateQuestionInBank);

// AI智能生成题目（不保存）
router.post('/question-banks/:bankId/generate-questions', questionBankController.generateQuestionsForBank);

// 保存AI生成的题目到题库
router.post('/question-banks/:bankId/save-generated-questions', questionBankController.saveGeneratedQuestionsToBank);

// 从题库抽取题目
router.post('/question-banks/:bankId/extract-questions', questionBankController.extractQuestionsFromBank);

export default router;
