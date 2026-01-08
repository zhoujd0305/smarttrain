-- 创建departments表
CREATE TABLE `departments` (
  `id` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `parent_id` varchar(255) DEFAULT NULL,
  `sort` int(11) DEFAULT 0,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 插入初始数据
INSERT INTO `departments` VALUES ('管理部', '管理部', NULL, 0, NOW(), NOW());
INSERT INTO `departments` VALUES ('技术部', '技术部', NULL, 1, NOW(), NOW());
INSERT INTO `departments` VALUES ('市场部', '市场部', NULL, 2, NOW(), NOW());
INSERT INTO `departments` VALUES ('销售部', '销售部', NULL, 3, NOW(), NOW());
