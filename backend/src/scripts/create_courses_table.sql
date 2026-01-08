-- 先创建courses表，不包含任何外键约束
CREATE TABLE `courses` (
  `id` varchar(36) NOT NULL,
  `title` varchar(255) NOT NULL,
  `thumbnail` varchar(255) NOT NULL,
  `duration` int(11) NOT NULL,
  `author` varchar(100) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'draft',
  `description` text,
  `resourceUrl` varchar(255) DEFAULT NULL,
  `type` varchar(20) NOT NULL DEFAULT 'video',
  `fileId` varchar(36) DEFAULT NULL,
  `department` varchar(100) DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 插入初始课程数据
INSERT INTO `courses` VALUES ('test-course-1', '测试课程1', 'https://via.placeholder.com/150', 3600, '管理员', 'published', '这是一个测试课程', 'https://example.com/video1.mp4', 'video', NULL, '管理部', NOW(), NOW());
INSERT INTO `courses` VALUES ('test-course-2', '测试课程2', 'https://via.placeholder.com/150', 1800, '管理员', 'published', '这是另一个测试课程', 'https://example.com/video2.mp4', 'video', NULL, '技术部', NOW(), NOW());
