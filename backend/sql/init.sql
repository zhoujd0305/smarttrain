-- 创建数据库
CREATE DATABASE IF NOT EXISTS smarttrain CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE smarttrain;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    avatar VARCHAR(255) NOT NULL DEFAULT 'https://via.placeholder.com/150',
    department VARCHAR(100) NOT NULL,
    role ENUM('ADMIN', 'EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE',
    status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
    lastActive DATETIME NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 课程表
CREATE TABLE IF NOT EXISTS courses (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    thumbnail VARCHAR(255) NOT NULL,
    duration VARCHAR(50) NOT NULL,
    author VARCHAR(100) NOT NULL,
    progress INT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    status ENUM('published', 'draft', 'processing') NOT NULL DEFAULT 'draft',
    department VARCHAR(100) NULL,
    description TEXT NULL,
    resourceUrl VARCHAR(255) NULL,
    type ENUM('video', 'document') NOT NULL,
    fileId VARCHAR(36) NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 文件表
CREATE TABLE IF NOT EXISTS files (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    originalName VARCHAR(255) NOT NULL,
    path VARCHAR(255) NOT NULL,
    mimetype VARCHAR(100) NOT NULL,
    size BIGINT NOT NULL,
    url VARCHAR(255) NOT NULL,
    status ENUM('active', 'deleted') NOT NULL DEFAULT 'active',
    version INT NOT NULL DEFAULT 1,
    bucketName VARCHAR(100) NOT NULL DEFAULT 'smarttrain',
    etag VARCHAR(255) NULL,
    courseId VARCHAR(36) NULL,
    resourceType VARCHAR(50) NOT NULL,
    duration INT NULL DEFAULT 0,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 添加courses表的fileId外键约束
ALTER TABLE courses ADD CONSTRAINT fk_courses_file FOREIGN KEY (fileId) REFERENCES files(id) ON DELETE SET NULL;

-- 考试表
CREATE TABLE IF NOT EXISTS exams (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    courseId VARCHAR(36) NOT NULL,
    userId VARCHAR(36) NULL,
    score FLOAT NULL,
    totalQuestions INT NOT NULL,
    status ENUM('pending', 'completed', 'draft', 'failed') NOT NULL DEFAULT 'pending',
    dateCompleted DATETIME NULL,
    durationMinutes INT NOT NULL,
    allowedAttempts INT NOT NULL DEFAULT 3,
    attemptsUsed INT NOT NULL DEFAULT 0,
    deadline DATETIME NOT NULL,
    passingScore FLOAT NOT NULL DEFAULT 60,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 问题表
CREATE TABLE IF NOT EXISTS questions (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    examId VARCHAR(36) NOT NULL,
    text TEXT NOT NULL,
    type ENUM('single_choice', 'true_false', 'fill_in_the_blank') NOT NULL,
    options JSON NOT NULL,
    correctAnswer VARCHAR(255) NOT NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (examId) REFERENCES exams(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 通知表
CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    userId VARCHAR(36) NOT NULL,
    type ENUM('course', 'system', 'reminder', 'chat') NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    `read` BOOLEAN NOT NULL DEFAULT FALSE,
    sender VARCHAR(100) NULL,
    avatar VARCHAR(255) NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 创建索引
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_department ON users(department);
CREATE INDEX idx_courses_department ON courses(department);
CREATE INDEX idx_courses_type ON courses(type);
CREATE INDEX idx_exams_courseId ON exams(courseId);
CREATE INDEX idx_questions_examId ON questions(examId);
CREATE INDEX idx_notifications_userId ON notifications(userId);
CREATE INDEX idx_notifications_read ON notifications(`read`);

-- 插入初始数据
-- 插入管理员用户
INSERT INTO users (id, name, email, password, department, role, status)
VALUES (UUID(), 'Admin User', 'admin@example.com', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW', 'IT', 'ADMIN', 'active')
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;

-- 插入示例课程
INSERT INTO courses (id, title, thumbnail, duration, author, progress, status, department, description, resourceUrl, type)
VALUES 
(UUID(), 'AI基础入门', 'https://via.placeholder.com/300x200', '45:00', '张老师', 0, 'published', 'IT', '人工智能基础课程，介绍AI的发展历史和基本概念', 'https://example.com/video1', 'video'),
(UUID(), 'Python编程实战', 'https://via.placeholder.com/300x200', '60:00', '李老师', 0, 'published', 'IT', 'Python编程语言实战课程，适合初学者', 'https://example.com/video2', 'video')
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;

-- 插入示例考试
INSERT INTO exams (id, title, courseId, totalQuestions, status, durationMinutes, allowedAttempts, deadline, passingScore)
SELECT 
    UUID(), 
    'AI基础入门考试', 
    id, 
    10, 
    'draft', 
    30, 
    3, 
    DATE_ADD(NOW(), INTERVAL 30 DAY), 
    60
FROM courses WHERE title = 'AI基础入门'
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;

INSERT INTO exams (id, title, courseId, totalQuestions, status, durationMinutes, allowedAttempts, deadline, passingScore)
SELECT 
    UUID(), 
    'Python编程实战考试', 
    id, 
    15, 
    'draft', 
    45, 
    3, 
    DATE_ADD(NOW(), INTERVAL 30 DAY), 
    60
FROM courses WHERE title = 'Python编程实战'
ON DUPLICATE KEY UPDATE updatedAt = CURRENT_TIMESTAMP;