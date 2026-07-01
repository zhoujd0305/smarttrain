import React, { useState, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { questionBankApi } from '../../services/apiService';

interface ParsedQuestion {
  text: string;
  type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_in_the_blank_single' | 'fill_in_the_blank_multi';
  options: string[];
  correctAnswer: string;
  score: number;
  difficulty: 'easy' | 'medium' | 'hard';
  analysis: string;
}

interface RowValidationResult {
  question: ParsedQuestion | null;
  errors: string[];
  rowIndex: number;
}

interface QuestionImportDialogProps {
  open: boolean;
  onClose: () => void;
  bankId: string;
  bankName: string;
  onImportSuccess: () => void;
}

const VALID_TYPES = ['single_choice', 'multiple_choice', 'true_false', 'fill_in_the_blank_single', 'fill_in_the_blank_multi'];
const VALID_DIFFICULTIES = ['easy', 'medium', 'hard'];

const TYPE_LABELS: Record<string, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_in_the_blank_single: '填空题（单个空）',
  fill_in_the_blank_multi: '多空填空题',
};

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

const QuestionImportDialog: React.FC<QuestionImportDialogProps> = ({
  open,
  onClose,
  bankId,
  bankName,
  onImportSuccess,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [results, setResults] = useState<RowValidationResult[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const reset = useCallback(() => {
    setFile(null);
    setResults([]);
    setIsParsing(false);
    setIsImporting(false);
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  const downloadTemplate = useCallback(() => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: 题目数据
    const dataHeaders = [
      '题目内容',
      '题型',
      '选项A',
      '选项B',
      '选项C',
      '选项D',
      '正确答案',
      '难度',
      '解析',
    ];
    const exampleData = [
      [
        '人工智能的英文缩写是什么？',
        'single_choice',
        'AI',
        'ML',
        'DL',
        'NLP',
        'AI',
        'easy',
        '人工智能英文为 Artificial Intelligence',
      ],
      [
        '地球是太阳系中唯一的行星。',
        'true_false',
        '',
        '',
        '',
        '',
        '错误',
        'medium',
        '太阳系有八大行星',
      ],
      [
        '中国的首都是____。',
        'fill_in_the_blank_single',
        '',
        '',
        '',
        '',
        '北京',
        'easy',
        '',
      ],
      [
        '员工应____，不得____。',
        'fill_in_the_blank_multi',
        '',
        '',
        '',
        '',
        '["全程陪同","大声喧哗"]',
        'medium',
        '多空填空题答案使用JSON数组格式',
      ],
    ];
    const wsData = XLSX.utils.aoa_to_sheet([dataHeaders, ...exampleData]);
    XLSX.utils.book_append_sheet(wb, wsData, '题目数据');

    // Sheet 2: 填写说明
    const helpData = [
      ['字段', '说明', '必填', '示例'],
      ['题目内容', '题干文本', '是', '人工智能的英文缩写是什么？'],
      ['题型', 'single_choice（单选）/ multiple_choice（多选）/ true_false（判断）/ fill_in_the_blank_single（单空填空）/ fill_in_the_blank_multi（多空填空）', '是', 'single_choice'],
      ['选项A~D', '单选题和多选题必须填写四个选项；判断题和填空题留空', '条件', '选项内容'],
      ['正确答案', '单选：填写选项文本；多选：填写选项文本，多个用英文逗号分隔（如A,B）或JSON数组（如["A","B"]）；判断：填写"正确"或"错误"；单空填空：填写答案；多空填空：填写JSON数组（如["答案1","答案2"]）', '是', 'AI'],
      ['难度', 'easy（简单）/ medium（中等）/ hard（困难），默认medium', '否', 'easy'],
      ['解析', '题目解析说明', '否', '解析内容'],
      [''],
      ['注意事项：'],
      ['1. 请使用 .xlsx 格式文件'],
      ['2. 第一行为表头，请勿删除或修改'],
      ['3. 判断题的正确答案只能填写"正确"或"错误"'],
      ['4. 单选题和多选题的正确答案必须与选项A~D中的某一个完全匹配（去除首尾空格后比较）'],
      ['5. 多选题至少要有2个正确答案'],
      ['6. 多空填空题答案必须使用JSON数组格式，如["答案1","答案2"]'],
      ['7. 导入时所有题目分值固定为10'],
    ];
    const wsHelp = XLSX.utils.aoa_to_sheet(helpData);
    XLSX.utils.book_append_sheet(wb, wsHelp, '填写说明');

    XLSX.writeFile(wb, '题目导入模板.xlsx');
  }, []);

  const validateRow = (row: any[], rowIndex: number): RowValidationResult => {
    const errors: string[] = [];

    const text = row[0] !== undefined && row[0] !== null ? String(row[0]).trim() : '';
    const type = row[1] !== undefined && row[1] !== null ? String(row[1]).trim() : '';
    const optA = row[2] !== undefined && row[2] !== null ? String(row[2]).trim() : '';
    const optB = row[3] !== undefined && row[3] !== null ? String(row[3]).trim() : '';
    const optC = row[4] !== undefined && row[4] !== null ? String(row[4]).trim() : '';
    const optD = row[5] !== undefined && row[5] !== null ? String(row[5]).trim() : '';
    const correctAnswer = row[6] !== undefined && row[6] !== null ? String(row[6]).trim() : '';
    const difficulty = row[7] !== undefined && row[7] !== null ? String(row[7]).trim() : '';
    const analysis = row[8] !== undefined && row[8] !== null ? String(row[8]).trim() : '';

    // 跳过完全空行
    if (!text && !type && !correctAnswer) {
      return { question: null, errors: [], rowIndex };
    }

    if (!text) {
      errors.push('题目内容不能为空');
    }

    if (!type) {
      errors.push('题型不能为空');
    } else if (!VALID_TYPES.includes(type)) {
      errors.push('题型填写错误，可选：single_choice、multiple_choice、true_false、fill_in_the_blank_single、fill_in_the_blank_multi');
    }

    let options: string[] = [];

    if (type === 'single_choice' || type === 'multiple_choice') {
      if (!optA || !optB || !optC || !optD) {
        errors.push('单选题和多选题的四个选项都必须填写');
      }
      options = [optA, optB, optC, optD].filter(Boolean);
    }

    if (type === 'single_choice') {
      if (correctAnswer && options.length > 0) {
        if (!options.includes(correctAnswer)) {
          errors.push('正确答案必须与选项之一匹配');
        }
      }
    } else if (type === 'multiple_choice') {
      if (correctAnswer) {
        let answers: string[];
        if (correctAnswer.includes(',')) {
          answers = correctAnswer.split(',').map(s => s.trim());
        } else if (correctAnswer.startsWith('[')) {
          try {
            answers = JSON.parse(correctAnswer);
            if (!Array.isArray(answers)) throw new Error();
          } catch {
            errors.push('多选题正确答案格式错误，示例：A,B 或 ["A","B"]');
            answers = [];
          }
        } else {
          answers = [correctAnswer];
        }
        if (answers.length < 2) {
          errors.push('多选题至少需要2个正确答案');
        }
        if (options.length > 0) {
          const invalid = answers.filter(a => !options.includes(a));
          if (invalid.length > 0) {
            errors.push(`正确答案 ${invalid.join(', ')} 不在选项中`);
          }
        }
      }
    } else if (type === 'true_false') {
      options = ['正确', '错误'];
      if (correctAnswer && correctAnswer !== '正确' && correctAnswer !== '错误') {
        errors.push('判断题正确答案只能填写"正确"或"错误"');
      }
    } else if (type === 'fill_in_the_blank_single') {
      options = [];
      if (!correctAnswer) {
        errors.push('填空题答案不能为空');
      }
    } else if (type === 'fill_in_the_blank_multi') {
      options = [];
      if (!correctAnswer) {
        errors.push('多空填空题答案不能为空');
      } else {
        try {
          const parsed = JSON.parse(correctAnswer);
          if (!Array.isArray(parsed) || parsed.length < 2) {
            errors.push('多空填空题正确答案必须为包含至少2个元素的JSON数组，示例：["答案1","答案2"]');
          }
        } catch {
          errors.push('多空填空题正确答案必须为JSON数组格式，示例：["答案1","答案2"]');
        }
      }
    }

    if (!correctAnswer) {
      errors.push('正确答案不能为空');
    }

    let finalDifficulty: 'easy' | 'medium' | 'hard' = 'medium';
    if (difficulty) {
      if (!VALID_DIFFICULTIES.includes(difficulty)) {
        errors.push('难度填写错误，可选：easy、medium、hard');
      } else {
        finalDifficulty = difficulty as 'easy' | 'medium' | 'hard';
      }
    }

    if (errors.length > 0) {
      return { question: null, errors, rowIndex };
    }

    return {
      question: {
        text,
        type: type as ParsedQuestion['type'],
        options,
        correctAnswer,
        score: 10,
        difficulty: finalDifficulty,
        analysis,
      },
      errors: [],
      rowIndex,
    };
  };

  const parseFile = useCallback(
    async (uploadedFile: File) => {
      setIsParsing(true);
      setFile(uploadedFile);

      try {
        const data = await uploadedFile.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData: any[][] = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          defval: '',
        });

        // 跳过表头行
        const rows = jsonData.slice(1);
        const parsedResults: RowValidationResult[] = [];

        rows.forEach((row, index) => {
          const result = validateRow(row, index + 2); // +2 because row 1 is header
          if (result.question !== null || result.errors.length > 0) {
            parsedResults.push(result);
          }
        });

        setResults(parsedResults);
      } catch (err) {
        console.error('解析文件失败:', err);
        alert('文件解析失败，请检查文件格式是否正确');
        setResults([]);
      } finally {
        setIsParsing(false);
      }
    },
    []
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0];
      if (selectedFile) {
        if (!selectedFile.name.endsWith('.xlsx')) {
          alert('请上传 .xlsx 格式的 Excel 文件');
          return;
        }
        parseFile(selectedFile);
      }
    },
    [parseFile]
  );

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      const droppedFile = e.dataTransfer.files?.[0];
      if (droppedFile) {
        if (!droppedFile.name.endsWith('.xlsx')) {
          alert('请上传 .xlsx 格式的 Excel 文件');
          return;
        }
        parseFile(droppedFile);
      }
    },
    [parseFile]
  );

  const validQuestions = results
    .filter((r) => r.question !== null)
    .map((r) => r.question!);
  const hasErrors = results.some((r) => r.errors.length > 0);
  const totalCount = results.length;
  const validCount = validQuestions.length;
  const errorCount = results.filter((r) => r.errors.length > 0).length;

  const handleImport = useCallback(async () => {
    if (validQuestions.length === 0) return;

    setIsImporting(true);
    try {
      await questionBankApi.addQuestionToBank(bankId, validQuestions);
      alert(`成功导入 ${validQuestions.length} 道题目`);
      onImportSuccess();
      handleClose();
    } catch (err) {
      console.error('导入失败:', err);
      alert('导入失败，请稍后重试');
    } finally {
      setIsImporting(false);
    }
  }, [validQuestions, bankId, onImportSuccess, handleClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="w-full max-w-5xl shadow-xl max-h-[90vh] overflow-hidden flex flex-col"
        style={{ background: 'white', borderRadius: '12px' }}
      >
        {/* Header */}
        <div
          className="flex justify-between items-center p-4"
          style={{
            background: 'linear-gradient(135deg, #fdf8f8 0%, #f5eded 100%)',
            borderBottom: '1px solid rgba(196, 30, 58, 0.1)',
          }}
        >
          <h3 className="text-lg font-semibold" style={{ color: '#2d1810' }}>
            批量导入题目 — {bankName}
          </h3>
          <button
            onClick={handleClose}
            className="transition-colors hover:opacity-70"
            style={{ color: '#c41e3a' }}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          {/* Actions */}
          <div className="flex flex-wrap gap-4 mb-4">
            <button
              onClick={downloadTemplate}
              className="px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-all hover:-translate-y-0.5"
              style={{
                background: 'white',
                color: '#c41e3a',
                border: '1px solid #c41e3a',
              }}
            >
              <i className="fas fa-download"></i>
              下载导入模板
            </button>
            <button
              onClick={() => setShowGuide(!showGuide)}
              className="px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-all"
              style={{
                background: 'white',
                color: '#5c4033',
                border: '1px solid rgba(196, 30, 58, 0.2)',
              }}
            >
              <i className={`fas fa-chevron-${showGuide ? 'up' : 'down'}`}></i>
              {showGuide ? '收起填写说明' : '查看填写说明'}
            </button>
          </div>

          {/* 填写说明 */}
          {showGuide && (
            <div
              className="mb-6 rounded-lg p-5"
              style={{
                background: 'linear-gradient(135deg, #fdf8f8 0%, #f9f5f5 100%)',
                border: '1px solid rgba(196, 30, 58, 0.1)',
              }}
            >
              <h4 className="text-sm font-semibold mb-3" style={{ color: '#2d1810' }}>
                <i className="fas fa-info-circle mr-2" style={{ color: '#c41e3a' }}></i>
                Excel 模板填写说明
              </h4>
              <div
                className="overflow-auto rounded-md border"
                style={{ borderColor: 'rgba(196, 30, 58, 0.08)' }}
              >
                <table className="w-full text-left text-sm" style={{ minWidth: '720px' }}>
                  <thead>
                    <tr style={{ background: '#f5eded' }}>
                      <th className="px-3 py-2 font-medium text-xs whitespace-nowrap" style={{ color: '#5c4033', width: '80px' }}>字段</th>
                      <th className="px-3 py-2 font-medium text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>说明</th>
                      <th className="px-3 py-2 font-medium text-xs whitespace-nowrap" style={{ color: '#5c4033', width: '60px' }}>必填</th>
                      <th className="px-3 py-2 font-medium text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>示例</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.06)' }}>
                    <tr style={{ background: 'white' }}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap" style={{ color: '#2d1810' }}>题目内容</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>题干文本</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs whitespace-nowrap" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>必填</span>
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#8b6b6b' }}>人工智能的英文缩写是什么？</td>
                    </tr>
                    <tr style={{ background: 'rgba(196, 30, 58, 0.01)' }}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap" style={{ color: '#2d1810' }}>题型</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>single_choice / multiple_choice / true_false / fill_in_the_blank_single / fill_in_the_blank_multi</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs whitespace-nowrap" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>必填</span>
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#8b6b6b' }}>single_choice</td>
                    </tr>
                    <tr style={{ background: 'white' }}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap" style={{ color: '#2d1810' }}>选项 A~D</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>单选填4个选项；判断、填空留空</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs whitespace-nowrap" style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e' }}>条件</span>
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#8b6b6b' }}>AI / ML / DL / NLP</td>
                    </tr>
                    <tr style={{ background: 'rgba(196, 30, 58, 0.01)' }}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap" style={{ color: '#2d1810' }}>正确答案</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>单选填选项文本；判断填正确/错误；填空填答案</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs whitespace-nowrap" style={{ background: 'rgba(196, 30, 58, 0.08)', color: '#c41e3a' }}>必填</span>
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#8b6b6b' }}>AI</td>
                    </tr>
                    <tr style={{ background: 'white' }}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap" style={{ color: '#2d1810' }}>难度</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>easy / medium / hard，默认 medium</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs whitespace-nowrap" style={{ background: 'rgba(156, 163, 175, 0.15)', color: '#8b6b6b' }}>选填</span>
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#8b6b6b' }}>easy</td>
                    </tr>
                    <tr style={{ background: 'rgba(196, 30, 58, 0.01)' }}>
                      <td className="px-3 py-2 font-medium whitespace-nowrap" style={{ color: '#2d1810' }}>解析</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#5c4033' }}>题目解析说明，可为空</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full text-xs whitespace-nowrap" style={{ background: 'rgba(156, 163, 175, 0.15)', color: '#8b6b6b' }}>选填</span>
                      </td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: '#8b6b6b' }}>人工智能英文为 AI</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="mt-3 text-xs space-y-1" style={{ color: '#8b6b6b' }}>
                <p><i className="fas fa-lightbulb mr-1" style={{ color: '#f59e0b' }}></i><strong>提示：</strong>第一行为表头请勿删除；所有题目分值固定为 <strong>10</strong>，无需填写</p>
                <p><i className="fas fa-exclamation-circle mr-1" style={{ color: '#ef4444' }}></i><strong>注意：</strong>单选题的正确答案必须与选项文本<strong>完全匹配</strong>（去除首尾空格后比较）；判断题只能填「正确」或「错误」</p>
              </div>
            </div>
          )}

          {/* Upload Area */}
          <div
            className="mb-6 rounded-lg p-8 text-center cursor-pointer transition-all"
            style={{
              border: dragActive
                ? '2px dashed #c41e3a'
                : '2px dashed rgba(196, 30, 58, 0.3)',
              background: dragActive
                ? 'rgba(196, 30, 58, 0.03)'
                : 'rgba(196, 30, 58, 0.01)',
            }}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={handleFileChange}
              className="hidden"
            />
            <i
              className="fas fa-cloud-upload-alt text-3xl mb-3"
              style={{ color: '#c41e3a', opacity: 0.6 }}
            ></i>
            <p className="text-sm font-medium mb-1" style={{ color: '#2d1810' }}>
              {file ? file.name : '点击或拖拽上传 Excel 文件'}
            </p>
            <p className="text-xs" style={{ color: '#8b6b6b' }}>
              支持 .xlsx 格式，文件大小不超过 5MB
            </p>
          </div>

          {/* Parsing indicator */}
          {isParsing && (
            <div className="text-center py-4">
              <div
                className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 mx-auto mb-2"
                style={{ borderColor: '#c41e3a' }}
              ></div>
              <p className="text-sm" style={{ color: '#8b6b6b' }}>
                正在解析文件...
              </p>
            </div>
          )}

          {/* Preview Table */}
          {!isParsing && results.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-medium" style={{ color: '#2d1810' }}>
                  解析预览
                </h4>
                <div className="flex items-center gap-3 text-xs">
                  <span style={{ color: '#8b6b6b' }}>
                    共 <strong style={{ color: '#c41e3a' }}>{totalCount}</strong> 行
                  </span>
                  <span style={{ color: '#22c55e' }}>
                    <i className="fas fa-check-circle mr-1"></i>
                    通过 {validCount} 行
                  </span>
                  {errorCount > 0 && (
                    <span style={{ color: '#ef4444' }}>
                      <i className="fas fa-times-circle mr-1"></i>
                      错误 {errorCount} 行
                    </span>
                  )}
                </div>
              </div>

              <div
                className="overflow-auto rounded-lg border"
                style={{ borderColor: 'rgba(196, 30, 58, 0.1)', maxHeight: '360px' }}
              >
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr style={{ background: '#f9f5f5' }}>
                      <th className="px-3 py-2 font-medium text-xs" style={{ color: '#5c4033' }}>
                        行号
                      </th>
                      <th className="px-3 py-2 font-medium text-xs" style={{ color: '#5c4033' }}>
                        题目内容
                      </th>
                      <th className="px-3 py-2 font-medium text-xs" style={{ color: '#5c4033' }}>
                        题型
                      </th>
                      <th className="px-3 py-2 font-medium text-xs" style={{ color: '#5c4033' }}>
                        正确答案
                      </th>
                      <th className="px-3 py-2 font-medium text-xs" style={{ color: '#5c4033' }}>
                        难度
                      </th>
                      <th className="px-3 py-2 font-medium text-xs" style={{ color: '#5c4033' }}>
                        状态
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'rgba(196, 30, 58, 0.06)' }}>
                    {results.map((result) => {
                      const isValid = result.errors.length === 0;
                      return (
                        <tr
                          key={result.rowIndex}
                          style={{
                            background: isValid ? 'white' : 'rgba(239, 68, 68, 0.03)',
                          }}
                        >
                          <td className="px-3 py-2 text-xs" style={{ color: '#8b6b6b' }}>
                            {result.rowIndex}
                          </td>
                          <td className="px-3 py-2 max-w-xs truncate" style={{ color: '#2d1810' }}>
                            {result.question?.text || (
                              <span style={{ color: '#d4a5a5' }}>—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs">
                            {result.question ? (
                              <span
                                className="px-2 py-0.5 rounded-full text-xs"
                                style={{
                                  background: 'rgba(196, 30, 58, 0.08)',
                                  color: '#c41e3a',
                                }}
                              >
                                {TYPE_LABELS[result.question.type]}
                              </span>
                            ) : (
                              <span style={{ color: '#d4a5a5' }}>—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs" style={{ color: '#2d1810' }}>
                            {result.question?.correctAnswer || (
                              <span style={{ color: '#d4a5a5' }}>—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-xs" style={{ color: '#8b6b6b' }}>
                            {result.question
                              ? DIFFICULTY_LABELS[result.question.difficulty]
                              : '—'}
                          </td>
                          <td className="px-3 py-2">
                            {isValid ? (
                              <span className="text-xs" style={{ color: '#22c55e' }}>
                                <i className="fas fa-check mr-1"></i>通过
                              </span>
                            ) : (
                              <div className="text-xs" style={{ color: '#ef4444' }}>
                                <i className="fas fa-exclamation-triangle mr-1"></i>
                                {result.errors.join('；')}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!isParsing && file && results.length === 0 && (
            <div className="text-center py-6">
              <p className="text-sm" style={{ color: '#8b6b6b' }}>
                未检测到有效题目数据，请检查文件内容
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex justify-end gap-3 p-4"
          style={{
            borderTop: '1px solid rgba(196, 30, 58, 0.1)',
            background: '#fdf8f8',
          }}
        >
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-md text-sm font-medium transition-all"
            style={{
              background: 'white',
              color: '#5c4033',
              border: '1px solid rgba(196, 30, 58, 0.2)',
            }}
          >
            取消
          </button>
          <button
            onClick={handleImport}
            disabled={hasErrors || validCount === 0 || isImporting}
            className="px-5 py-2 rounded-md text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background:
                hasErrors || validCount === 0
                  ? '#e5e7eb'
                  : 'linear-gradient(135deg, #c41e3a 0%, #e85d75 100%)',
              color: hasErrors || validCount === 0 ? '#9ca3af' : 'white',
              boxShadow:
                hasErrors || validCount === 0
                  ? 'none'
                  : '0 4px 12px rgba(196, 30, 58, 0.3)',
            }}
          >
            {isImporting ? (
              <span className="flex items-center gap-2">
                <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                导入中...
              </span>
            ) : (
              <span>
                确认导入
                {validCount > 0 && ` (${validCount}题)`}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuestionImportDialog;
