-- 为新产生的考试结果创建学习报告
-- 考试结果ID: 8d4ad9b5-2cae-48cb-9c88-f41ad4e1eceb

INSERT INTO exam_learning_reports (
    id, exam_result_id, user_id, exam_id, report_content, exam_analysis, 
    learning_suggestions, weak_points, strong_points, learning_plan, 
    ai_model, ai_response_time, is_generated, generated_at, created_at, updated_at
)
VALUES (
    gen_random_uuid(),
    '8d4ad9b5-2cae-48cb-9c88-f41ad4e1eceb',
    'bc564d41-3b09-45cb-99c3-71975bc726bd',
    '1d7d2c3e-adfa-4909-a9c6-43bb331e3169',
    '# 学习报告

## 考试概况
您在本次测试中取得了60分的成绩，刚好通过考试！恭喜您！

## 详细分析
- 整体评价：基础知识掌握尚可，但仍有提升空间
- 得分分析：60分刚好达到及格线，建议加强薄弱知识点的学习
- 正确率：60%（3/5题正确）

## 错题分析
您在以下题目中答错：
- 第3题：测试知识点3（正确答案：选项C）
- 第5题：测试知识点5（正确答案：选项A）

## 学习建议
建议重点复习测试知识点3和测试知识点5相关内容，巩固基础知识。',
    '{
        "overallAssessment": "您在本次测试中刚好通过，基础知识掌握尚可，但仍有较大的提升空间。",
        "scoreAnalysis": "得分60分，刚好达到及格线60分。",
        "timeAnalysis": "答题时间充足，节奏适中。",
        "accuracyAnalysis": "正确率60%，答对3题，答错2题。"
    }'::jsonb,
    '{
        "immediateActions": ["复习错题知识点", "巩固基础概念", "完成相关练习"],
        "shortTermGoals": ["掌握测试知识点3", "掌握测试知识点5"],
        "longTermGoals": ["全面提升知识掌握度", "争取下次考试达到80分以上"]
    }'::jsonb,
    '["测试知识点3", "测试知识点5"]'::jsonb,
    '["测试知识点1", "测试知识点2", "测试知识点4"]'::jsonb,
    '{
        "phase1": {
            "duration": "第1周",
            "focus": "复习错题知识点",
            "tasks": ["重新学习测试知识点3", "重新学习测试知识点5", "完成相关练习题"]
        },
        "phase2": {
            "duration": "第2周",
            "focus": "巩固提升",
            "tasks": ["综合复习所有知识点", "模拟测试"]
        },
        "phase3": {
            "duration": "第3-4周",
            "focus": "进阶学习",
            "tasks": ["学习进阶内容", "挑战更高难度题目"]
        }
    }'::jsonb,
    'qwen-plus',
    5000,
    TRUE,
    NOW(),
    NOW(),
    NOW()
);

SELECT '学习报告创建成功！' as result;
