-- 创建courses表
CREATE TABLE `courses` (
  `id` varchar(36) NOT NULL,
  `title` varchar(255) NOT NULL,
  `thumbnail` varchar(255) NOT NULL,
  `duration` int(11) NOT NULL COMMENT '总时长(秒)或文档页数',
  `author` varchar(100) NOT NULL,
  `status` enum('published','draft','processing') NOT NULL DEFAULT 'draft',
  `description` text,
  `resourceUrl` varchar(255) DEFAULT NULL,
  `type` enum('video','document') NOT NULL DEFAULT 'video',
  `fileId` varchar(36) DEFAULT NULL,
  `department` varchar(100) DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 创建user_course_records表
CREATE TABLE `user_course_records` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `course_id` varchar(36) NOT NULL,
  `total_duration` int(11) NOT NULL,
  `finished_duration` int(11) NOT NULL,
  `is_finished` tinyint(1) NOT NULL DEFAULT 0,
  `last_play_time` datetime NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 插入初始课程数据
INSERT INTO `courses` VALUES ('test-course-1', '测试课程1', 'https://via.placeholder.com/150', 3600, '管理员', 'published', '这是一个测试课程', 'https://example.com/video1.mp4', 'video', NULL, '管理部', NOW(), NOW());
INSERT INTO `courses` VALUES ('test-course-2', '测试课程2', 'https://via.placeholder.com/150', 1800, '管理员', 'published', '这是另一个测试课程', 'https://example.com/video2.mp4', 'video', NULL, '技术部', NOW(), NOW());
