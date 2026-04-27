-- 创建测试数据用于验证学习报告功能
-- 注意：此脚本假设已存在测试用户，使用第一个可用的普通用户

-- 1. 获取一个测试用户ID
DO $$
DECLARE
    test_user_id UUID;
    test_course_id UUID;
    test_exam_id UUID;
    test_result_id UUID;
    test_report_id UUID;
BEGIN
    -- 获取第一个非管理员用户作为测试用户
    SELECT id INTO test_user_id FROM users WHERE role = 'EMPLOYEE' OR role = 'USER' LIMIT 1;
    
    IF test_user_id IS NULL THEN
        RAISE EXCEPTION 'No test user found. Please create a user first.';
    END IF;
    
    RAISE NOTICE 'Using test user ID: %', test_user_id;
    
    -- 2. 创建测试课程
    INSERT INTO courses (id, title, thumbnail, duration, author, status, description, type, created_at, updated_at)
    VALUES (
        gen_random_uuid(),
        '测试课程 - 学习报告功能验证',
        '/default-course.png',
        3600,
        '测试讲师',
        'published',
        '此课程用于测试学习报告功能',
        'video',
        NOW(),
        NOW()
    )
    RETURNING id INTO test_course_id;
    
    RAISE NOTICE 'Created test course ID: %', test_course_id;
    
    -- 3. 创建测试考试
    INSERT INTO exams (id, title, course_id, user_id, total_questions, status, duration_minutes, allowed_attempts, deadline, passing_score, is_deleted, created_at, updated_at)
    VALUES (
        gen_random_uuid(),
        '测试考试 - 学习报告功能验证',
        test_course_id,
        test_user_id,
        5,
        'pending',
        30,
        3,
        NOW() + INTERVAL '7 days',
        60,
        FALSE,
        NOW(),
        NOW()
    )
    RETURNING id INTO test_exam_id;
    
    RAISE NOTICE 'Created test exam ID: %', test_exam_id;
    
    -- 4. 创建测试题目
    INSERT INTO questions (id, exam_id, question_content, question_type, options, correct_answer, score, difficulty, analysis, knowledge_point, created_at, updated_at)
    VALUES
        (gen_random_uuid(), test_exam_id, '测试题目1：以下哪个选项是正确的？', 'single', '["选项A", "选项B", "选项C", "选项D"]', '选项A', 20, 'easy', '这是测试题目1的解析', '测试知识点1', NOW(), NOW()),
        (gen_random_uuid(), test_exam_id, '测试题目2：以下哪个选项是正确的？', 'single', '["选项A", "选项B", "选项C", "选项D"]', '选项B', 20, 'medium', '这是测试题目2的解析', '测试知识点2', NOW(), NOW()),
        (gen_random_uuid(), test_exam_id, '测试题目3：以下哪个选项是正确的？', 'single', '["选项A", "选项B", "选项C", "选项D"]', '选项C', 20, 'medium', '这是测试题目3的解析', '测试知识点3', NOW(), NOW()),
        (gen_random_uuid(), test_exam_id, '测试题目4：以下哪个选项是正确的？', 'single', '["选项A", "选项B", "选项C", "选项D"]', '选项D', 20, 'hard', '这是测试题目4的解析', '测试知识点4', NOW(), NOW()),
        (gen_random_uuid(), test_exam_id, '测试题目5：以下哪个选项是正确的？', 'single', '["选项A", "选项B", "选项C", "选项D"]', '选项A', 20, 'easy', '这是测试题目5的解析', '测试知识点5', NOW(), NOW());
    
    RAISE NOTICE 'Created 5 test questions';
    
    -- 5. 创建考试结果（已通过）
    INSERT INTO exam_results (id, exam_id, user_id, score, total_score, is_passed, answers, duration_used, attempt_number, created_at, updated_at)
    VALUES (
        gen_random_uuid(),
        test_exam_id,
        test_user_id,
        80,
        100,
        TRUE,
        '{"q1": "选项A", "q2": "选项B", "q3": "选项C", "q4": "选项D", "q5": "选项A"}'::jsonb,
        1200,
        1,
        NOW(),
        NOW()
    )
    RETURNING id INTO test_result_id;
    
    RAISE NOTICE 'Created test exam result ID: %', test_result_id;
    
    -- 6. 创建学习报告
    INSERT INTO exam_learning_reports (
        id, exam_result_id, user_id, exam_id, report_content, exam_analysis, 
        learning_suggestions, weak_points, strong_points, learning_plan, 
        ai_model, ai_response_time, is_generated, generated_at, created_at, updated_at
    )
    VALUES (
        gen_random_uuid(),
        test_result_id,
        test_user_id,
        test_exam_id,
        '# 学习报告

## 考试概况
您在本次测试中取得了80分的优异成绩，成功通过考试！

## 详细分析
- 整体评价：表现良好，基础知识掌握扎实
- 得分分析：80分超过及格线60分，表现优秀
- 正确率：100%

## 学习建议
继续保持良好的学习状态，建议深入学习进阶内容。',
        '{
            "overallAssessment": "您在本次测试中表现良好，基础知识掌握扎实，能够正确回答所有测试题目。",
            "scoreAnalysis": "得分80分，超过及格线60分，表现优秀。",
            "timeAnalysis": "用时20分钟，答题节奏适中。",
            "accuracyAnalysis": "正确率100%，所有题目均回答正确。"
        }'::jsonb,
        '{
            "immediateActions": ["继续保持当前学习状态", "可以尝试更具挑战性的内容"],
            "shortTermGoals": ["深入学习相关进阶知识", "完成更多实践练习"],
            "longTermGoals": ["成为该领域的专家", "帮助其他学员学习"]
        }'::jsonb,
        '["测试知识点4"]'::jsonb,
        '["测试知识点1", "测试知识点2", "测试知识点3", "测试知识点5"]'::jsonb,
        '{
            "phase1": {
                "duration": "第1周",
                "focus": "巩固基础知识",
                "tasks": ["复习已学内容", "完成基础练习"]
            },
            "phase2": {
                "duration": "第2周",
                "focus": "进阶学习",
                "tasks": ["学习进阶内容", "完成进阶练习"]
            },
            "phase3": {
                "duration": "第3-4周",
                "focus": "综合应用",
                "tasks": ["完成综合项目", "总结学习经验"]
            }
        }'::jsonb,
        'qwen-plus',
        5000,
        TRUE,
        NOW(),
        NOW(),
        NOW()
    )
    RETURNING id INTO test_report_id;
    
    RAISE NOTICE 'Created test learning report ID: %', test_report_id;
    
    -- 输出测试数据摘要
    RAISE NOTICE '========================================';
    RAISE NOTICE '测试数据创建完成！';
    RAISE NOTICE '========================================';
    RAISE NOTICE '测试用户ID: %', test_user_id;
    RAISE NOTICE '测试课程ID: %', test_course_id;
    RAISE NOTICE '测试考试ID: %', test_exam_id;
    RAISE NOTICE '考试结果ID: %', test_result_id;
    RAISE NOTICE '学习报告ID: %', test_report_id;
    RAISE NOTICE '========================================';
    RAISE NOTICE '请使用以下信息测试学习报告API：';
    RAISE NOTICE 'GET /api/exams/learning-reports/%', test_result_id;
    RAISE NOTICE '========================================';
    
END $$;
