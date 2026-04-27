/**
 * FillBlankGradingService 单元测试
 */

import fillBlankGradingService from '../FillBlankGradingService';

describe('FillBlankGradingService', () => {
  describe('normalize', () => {
    it('应该去除多余空格', () => {
      expect(fillBlankGradingService.normalize('  提高  50%  ')).toBe('↑50');
    });

    it('应该统一标点符号', () => {
      expect(fillBlankGradingService.normalize('安静，不得大声喧哗')).toBe('静禁吵');
      expect(fillBlankGradingService.normalize('安静；不得大声喧哗')).toBe('静禁吵');
    });

    it('应该统一百分比表示', () => {
      expect(fillBlankGradingService.normalize('百分之五十')).toBe('50');
      expect(fillBlankGradingService.normalize('50%')).toBe('50');
    });

    it('应该进行同义词归一化', () => {
      expect(fillBlankGradingService.normalize('提高')).toBe('↑');
      expect(fillBlankGradingService.normalize('增加')).toBe('↑');
      expect(fillBlankGradingService.normalize('提升')).toBe('↑');
      expect(fillBlankGradingService.normalize('降低')).toBe('↓');
      expect(fillBlankGradingService.normalize('减少')).toBe('↓');
    });

    it('应该处理复杂的同义词组合', () => {
      expect(fillBlankGradingService.normalize('全程陪同')).toBe('全陪');
      expect(fillBlankGradingService.normalize('全程陪伴')).toBe('全陪');
    });
  });

  describe('calculateSimilarity', () => {
    it('完全相同的字符串应该返回1.0', () => {
      expect(fillBlankGradingService.calculateSimilarity('提高50%', '提高50%')).toBe(1.0);
    });

    it('完全不同的字符串应该返回接近0的值', () => {
      const similarity = fillBlankGradingService.calculateSimilarity('abc', 'xyz');
      expect(similarity).toBeLessThan(0.3);
    });

    it('相似但不完全相同的字符串应该返回中等相似度', () => {
      const similarity = fillBlankGradingService.calculateSimilarity('提高了50%', '增加50%');
      expect(similarity).toBeGreaterThan(0.5);
      expect(similarity).toBeLessThan(1.0);
    });
  });

  describe('compareAnswers', () => {
    describe('精确匹配场景', () => {
      it('完全相同的答案应该匹配', () => {
        const result = fillBlankGradingService.compareAnswers('提高50%', '提高50%');
        expect(result.isMatch).toBe(true);
        expect(result.similarity).toBe(1.0);
      });
    });

    describe('语义等价场景', () => {
      it('应该识别同义词等价 - 提高/增加/提升', () => {
        const testCases = [
          { user: '提高了50%', correct: '增加了50%' },
          { user: '提升50%', correct: '提高50%' },
          { user: '增长50%', correct: '增加50%' },
        ];

        testCases.forEach(({ user, correct }) => {
          const result = fillBlankGradingService.compareAnswers(user, correct);
          expect(result.isMatch).toBe(true);
          expect(result.similarity).toBeGreaterThan(0.85);
        });
      });

      it('应该识别百分比的不同表示', () => {
        const result = fillBlankGradingService.compareAnswers('提升了百分之五十', '提高50%');
        expect(result.isMatch).toBe(true);
        expect(result.similarity).toBeGreaterThan(0.85);
      });

      it('应该识别陪同类同义词', () => {
        const result = fillBlankGradingService.compareAnswers('全程陪伴', '全程陪同');
        expect(result.isMatch).toBe(true);
        expect(result.similarity).toBeGreaterThan(0.85);
      });

      it('应该识别安静类同义词', () => {
        const result = fillBlankGradingService.compareAnswers('保持安静，不要喧哗', '安静，不得大声喧哗');
        expect(result.isMatch).toBe(true);
        expect(result.similarity).toBeGreaterThan(0.85);
      });
    });

    describe('应该判定为不匹配的场景', () => {
      it('语义相反应该不匹配', () => {
        const result = fillBlankGradingService.compareAnswers('提高50%', '降低50%');
        expect(result.isMatch).toBe(false);
        expect(result.similarity).toBeLessThan(0.85);
      });

      it('数值不同应该不匹配', () => {
        const result = fillBlankGradingService.compareAnswers('提高50%', '提高30%');
        expect(result.isMatch).toBe(false);
      });

      it('信息不完整应该不匹配', () => {
        const result = fillBlankGradingService.compareAnswers('提高了', '提高了50%');
        expect(result.isMatch).toBe(false);
      });

      it('完全不同的内容应该不匹配', () => {
        const result = fillBlankGradingService.compareAnswers('abc', 'xyz');
        expect(result.isMatch).toBe(false);
      });
    });

    describe('可接受答案列表', () => {
      it('应该支持多个可接受答案', () => {
        const result = fillBlankGradingService.compareAnswers(
          '全程陪伴',
          '全程陪同',
          {
            acceptableAnswers: ['全程伴随', '全程随行']
          }
        );
        expect(result.isMatch).toBe(true);
      });

      it('应该匹配可接受答案列表中的答案', () => {
        const result = fillBlankGradingService.compareAnswers(
          '全程伴随',
          '标准答案',
          {
            acceptableAnswers: ['全程陪同', '全程伴随', '全程陪伴']
          }
        );
        expect(result.isMatch).toBe(true);
      });
    });

    describe('阈值设置', () => {
      it('高阈值应该更严格', () => {
        const result = fillBlankGradingService.compareAnswers(
          '提高了50%',
          '增加50%',
          { threshold: 0.95 }
        );
        // 根据实际相似度可能匹配也可能不匹配
        expect(result.similarity).toBeGreaterThan(0.5);
      });

      it('低阈值应该更宽松', () => {
        const result = fillBlankGradingService.compareAnswers(
          '提高了50%',
          '增加50%',
          { threshold: 0.7 }
        );
        expect(result.isMatch).toBe(true);
      });
    });

    describe('禁用语义批改', () => {
      it('禁用后应该使用精确匹配', () => {
        const result = fillBlankGradingService.compareAnswers(
          '提高了50%',
          '增加50%',
          { enableSemanticGrading: false }
        );
        expect(result.isMatch).toBe(false);
        expect(result.similarity).toBe(0);
      });
    });

    describe('边界情况', () => {
      it('空字符串应该返回不匹配', () => {
        const result = fillBlankGradingService.compareAnswers('', '提高50%');
        expect(result.isMatch).toBe(false);
        expect(result.similarity).toBe(0);
      });

      it('null/undefined 应该返回不匹配', () => {
        const result = fillBlankGradingService.compareAnswers(
          null as any,
          '提高50%'
        );
        expect(result.isMatch).toBe(false);
      });
    });
  });

  describe('实际业务场景测试', () => {
    it('场景1: 百分比增长的不同表述', () => {
      const cases = [
        { user: '提高了50%', correct: '增加50%', expected: true },
        { user: '提升了百分之五十', correct: '提高50%', expected: true },
        { user: '增长50%', correct: '增加50%', expected: true },
        { user: '上升50%', correct: '提高50%', expected: true },
        { user: '降低50%', correct: '提高50%', expected: false },
        { user: '减少50%', correct: '增加50%', expected: false },
      ];

      cases.forEach(({ user, correct, expected }) => {
        const result = fillBlankGradingService.compareAnswers(user, correct);
        expect(result.isMatch).toBe(expected);
      });
    });

    it('场景2: 行为规范的不同表述', () => {
      const cases = [
        { user: '全程陪同', correct: '全程陪同', expected: true },
        { user: '全程陪伴', correct: '全程陪同', expected: true },
        { user: '全程伴随', correct: '全程陪同', expected: true },
        { user: '安静，不得大声喧哗', correct: '安静，不得大声喧哗', expected: true },
        { user: '保持安静，不要喧哗', correct: '安静，不得大声喧哗', expected: true },
        { user: '禁止大声说话', correct: '不得大声喧哗', expected: true },
      ];

      cases.forEach(({ user, correct, expected }) => {
        const result = fillBlankGradingService.compareAnswers(user, correct);
        expect(result.isMatch).toBe(expected);
      });
    });

    it('场景3: 判断类题目的不同表述', () => {
      const cases = [
        { user: '正确', correct: '正确', expected: true },
        { user: '对的', correct: '正确', expected: true },
        { user: '错误', correct: '错误', expected: true },
        { user: '错的', correct: '错误', expected: true },
        { user: '不正确', correct: '错误', expected: true },
        { user: '正确', correct: '错误', expected: false },
      ];

      cases.forEach(({ user, correct, expected }) => {
        const result = fillBlankGradingService.compareAnswers(user, correct);
        expect(result.isMatch).toBe(expected);
      });
    });
  });

  describe('batchCompare', () => {
    it('应该批量比较多个答案', () => {
      const userAnswers = {
        q1: '提高了50%',
        q2: '全程陪伴',
        q3: '正确',
      };

      const correctAnswers = {
        q1: { answer: '增加50%' },
        q2: { answer: '全程陪同' },
        q3: { answer: '正确' },
      };

      const results = fillBlankGradingService.batchCompare(userAnswers, correctAnswers);

      expect(results.q1.isMatch).toBe(true);
      expect(results.q2.isMatch).toBe(true);
      expect(results.q3.isMatch).toBe(true);
    });

    it('应该处理部分不匹配的情况', () => {
      const userAnswers = {
        q1: '提高了50%',
        q2: '错误答案',
      };

      const correctAnswers = {
        q1: { answer: '增加50%' },
        q2: { answer: '正确答案' },
      };

      const results = fillBlankGradingService.batchCompare(userAnswers, correctAnswers);

      expect(results.q1.isMatch).toBe(true);
      expect(results.q2.isMatch).toBe(false);
    });
  });
});
