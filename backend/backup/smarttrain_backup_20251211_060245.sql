-- MySQL dump 10.13  Distrib 8.0.44, for Linux (x86_64)
--
-- Host: localhost    Database: smarttrain
-- ------------------------------------------------------
-- Server version	8.0.44-0ubuntu0.22.04.2

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `courses`
--

DROP TABLE IF EXISTS `courses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `courses` (
  `id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `thumbnail` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `duration` int NOT NULL,
  `author` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `resourceUrl` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'video',
  `fileId` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `department` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courses`
--

LOCK TABLES `courses` WRITE;
/*!40000 ALTER TABLE `courses` DISABLE KEYS */;
INSERT INTO `courses` VALUES ('28614f64-bde9-428c-a42c-922538e0a758','材料1','https://picsum.photos/400/225?random=document',15,'刘嘉欣','published','测试','/uploads/61e08c41-deea-48de-bb0a-4b3431fdab94.pdf','document','73c25195-f1de-4fac-aec6-7395f2520486','多元化经营','2025-12-11 13:27:23','2025-12-11 13:27:22');
/*!40000 ALTER TABLE `courses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `departments`
--

DROP TABLE IF EXISTS `departments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `departments` (
  `id` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `parent_id` varchar(255) DEFAULT NULL,
  `sort` int DEFAULT '0',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `departments`
--

LOCK TABLES `departments` WRITE;
/*!40000 ALTER TABLE `departments` DISABLE KEYS */;
INSERT INTO `departments` VALUES ('市场部','市场部',NULL,2,'2025-12-10 04:47:38','2025-12-10 04:47:38'),('技术部','技术部',NULL,1,'2025-12-10 04:47:38','2025-12-10 04:47:38'),('管理部','管理部',NULL,0,'2025-12-10 04:47:38','2025-12-10 04:47:38'),('销售部','销售部',NULL,3,'2025-12-10 04:47:38','2025-12-10 04:47:38');
/*!40000 ALTER TABLE `departments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `exams`
--

DROP TABLE IF EXISTS `exams`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `exams` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `courseId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `score` float DEFAULT NULL,
  `totalQuestions` int NOT NULL,
  `status` enum('pending','completed','draft','failed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `dateCompleted` datetime DEFAULT NULL,
  `durationMinutes` int NOT NULL,
  `allowedAttempts` int NOT NULL DEFAULT '3',
  `attemptsUsed` int NOT NULL DEFAULT '0',
  `deadline` datetime NOT NULL,
  `passingScore` float NOT NULL DEFAULT '60',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `userId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_exams_courseId` (`courseId`),
  CONSTRAINT `exams_ibfk_1` FOREIGN KEY (`courseId`) REFERENCES `courses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `exams`
--

LOCK TABLES `exams` WRITE;
/*!40000 ALTER TABLE `exams` DISABLE KEYS */;
INSERT INTO `exams` VALUES ('9bcab633-d576-11f0-9295-005056895a13','AI基础入门考试','9bca3ba0-d576-11f0-9295-005056895a13',NULL,10,'draft',NULL,30,3,0,'2026-01-09 03:16:24',60,'2025-12-10 03:16:24','2025-12-10 03:16:24',NULL),('9bcca1c8-d576-11f0-9295-005056895a13','Python编程实战考试','9bca3ddc-d576-11f0-9295-005056895a13',NULL,15,'draft',NULL,45,3,0,'2026-01-09 03:16:24',60,'2025-12-10 03:16:24','2025-12-10 03:16:24',NULL);
/*!40000 ALTER TABLE `exams` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `files`
--

DROP TABLE IF EXISTS `files`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `files` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `filename` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `originalName` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `path` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mimetype` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size` bigint NOT NULL,
  `url` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('active','deleted') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `version` int NOT NULL DEFAULT '1',
  `bucketName` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'smarttrain',
  `etag` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `courseId` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resourceType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `duration` int DEFAULT '0',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `courseId` (`courseId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `files`
--

LOCK TABLES `files` WRITE;
/*!40000 ALTER TABLE `files` DISABLE KEYS */;
INSERT INTO `files` VALUES ('1f060a23-65c8-4139-9624-09c766aff389','fbfa330195724a6dab7ac02e9901d9be.pdf','ææ2','course_0/main/fbfa330195724a6dab7ac02e9901d9be.pdf','application/pdf',2096624,'http://localhost:3002/uploads/course_0/main/fbfa330195724a6dab7ac02e9901d9be.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-11 10:09:07','2025-12-11 10:09:07'),('3671722e-6142-47f7-8fda-d479302b1bf8','e388af7450f0422d81a79f6a819a8eff.pdf','ææ1','course_0/main/e388af7450f0422d81a79f6a819a8eff.pdf','application/pdf',189031,'/uploads/course_0/main/e388af7450f0422d81a79f6a819a8eff.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-10 15:28:13','2025-12-10 15:28:13'),('38c176e8-7583-40d2-895a-688b32c8cc63','1a80ef5f59204680af79d182614e32ee.pdf','ææ1','course_0/main/1a80ef5f59204680af79d182614e32ee.pdf','application/pdf',189031,'http://localhost:3002/uploads/course_0/main/1a80ef5f59204680af79d182614e32ee.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-10 15:06:52','2025-12-10 15:06:52'),('48339402-8e31-4c11-86ad-28579de78ac8','2bcdceb724be44568757574a68426576.pdf','ææ1','course_0/main/2bcdceb724be44568757574a68426576.pdf','application/pdf',189031,'http://localhost:3002/uploads/course_0/main/2bcdceb724be44568757574a68426576.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-10 16:34:44','2025-12-10 16:34:44'),('5d9f6ba0-f651-47d0-b60c-bd13161c2362','223045a4523041e880d29da3acd6a228.pdf','ææ1','course_0/main/223045a4523041e880d29da3acd6a228.pdf','application/pdf',189031,'http://localhost:3002/uploads/course_0/main/223045a4523041e880d29da3acd6a228.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-11 10:47:24','2025-12-11 10:47:24'),('73c25195-f1de-4fac-aec6-7395f2520486','61e08c41-deea-48de-bb0a-4b3431fdab94.pdf','ææ1.pdf','61e08c41-deea-48de-bb0a-4b3431fdab94.pdf','application/pdf',189031,'/uploads/61e08c41-deea-48de-bb0a-4b3431fdab94.pdf','active',1,'local',NULL,'0','main',0,'2025-12-11 13:27:15','2025-12-11 13:27:15'),('8e55a5df-5946-486c-84e9-fe7eaac42c80','c51c875a9d194fbea29c8041969e61f2.pdf','ææ1','course_0/main/c51c875a9d194fbea29c8041969e61f2.pdf','application/pdf',189031,'http://localhost:3002/uploads/course_0/main/c51c875a9d194fbea29c8041969e61f2.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-11 10:16:14','2025-12-11 10:16:14'),('a47779cf-2dab-467f-8ff1-b62dd2f42feb','c1b9c03503a54174b13c4cbb5ed4d8bc.pdf','ææ1','course_0/main/c1b9c03503a54174b13c4cbb5ed4d8bc.pdf','application/pdf',189031,'http://localhost:3002/uploads/c1b9c03503a54174b13c4cbb5ed4d8bc.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-10 14:00:06','2025-12-10 14:00:06'),('c269079f-cb4a-4306-bb7b-a987a2ddca6f','0a53615b94614a50a005b94fb0143d01.pdf','ææ2','course_0/main/0a53615b94614a50a005b94fb0143d01.pdf','application/pdf',2096624,'http://localhost:3002/uploads/course_0/main/0a53615b94614a50a005b94fb0143d01.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-10 16:34:59','2025-12-10 16:34:59'),('e87654ab-9bc9-4e51-bef3-67dd8c9cd4fe','b064621eaee5464793837926be67bfcb.pdf','ææ2','course_0/main/b064621eaee5464793837926be67bfcb.pdf','application/pdf',2096624,'http://localhost:3002/uploads/course_0/main/b064621eaee5464793837926be67bfcb.pdf','active',1,'smarttrain',NULL,'0','main',0,'2025-12-11 10:56:20','2025-12-11 10:56:20');
/*!40000 ALTER TABLE `files` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('course','system','reminder','chat') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `read` tinyint(1) NOT NULL DEFAULT '0',
  `sender` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notifications_userId` (`userId`),
  KEY `idx_notifications_read` (`read`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `questions`
--

DROP TABLE IF EXISTS `questions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `questions` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `examId` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `text` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('single_choice','true_false','fill_in_the_blank') COLLATE utf8mb4_unicode_ci NOT NULL,
  `options` json NOT NULL,
  `correctAnswer` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_questions_examId` (`examId`),
  CONSTRAINT `questions_ibfk_1` FOREIGN KEY (`examId`) REFERENCES `exams` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `questions`
--

LOCK TABLES `questions` WRITE;
/*!40000 ALTER TABLE `questions` DISABLE KEYS */;
/*!40000 ALTER TABLE `questions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_course_records`
--

DROP TABLE IF EXISTS `user_course_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_course_records` (
  `id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `course_id` varchar(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `total_duration` int NOT NULL,
  `finished_duration` int NOT NULL,
  `is_finished` tinyint(1) NOT NULL DEFAULT '0',
  `last_play_time` datetime NOT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_course_records`
--

LOCK TABLES `user_course_records` WRITE;
/*!40000 ALTER TABLE `user_course_records` DISABLE KEYS */;
INSERT INTO `user_course_records` VALUES ('07bfed2f-ea19-4910-97c3-df20a598c95a','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','461ff2c6-1884-419d-9173-580312ebaefb',0,987,0,'2025-12-11 11:29:17','2025-12-11 10:56:27','2025-12-11 11:29:17'),('18b58c48-0ab7-46ef-8e83-8eafcd11effe','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','test-course-1',0,1801,0,'2025-12-10 15:45:25','2025-12-10 13:59:54','2025-12-10 15:45:25'),('2a0b4110-6d1c-4a25-8409-253e8109cd09','5a490181-b7dd-4089-b035-190b231861d9','28614f64-bde9-428c-a42c-922538e0a758',0,1200,0,'2025-12-11 13:37:36','2025-12-11 13:29:26','2025-12-11 13:37:36'),('4fa1e649-0841-4b64-a4e0-b3e7fef6edcd','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','c97a729c-bc0d-498f-864f-5aaa9f130307',0,4503,0,'2025-12-11 10:41:31','2025-12-11 10:16:31','2025-12-11 10:41:31'),('7471f7b8-ff86-4982-91c8-e4e3c5ccf62c','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','147a879e-ca01-4de0-b357-f6016501b986',0,2375,0,'2025-12-11 10:40:18','2025-12-11 10:16:03','2025-12-11 10:40:18'),('77e08b9a-7f55-4f3e-b402-f35006a2d771','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','a8a3f53f-ee70-4749-914b-7ade65350eba',0,919,0,'2025-12-11 09:49:31','2025-12-10 16:38:03','2025-12-11 09:49:31'),('7fc2f5a2-03f0-4e50-838d-0df7f45ec9b8','5818e083-00a9-4793-a033-bb0159d16d8d','28614f64-bde9-428c-a42c-922538e0a758',0,0,0,'2025-12-11 13:27:30','2025-12-11 13:27:30','2025-12-11 13:27:30'),('a6d006a6-c045-4272-af87-224717fdd033','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','061d2f3c-03e1-479f-900d-48b430abb49d',0,900,0,'2025-12-10 15:43:18','2025-12-10 15:28:18','2025-12-10 15:43:18'),('ba361277-7079-4146-a053-f7b7a11c01f2','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','7519fab7-aba4-47ad-966d-d65efb129484',0,291,0,'2025-12-10 14:04:50','2025-12-10 14:00:21','2025-12-10 14:04:50'),('c6debec1-9965-4300-b54d-a9d07f6297bd','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','f699aa84-8f47-4e00-aa70-c932d1e14ae4',0,31,0,'2025-12-11 10:51:31','2025-12-11 10:47:40','2025-12-11 10:51:31'),('c85eea9c-ac9a-4232-a8e9-2619dd6b3701','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','c6f25336-af28-4296-9637-4cfbffa8b64a',0,2719,0,'2025-12-10 15:28:00','2025-12-10 15:07:02','2025-12-10 15:28:00'),('c9aafa4d-9650-4714-8c6e-7f92ea9089f7','d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','3c08bdb7-4375-4edf-8c25-fd08471e8d31',0,2386,0,'2025-12-11 10:06:23','2025-12-10 16:38:06','2025-12-11 10:06:23');
/*!40000 ALTER TABLE `user_course_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `avatar` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'https://via.placeholder.com/150',
  `department` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role` enum('ENTERPRISE_ADMIN','ADMIN','EMPLOYEE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EMPLOYEE',
  `status` enum('active','suspended') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `lastActive` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_users_email` (`email`),
  KEY `idx_users_department` (`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES ('4f4570bd-b246-4e31-8954-c470ff747769','testuser2','test2@example.com','$2b$10$Jm3kZYd7Bbz/6LpawgdT/e11MNF6O3.q5mgpayTXUi8yW0GuutcwW','https://ui-avatars.com/api/?name=testuser2&background=random','舞台技术部','EMPLOYEE','active','2025-12-10 16:13:00','2025-12-10 15:53:05','2025-12-11 09:48:43'),('5818e083-00a9-4793-a033-bb0159d16d8d','刘嘉欣','test_001@newbund.com','$2b$10$GCuKjFeSR5lSDS5z5CbXyud6ea4NRFETm8LtVDKu4PYWaHZYlcQL.','https://ui-avatars.com/api/?name=%E5%88%98%E5%98%89%E6%AC%A3&background=random','多元化经营','ADMIN','active','2025-12-11 12:41:19','2025-12-10 16:07:06','2025-12-11 12:41:19'),('5a490181-b7dd-4089-b035-190b231861d9','菜菜子','cxy@123.com','$2b$10$I3mBM.bqW2C/ZFCbl/dUceF2bZCasQFGIUqcmN7ZwpAtuODKdZBbS','https://ui-avatars.com/api/?name=%E8%8F%9C%E8%8F%9C%E5%AD%90&background=random','市场部','EMPLOYEE','active',NULL,'2025-12-11 13:29:22','2025-12-11 13:38:23'),('8f874d8b-121f-48de-9960-c3be593cf8d0','testuser','test@example.com','$2b$10$dISdRgQGzt7L1F86jS5hLOl2/rA5qUj1mZd5rZf/KNuHSus45FTra','https://ui-avatars.com/api/?name=testuser&background=random','市场部','EMPLOYEE','active',NULL,'2025-12-10 14:42:17','2025-12-10 15:30:51'),('9bc9a7e4-d576-11f0-9295-005056895a13','Admin User','admin@example.com','b0.7NFcKS0t/rAcXwZoSj2uSVP5XQ7Db/tctR.8oVOQAos2W4CMB.O','https://via.placeholder.com/150','人事行政部','ADMIN','active',NULL,'2025-12-10 03:16:24','2025-12-10 15:31:00'),('d19dfcd6-aacb-4bf8-944f-3899f86e8bc0','31 Admin','31admin@newbund.com','$2b$10$IDVTaHlE2sPVyODJyKRWp.TJ3CgkuXDTdTGVnq34zcVjbouAi.4A.','https://ui-avatars.com/api/?name=31%20Admin&background=random','业务发展及合约部','ENTERPRISE_ADMIN','active','2025-12-11 13:38:10','2025-12-10 12:38:53','2025-12-11 13:38:10');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2025-12-11  6:02:45
