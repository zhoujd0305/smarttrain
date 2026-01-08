CREATE DATABASE  IF NOT EXISTS `smarttrain` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `smarttrain`;
-- MySQL dump 10.13  Distrib 8.0.44, for Win64 (x86_64)
--
-- Host: localhost    Database: smarttrain
-- ------------------------------------------------------
-- Server version	8.0.44

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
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
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `title` varchar(255) NOT NULL,
  `thumbnail` varchar(255) NOT NULL,
  `duration` varchar(50) NOT NULL,
  `author` varchar(100) NOT NULL,
  `progress` int NOT NULL DEFAULT '0',
  `status` enum('published','draft','processing') NOT NULL DEFAULT 'draft',
  `department` varchar(100) DEFAULT NULL,
  `description` text,
  `resourceUrl` varchar(255) DEFAULT NULL,
  `type` enum('video','document') NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `fileId` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fileId` (`fileId`),
  CONSTRAINT `courses_ibfk_1` FOREIGN KEY (`fileId`) REFERENCES `files` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `courses`
--

LOCK TABLES `courses` WRITE;
/*!40000 ALTER TABLE `courses` DISABLE KEYS */;
INSERT INTO `courses` (`id`, `title`, `thumbnail`, `duration`, `author`, `progress`, `status`, `department`, `description`, `resourceUrl`, `type`, `createdAt`, `updatedAt`, `fileId`) VALUES ('54dddd13-90e4-4770-b5a6-521b1a808afd','晓搭帮助手册','https://picsum.photos/400/225?random=document','15','Alex Chen',0,'published',NULL,'测试','http://localhost:3002/uploads/603c1bda69a449028012ac3126ec2efb.pdf','document','2025-12-04 15:17:30','2025-12-04 16:51:34','17178a0b-facc-472c-a973-5f929cf7f75d'),('8d3bb2b4-90b8-4a51-8189-2ead0171d2ef','材料1','https://picsum.photos/400/225?random=document','15','菜心怡',0,'published','场地运营部','暂无简介','http://localhost:3002/uploads/4e9eb929bed842318cf66481fb691cfd.pdf','document','2025-12-08 16:48:16','2025-12-08 16:48:16','824fdc2d-8c2c-4199-ac04-629db85ed58b'),('8e81515c-79ca-4766-88fe-d5ee2782647e','需求规格说明书','https://picsum.photos/400/225?random=document','15','Alex Chen',0,'published','市场部','暂无简介','http://localhost:3002/uploads/df2e742498b24822ab0692d2d3722b87.pdf','document','2025-12-05 15:07:20','2025-12-05 15:07:20','f74c3abc-09c6-4112-8290-71a082715b57'),('a25fce9f-40fa-47cd-a44b-5b1a4a8ffffa','【Aone会议】产品使用指引','http://localhost:3002/uploads/3eaae40e39984824bdc2bfa6c71cc110.png','23','菜心怡',0,'published','多元化经营','测试','http://localhost:3002/uploads/27f86f1ca48944918804c8b783ccdaee.docx','document','2025-12-08 15:53:06','2025-12-08 15:53:06','79e7d4e0-886b-494d-8b16-9f8c398532d7'),('bd55accf-4a7f-4be8-aa6e-42d9b7274b80','需求规格说明书','http://localhost:3002/uploads/fe02182c828246d6adac5cd843fafb91.png','15','刘嘉欣',0,'published',NULL,'测试用','http://localhost:3002/uploads/81d77d4d307e47d59657e1c32b51f569.pdf','document','2025-12-05 14:56:02','2025-12-05 14:56:02','6d8e8bd6-c9f0-4f2a-94fa-cc2bf817a410'),('ce235209-4f4f-4dc1-8980-3c005c29998c','前滩31场地资源手册','https://picsum.photos/400/225?random=document','30','刘嘉欣',0,'published',NULL,'【测试】学员应了解前滩31现有场地资源情况','http://localhost:3002/uploads/6ff57395569746a0bc51594667179470.pdf','document','2025-12-05 10:14:52','2025-12-05 10:14:52','9e917ccb-3446-4485-912d-86c716da7f84'),('d08c9c72-b4a5-4a46-b75c-ca3c6e822dbc','【改】112901','https://picsum.photos/400/225?random=document','15 页','测试',0,'published','Human Resources','1202测试','http://localhost:3002/uploads/914a5f98-debb-4af3-9b76-4d2df23db063.pptx','document','2025-12-02 15:58:16','2025-12-02 15:58:16','bccdd760-4742-4169-bceb-4e476d28b73c'),('f9d6f270-8c60-4058-b3a8-8d240a172bb4','现有数字人形象','http://localhost:3002/uploads/9bc8832b8e7e40f5a58e9c0768483a60.png','15','Alex Chen',0,'published',NULL,'测试','http://localhost:3002/uploads/43ac59f19c854d6db25463cbd9e73e43.pdf','document','2025-12-05 10:56:47','2025-12-05 10:56:47','23d6411c-dd8a-46ee-8f9b-2af359828f06');
/*!40000 ALTER TABLE `courses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `departments`
--

DROP TABLE IF EXISTS `departments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `departments` (
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `name` varchar(100) NOT NULL,
  `parent_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  `sort` int NOT NULL DEFAULT '0',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `parent_id` (`parent_id`),
  CONSTRAINT `departments_ibfk_1` FOREIGN KEY (`parent_id`) REFERENCES `departments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `departments`
--

LOCK TABLES `departments` WRITE;
/*!40000 ALTER TABLE `departments` DISABLE KEYS */;
INSERT INTO `departments` (`id`, `name`, `parent_id`, `sort`, `createdAt`, `updatedAt`) VALUES ('1c168efd-557c-4456-a0a7-f513212b541d','市场部',NULL,4,'2025-12-04 14:37:40','2025-12-04 14:37:40'),('24075638-c0e3-43aa-af31-c11189275549','财务部',NULL,5,'2025-12-04 14:37:40','2025-12-04 14:37:40'),('7e5117d4-2cfd-4ed0-b51d-470b6ce20351','IT部门',NULL,2,'2025-12-04 14:37:40','2025-12-04 14:37:40'),('951d7283-7ba5-4e36-9ccd-5b583662e940','管理部',NULL,6,'2025-12-04 14:37:40','2025-12-04 14:37:40'),('b3e1a9ed-7744-4037-9cab-b56435277bdf','人力资源部',NULL,1,'2025-12-04 14:37:40','2025-12-04 14:37:40'),('f32108d4-7ab1-4bff-b78e-69c571e3396c','销售部',NULL,3,'2025-12-04 14:37:40','2025-12-04 14:37:40');
/*!40000 ALTER TABLE `departments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `exams`
--

DROP TABLE IF EXISTS `exams`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `exams` (
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `title` varchar(255) NOT NULL,
  `courseId` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `score` float DEFAULT NULL,
  `totalQuestions` int NOT NULL,
  `status` enum('pending','completed','draft','failed') NOT NULL DEFAULT 'pending',
  `dateCompleted` datetime DEFAULT NULL,
  `durationMinutes` int NOT NULL,
  `allowedAttempts` int NOT NULL DEFAULT '3',
  `attemptsUsed` int NOT NULL DEFAULT '0',
  `deadline` datetime NOT NULL,
  `passingScore` float NOT NULL DEFAULT '60',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `userId` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `courseId` (`courseId`),
  KEY `userId` (`userId`),
  CONSTRAINT `exams_ibfk_37` FOREIGN KEY (`courseId`) REFERENCES `courses` (`id`),
  CONSTRAINT `exams_ibfk_38` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `exams`
--

LOCK TABLES `exams` WRITE;
/*!40000 ALTER TABLE `exams` DISABLE KEYS */;
INSERT INTO `exams` (`id`, `title`, `courseId`, `score`, `totalQuestions`, `status`, `dateCompleted`, `durationMinutes`, `allowedAttempts`, `attemptsUsed`, `deadline`, `passingScore`, `createdAt`, `updatedAt`, `userId`) VALUES ('965d65a8-57e6-496b-910b-d6a46bea5fc3','晓搭帮助手册 - 结课测试','54dddd13-90e4-4770-b5a6-521b1a808afd',100,5,'completed','2025-12-04 16:51:58',30,4,1,'2026-01-04 08:00:00',60,'2025-12-04 16:51:34','2025-12-04 16:51:58',NULL),('b6e892a0-646f-4f30-bff3-3f112c227675','需求规格说明书 - 结课测试','bd55accf-4a7f-4be8-aa6e-42d9b7274b80',0,5,'pending','2025-12-08 09:56:31',30,3,1,'2026-01-05 08:00:00',79,'2025-12-05 14:56:02','2025-12-08 09:56:31',NULL),('e1b16eea-9ad6-49a7-aed2-9c7060551261','【Aone会议】产品使用指引 - 结课测试','a25fce9f-40fa-47cd-a44b-5b1a4a8ffffa',80,5,'completed','2025-12-09 12:16:39',90,3,1,'2026-01-08 08:00:00',80,'2025-12-08 15:53:07','2025-12-09 12:16:39',NULL);
/*!40000 ALTER TABLE `exams` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `files`
--

DROP TABLE IF EXISTS `files`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `files` (
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `filename` varchar(255) NOT NULL,
  `path` varchar(255) NOT NULL,
  `mimetype` varchar(100) NOT NULL,
  `size` bigint NOT NULL,
  `url` varchar(255) NOT NULL,
  `status` enum('active','deleted') NOT NULL DEFAULT 'active',
  `version` int NOT NULL DEFAULT '1',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `originalName` varchar(255) NOT NULL,
  `bucketName` varchar(100) NOT NULL DEFAULT 'smarttrain',
  `etag` varchar(255) DEFAULT NULL,
  `courseId` int NOT NULL,
  `resourceType` varchar(50) NOT NULL,
  `duration` int DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `files`
--

LOCK TABLES `files` WRITE;
/*!40000 ALTER TABLE `files` DISABLE KEYS */;
INSERT INTO `files` (`id`, `filename`, `path`, `mimetype`, `size`, `url`, `status`, `version`, `createdAt`, `updatedAt`, `originalName`, `bucketName`, `etag`, `courseId`, `resourceType`, `duration`) VALUES ('1585799f-6da9-4517-b8ac-25bafd1bffc9','6d6d09cf01ef4d218029fbf1c21cd6c1.png','course_0/thumbnail/6d6d09cf01ef4d218029fbf1c21cd6c1.png','image/png',3472597,'http://localhost:3002/uploads/6d6d09cf01ef4d218029fbf1c21cd6c1.png','active',1,'2025-12-05 14:49:29','2025-12-05 14:49:29','æ°å­äºº','smarttrain',NULL,0,'thumbnail',0),('17178a0b-facc-472c-a973-5f929cf7f75d','603c1bda69a449028012ac3126ec2efb.pdf','course_NaN/undefined/603c1bda69a449028012ac3126ec2efb.pdf','application/pdf',17560806,'http://localhost:3002/uploads/603c1bda69a449028012ac3126ec2efb.pdf','active',1,'2025-12-04 15:17:22','2025-12-04 15:17:22','ææ­å¸®å©æå','smarttrain',NULL,0,'undefined',0),('18a62bb9-a6ed-4cb2-a978-ea578b99e725','f4d6354049954cceac9d740e5e6d5acf.pptx','course_NaN/undefined/f4d6354049954cceac9d740e5e6d5acf.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation',277619,'http://localhost:3002/uploads/f4d6354049954cceac9d740e5e6d5acf.pptx','active',1,'2025-12-04 15:19:04','2025-12-04 15:19:04','ãæ¹ã112901','smarttrain',NULL,0,'undefined',0),('23d6411c-dd8a-46ee-8f9b-2af359828f06','43ac59f19c854d6db25463cbd9e73e43.pdf','course_0/main/43ac59f19c854d6db25463cbd9e73e43.pdf','application/pdf',199674,'http://localhost:3002/uploads/43ac59f19c854d6db25463cbd9e73e43.pdf','active',1,'2025-12-05 10:39:37','2025-12-05 10:39:37','ç°ææ°å­äººå½¢è±¡','smarttrain',NULL,0,'main',0),('349f56ea-f825-4491-a93c-5c7960ebfe5a','1440d57306b0455ba6a25c5259837cf8.pptx','course_NaN/undefined/1440d57306b0455ba6a25c5259837cf8.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation',125317888,'http://localhost:3002/uploads/1440d57306b0455ba6a25c5259837cf8.pptx','active',1,'2025-12-04 14:02:27','2025-12-04 14:02:27','ååæ¬£èªæä»ç»','smarttrain',NULL,0,'undefined',0),('35021b8d-75c5-4668-9a98-7c07a416551e','251864429b704067b9959c8e493e3a10.pdf','course_0/main/251864429b704067b9959c8e493e3a10.pdf','application/pdf',2096624,'http://localhost:3002/uploads/251864429b704067b9959c8e493e3a10.pdf','active',1,'2025-12-08 16:59:39','2025-12-08 16:59:39','ææ2','smarttrain',NULL,0,'main',0),('3a63f165-be90-4ac6-9ee6-4fc26037fbac','8e4e9854-a606-429c-96a5-f7d9fe3369bb.pdf','courses/videos/8e4e9854-a606-429c-96a5-f7d9fe3369bb.pdf','application/pdf',840627,'http://localhost:3002/uploads/8e4e9854-a606-429c-96a5-f7d9fe3369bb.pdf','active',1,'2025-12-02 15:44:46','2025-12-02 15:44:46','ãå³ä¿ãä¸æµ·çµä¿¡ç¦å©æ´»å¨æä½æå¼2025.pdf','smarttrain',NULL,0,'',0),('43d80769-ec2b-44e7-b4ed-c0e193cb2d4a','e9f8351127ae4986ad7064e6880587b7.pdf','course_NaN/undefined/e9f8351127ae4986ad7064e6880587b7.pdf','application/pdf',342740,'http://localhost:3002/uploads/e9f8351127ae4986ad7064e6880587b7.pdf','active',1,'2025-12-05 10:24:31','2025-12-05 10:24:31','éä»¶2 SOPåæ§ææ è·¨é¨é¨å·¥ä½è¾¾æ æ£æ¥æåè¡¨','smarttrain',NULL,0,'undefined',0),('4daa2332-258c-4722-be9f-c6ecdde852f4','3eaae40e39984824bdc2bfa6c71cc110.png','course_0/thumbnail/3eaae40e39984824bdc2bfa6c71cc110.png','image/png',234514,'http://localhost:3002/uploads/3eaae40e39984824bdc2bfa6c71cc110.png','active',1,'2025-12-08 15:51:08','2025-12-08 15:51:08','demohr','smarttrain',NULL,0,'thumbnail',0),('53efdf86-7eba-45b1-84e7-409269878c60','87a89992-16a7-4169-a35e-0437f96735f8.pdf','courses/videos/87a89992-16a7-4169-a35e-0437f96735f8.pdf','application/pdf',581674,'http://localhost:3002/uploads/87a89992-16a7-4169-a35e-0437f96735f8.pdf','active',1,'2025-12-02 14:53:30','2025-12-02 14:53:30','å¤©ç¿¼äºä»ä¸èè®¤è¯èè¯å¤§çº²V3.2.1.pdf','smarttrain',NULL,0,'',0),('55e9f0b1-4986-486a-94b4-63a0cdc3d7ea','9bc8832b8e7e40f5a58e9c0768483a60.png','course_0/thumbnail/9bc8832b8e7e40f5a58e9c0768483a60.png','image/png',3472597,'http://localhost:3002/uploads/9bc8832b8e7e40f5a58e9c0768483a60.png','active',1,'2025-12-05 10:56:41','2025-12-05 10:56:41','æ°å­äºº','smarttrain',NULL,0,'thumbnail',0),('6231853a-6d82-44ed-8144-4d08b8b992e2','ååæ¬£-èªæä»ç».pdf','D:\\31\\smarttrain-2511-v0\\backend\\uploads\\ååæ¬£-èªæä»ç»-6758081b-fad6-4937-ba2c-4ea9be393081.pdf','application/pdf',2925221,'http://localhost:3002/uploads/ååæ¬£-èªæä»ç»-6758081b-fad6-4937-ba2c-4ea9be393081.pdf','active',1,'2025-11-28 11:19:12','2025-11-28 11:19:12','','smarttrain',NULL,0,'',0),('63929cdd-7ee4-4dd9-ab01-7ec8ac227905','5b7e787e-58ef-4376-9dff-2e3f3577ff95.pdf','courses/videos/5b7e787e-58ef-4376-9dff-2e3f3577ff95.pdf','application/pdf',5005270,'http://localhost:3002/uploads/5b7e787e-58ef-4376-9dff-2e3f3577ff95.pdf','active',1,'2025-12-02 15:24:57','2025-12-02 15:24:57','è¯¾ç¨è®²ä¹.pdf','smarttrain',NULL,0,'',0),('689ffa57-9f81-4967-ba26-2e143986f262','aa87f1980b18448095743f76df6d1296.pdf','course_0/main/aa87f1980b18448095743f76df6d1296.pdf','application/pdf',2096624,'http://localhost:3002/uploads/aa87f1980b18448095743f76df6d1296.pdf','active',1,'2025-12-08 16:57:16','2025-12-08 16:57:16','ææ2','smarttrain',NULL,0,'main',0),('6c2eba68-a9ae-458b-ba23-6f9e2a9bf452','fea1e095-ae5f-41d0-997a-8bae43d3105c.mp4','courses/videos/fea1e095-ae5f-41d0-997a-8bae43d3105c.mp4','video/mp4',1920306,'http://localhost:3002/uploads/fea1e095-ae5f-41d0-997a-8bae43d3105c.mp4','active',1,'2025-12-02 16:09:02','2025-12-02 16:09:02','æ°å­å§åº.mp4','smarttrain',NULL,0,'',0),('6d8e8bd6-c9f0-4f2a-94fa-cc2bf817a410','81d77d4d307e47d59657e1c32b51f569.pdf','course_0/main/81d77d4d307e47d59657e1c32b51f569.pdf','application/pdf',57073,'http://localhost:3002/uploads/81d77d4d307e47d59657e1c32b51f569.pdf','active',1,'2025-12-05 14:53:23','2025-12-05 14:53:23','éæ±è§æ ¼è¯´æä¹¦','smarttrain',NULL,0,'main',0),('73cc4f8d-5b89-46bb-8d23-134076248c48','9f8a0999-820c-448a-8bba-7b7fbecc8abe.pdf','courses/videos/9f8a0999-820c-448a-8bba-7b7fbecc8abe.pdf','application/pdf',1198802,'http://localhost:3002/uploads/9f8a0999-820c-448a-8bba-7b7fbecc8abe.pdf','active',1,'2025-12-02 15:43:47','2025-12-02 15:43:47','çè®º-å®è®­å¹³å°çæ¬.pdf','smarttrain',NULL,0,'',0),('79e7d4e0-886b-494d-8b16-9f8c398532d7','27f86f1ca48944918804c8b783ccdaee.docx','course_0/main/27f86f1ca48944918804c8b783ccdaee.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',6710995,'http://localhost:3002/uploads/27f86f1ca48944918804c8b783ccdaee.docx','active',1,'2025-12-08 15:50:35','2025-12-08 15:50:35','ãAoneä¼è®®ãäº§åä½¿ç¨æå¼','smarttrain',NULL,0,'main',0),('824fdc2d-8c2c-4199-ac04-629db85ed58b','4e9eb929bed842318cf66481fb691cfd.pdf','course_0/main/4e9eb929bed842318cf66481fb691cfd.pdf','application/pdf',189031,'http://localhost:3002/uploads/4e9eb929bed842318cf66481fb691cfd.pdf','active',1,'2025-12-08 16:47:33','2025-12-08 16:47:33','ææ1','smarttrain',NULL,0,'main',0),('8b64ae4a-7f3a-49a0-b69d-725391e7d7a7','ååæ¬£-èªæä»ç».pdf','D:\\31\\smarttrain-2511-v0\\backend\\uploads\\ååæ¬£-èªæä»ç»-1a198b29-3c6e-42c1-8c57-71b61137f7c9.pdf','application/pdf',2925221,'http://localhost:3002/uploads/ååæ¬£-èªæä»ç»-1a198b29-3c6e-42c1-8c57-71b61137f7c9.pdf','active',1,'2025-11-28 11:14:26','2025-11-28 11:14:26','','smarttrain',NULL,0,'',0),('91bc83a4-ae69-4db7-bcdc-e7e0411bfc71','8ac761741fe7491fb855fa3844fd7961.mp4','course_0/main/8ac761741fe7491fb855fa3844fd7961.mp4','video/mp4',14309562,'http://localhost:3002/uploads/8ac761741fe7491fb855fa3844fd7961.mp4','active',1,'2025-12-05 10:39:22','2025-12-05 10:39:22','Demoè§é¢','smarttrain',NULL,0,'main',0),('994246f9-aa75-4d82-99f1-f174e92ea1e7','d8986698a75f4ca78d70642af133b74d.pdf','course_0/main/d8986698a75f4ca78d70642af133b74d.pdf','application/pdf',189031,'http://localhost:3002/uploads/d8986698a75f4ca78d70642af133b74d.pdf','active',1,'2025-12-08 16:56:54','2025-12-08 16:56:54','ææ1','smarttrain',NULL,0,'main',0),('9e917ccb-3446-4485-912d-86c716da7f84','6ff57395569746a0bc51594667179470.pdf','course_NaN/undefined/6ff57395569746a0bc51594667179470.pdf','application/pdf',65988379,'http://localhost:3002/uploads/6ff57395569746a0bc51594667179470.pdf','active',1,'2025-12-05 10:12:17','2025-12-05 10:12:17','åºå°èµæºæåCN-20230522-v7','smarttrain',NULL,0,'undefined',0),('bb73ac10-c9b8-4904-ada6-1995e1ed68e5','4b3ca5a4-92d6-46bd-ab79-2edd59f3f7f5.mp4','courses/videos/4b3ca5a4-92d6-46bd-ab79-2edd59f3f7f5.mp4','video/mp4',16536246,'http://localhost:3002/uploads/4b3ca5a4-92d6-46bd-ab79-2edd59f3f7f5.mp4','active',1,'2025-12-02 16:08:40','2025-12-02 16:08:40','demo1015.mp4','smarttrain',NULL,0,'',0),('bccdd760-4742-4169-bceb-4e476d28b73c','914a5f98-debb-4af3-9b76-4d2df23db063.pptx','courses/videos/914a5f98-debb-4af3-9b76-4d2df23db063.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation',277619,'http://localhost:3002/uploads/914a5f98-debb-4af3-9b76-4d2df23db063.pptx','active',1,'2025-12-02 15:58:03','2025-12-02 15:58:03','ãæ¹ã112901.pptx','smarttrain',NULL,0,'',0),('c5607f13-87a7-47f8-b002-c0bf2c4ad69f','fe02182c828246d6adac5cd843fafb91.png','course_0/thumbnail/fe02182c828246d6adac5cd843fafb91.png','image/png',280692,'http://localhost:3002/uploads/fe02182c828246d6adac5cd843fafb91.png','active',1,'2025-12-05 14:53:39','2025-12-05 14:53:39','31','smarttrain',NULL,0,'thumbnail',0),('c59ad614-63d9-4cc8-832f-55aeeef543dc','0aa0107d-ac47-4a08-af6a-93be750283d4.pdf','courses/videos/0aa0107d-ac47-4a08-af6a-93be750283d4.pdf','application/pdf',5005270,'http://localhost:3002/uploads/0aa0107d-ac47-4a08-af6a-93be750283d4.pdf','active',1,'2025-12-02 15:03:32','2025-12-02 15:03:32','è¯¾ç¨è®²ä¹.pdf','smarttrain',NULL,0,'',0),('cac5fdcd-9a14-4ad3-89e1-cb27a3656619','a8d8ddd2cdb049b68e0370a586c31827.pptx','course_NaN/undefined/a8d8ddd2cdb049b68e0370a586c31827.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation',277619,'http://localhost:3002/uploads/a8d8ddd2cdb049b68e0370a586c31827.pptx','active',1,'2025-12-04 15:20:04','2025-12-04 15:20:04','ãæ¹ã112901','smarttrain',NULL,0,'undefined',0),('cd1e6c56-666c-4bf4-bd3b-95b5dd74c351','2082e5ed0b2847fcb908c836dc5b0002.pdf','course_0/main/2082e5ed0b2847fcb908c836dc5b0002.pdf','application/pdf',57073,'http://localhost:3002/uploads/2082e5ed0b2847fcb908c836dc5b0002.pdf','active',1,'2025-12-05 14:49:14','2025-12-05 14:49:14','éæ±è§æ ¼è¯´æä¹¦','smarttrain',NULL,0,'main',0),('e74a745a-ab78-4a64-8514-841e32cbb371','db51af4f-29e4-4451-ac4a-c131e4422f06.mp4','courses/videos/db51af4f-29e4-4451-ac4a-c131e4422f06.mp4','video/mp4',4690144,'http://localhost:3002/uploads/db51af4f-29e4-4451-ac4a-c131e4422f06.mp4','active',1,'2025-12-02 16:15:48','2025-12-02 16:15:48','KSç¥è¯åºdemo.mp4','smarttrain',NULL,0,'',0),('ea347b5e-9d06-490d-90f8-b3eb285d29d5','ååæ¬£-èªæä»ç».pdf','D:\\31\\smarttrain-2511-v0\\backend\\uploads\\36f67edc-fd0b-4a81-950a-e0c35e304113.pdf','application/pdf',2925221,'http://localhost:3002/uploads/36f67edc-fd0b-4a81-950a-e0c35e304113.pdf','active',1,'2025-11-28 11:51:28','2025-11-28 11:51:28','','smarttrain',NULL,0,'',0),('ed5874cc-d2d7-4da1-81b6-231f597f5f51','b8f56301-992b-4c2e-8692-fd68b165de76.pdf','courses/videos/b8f56301-992b-4c2e-8692-fd68b165de76.pdf','application/pdf',789309,'http://localhost:3002/uploads/b8f56301-992b-4c2e-8692-fd68b165de76.pdf','active',1,'2025-12-02 15:17:07','2025-12-02 15:17:07','äººå·¥æºè½è®­ç»å¸ä¸çº§çè®ºï¼å¸¦ç­æ¡ï¼.pdf','smarttrain',NULL,0,'',0),('f74c3abc-09c6-4112-8290-71a082715b57','df2e742498b24822ab0692d2d3722b87.pdf','course_0/main/df2e742498b24822ab0692d2d3722b87.pdf','application/pdf',57073,'http://localhost:3002/uploads/df2e742498b24822ab0692d2d3722b87.pdf','active',1,'2025-12-05 15:07:14','2025-12-05 15:07:14','éæ±è§æ ¼è¯´æä¹¦','smarttrain',NULL,0,'main',0);
/*!40000 ALTER TABLE `files` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `userId` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `type` enum('course','system','reminder','chat') NOT NULL,
  `title` varchar(255) NOT NULL,
  `content` text NOT NULL,
  `read` tinyint(1) NOT NULL DEFAULT '0',
  `sender` varchar(100) DEFAULT NULL,
  `avatar` varchar(255) DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `userId` (`userId`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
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
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `examId` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `text` text NOT NULL,
  `type` enum('single_choice','true_false','fill_in_the_blank') NOT NULL,
  `options` json NOT NULL,
  `correctAnswer` varchar(255) NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `examId` (`examId`),
  CONSTRAINT `questions_ibfk_1` FOREIGN KEY (`examId`) REFERENCES `exams` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `questions`
--

LOCK TABLES `questions` WRITE;
/*!40000 ALTER TABLE `questions` DISABLE KEYS */;
INSERT INTO `questions` (`id`, `examId`, `text`, `type`, `options`, `correctAnswer`, `createdAt`, `updatedAt`) VALUES ('17648382250620','965d65a8-57e6-496b-910b-d6a46bea5fc3','“晓搭帮助手册”的主要目的是什么？','single_choice','[\"培训新员工\", \"提供故障排除步骤\", \"概述公司政策\", \"解释软件功能\"]','解释软件功能','2025-12-04 16:51:34','2025-12-04 16:51:34'),('17648382250621','965d65a8-57e6-496b-910b-d6a46bea5fc3','在“晓搭帮助手册”中，哪个功能用于团队协作？','single_choice','[\"任务分配\", \"文件存储\", \"日历管理\", \"实时聊天\"]','实时聊天','2025-12-04 16:51:34','2025-12-04 16:51:34'),('17648382250622','965d65a8-57e6-496b-910b-d6a46bea5fc3','使用“晓搭帮助手册”时，遇到技术问题应首先查看哪个部分？','single_choice','[\"常见问题\", \"用户指南\", \"更新日志\", \"联系支持\"]','常见问题','2025-12-04 16:51:34','2025-12-04 16:51:34'),('17648382250623','965d65a8-57e6-496b-910b-d6a46bea5fc3','“晓搭帮助手册”仅适用于管理员用户。','true_false','[\"正确\", \"错误\"]','错误','2025-12-04 16:51:34','2025-12-04 16:51:34'),('17648382250624','965d65a8-57e6-496b-910b-d6a46bea5fc3','要创建新项目，用户需要在“晓搭帮助手册”中查找____流程。','fill_in_the_blank','[]','项目设置','2025-12-04 16:51:34','2025-12-04 16:51:34'),('17649177528890','b6e892a0-646f-4f30-bff3-3f112c227675','需求规格说明书的主要目的是什么？','single_choice','[\"描述系统的技术架构\", \"定义系统必须完成的功能和性能\", \"制定项目预算\", \"规划用户培训计划\"]','定义系统必须完成的功能和性能','2025-12-05 14:56:02','2025-12-05 14:56:02'),('17649177528891','b6e892a0-646f-4f30-bff3-3f112c227675','需求规格说明书中通常不包括以下哪一项？','single_choice','[\"功能需求\", \"非功能需求\", \"项目进度表\", \"用户界面设计\"]','项目进度表','2025-12-05 14:56:02','2025-12-05 14:56:02'),('17649177528892','b6e892a0-646f-4f30-bff3-3f112c227675','在需求规格说明书中，哪个部分通常描述系统的可靠性、可用性等要求？','single_choice','[\"功能需求\", \"非功能需求\", \"项目范围\", \"用户故事\"]','非功能需求','2025-12-05 14:56:02','2025-12-05 14:56:02'),('17649177528893','b6e892a0-646f-4f30-bff3-3f112c227675','需求规格说明书需要所有相关干系人评审并确认。','true_false','[\"正确\", \"错误\"]','正确','2025-12-05 14:56:02','2025-12-05 14:56:02'),('17649177528894','b6e892a0-646f-4f30-bff3-3f112c227675','需求规格说明书应避免使用模糊术语，确保需求的____。','fill_in_the_blank','[]','可验证性','2025-12-05 14:56:02','2025-12-05 14:56:02'),('17651803722880','e1b16eea-9ad6-49a7-aed2-9c7060551261','在Aone会议中，推荐邀请参与者的方式是什么？','single_choice','[\"通过邮件链接\", \"通过日历集成\", \"分享会议ID\", \"以上所有\"]','以上所有','2025-12-08 15:53:07','2025-12-08 15:53:07'),('17651803722881','e1b16eea-9ad6-49a7-aed2-9c7060551261','Aone会议中哪个功能允许您录制会议？','single_choice','[\"屏幕共享\", \"录制按钮\", \"聊天功能\", \"投票功能\"]','录制按钮','2025-12-08 15:53:07','2025-12-08 15:53:07'),('17651803722882','e1b16eea-9ad6-49a7-aed2-9c7060551261','如何在Aone会议中安全地共享敏感文档？','single_choice','[\"直接拖拽到聊天框\", \"使用文件共享功能并设置权限\", \"通过电子邮件发送\", \"上传到公共云盘\"]','使用文件共享功能并设置权限','2025-12-08 15:53:07','2025-12-08 15:53:07'),('17651803722883','e1b16eea-9ad6-49a7-aed2-9c7060551261','在Aone会议中，主持人可以随时结束所有参与者的会议连接。','true_false','[\"正确\", \"错误\"]','正确','2025-12-08 15:53:07','2025-12-08 15:53:07'),('17651803722884','e1b16eea-9ad6-49a7-aed2-9c7060551261','要使用Aone会议中的屏幕共享功能，首先需要点击____按钮。','fill_in_the_blank','[]','共享屏幕','2025-12-08 15:53:07','2025-12-08 15:53:07');
/*!40000 ALTER TABLE `questions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_course_records`
--

DROP TABLE IF EXISTS `user_course_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_course_records` (
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `user_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `course_id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `total_duration` int NOT NULL COMMENT '课程总时长(秒)',
  `finished_duration` int NOT NULL DEFAULT '0' COMMENT '已看时长(秒，用于断点续播)',
  `is_finished` tinyint(1) NOT NULL DEFAULT '0' COMMENT '是否已完成',
  `last_play_time` datetime DEFAULT NULL COMMENT '最后学习时间',
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_user_course` (`user_id`,`course_id`),
  KEY `course_id` (`course_id`),
  CONSTRAINT `user_course_records_ibfk_123` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `user_course_records_ibfk_124` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_course_records`
--

LOCK TABLES `user_course_records` WRITE;
/*!40000 ALTER TABLE `user_course_records` DISABLE KEYS */;
INSERT INTO `user_course_records` (`id`, `user_id`, `course_id`, `total_duration`, `finished_duration`, `is_finished`, `last_play_time`, `createdAt`, `updatedAt`) VALUES ('25a1781f-fb80-4fc8-bea5-8446ea3b82e7','42dfc356-c580-4dd6-9337-7de95f6c5223','bd55accf-4a7f-4be8-aa6e-42d9b7274b80',0,2,0,'2025-12-09 12:06:46','2025-12-09 12:06:43','2025-12-09 12:06:46'),('25ceb084-d847-4427-8670-f37c9497adca','42dfc356-c580-4dd6-9337-7de95f6c5223','a25fce9f-40fa-47cd-a44b-5b1a4a8ffffa',0,740,0,'2025-12-09 12:06:42','2025-12-08 15:53:39','2025-12-09 12:06:42'),('2b770bea-8681-452a-809c-3a15b73cb642','42dfc356-c580-4dd6-9337-7de95f6c5223','8e81515c-79ca-4766-88fe-d5ee2782647e',0,1132,0,'2025-12-09 12:15:20','2025-12-09 12:06:13','2025-12-09 12:15:20'),('3584046a-7b10-45c1-87c1-546651470bf8','373402b3-0adf-490a-90bf-ed58ec0b642c','8d3bb2b4-90b8-4a51-8189-2ead0171d2ef',0,1803,0,'2025-12-09 12:31:50','2025-12-09 12:16:50','2025-12-09 12:31:50'),('707a56cb-aac4-4ef3-a019-cd528015d337','42dfc356-c580-4dd6-9337-7de95f6c5223','8d3bb2b4-90b8-4a51-8189-2ead0171d2ef',0,18789,0,'2025-12-09 12:06:51','2025-12-09 10:58:59','2025-12-09 12:06:51'),('9939a7eb-6f5f-4b75-b56b-7652ad8a3909','373402b3-0adf-490a-90bf-ed58ec0b642c','d08c9c72-b4a5-4a46-b75c-ca3c6e822dbc',0,0,0,'2025-12-09 12:31:29','2025-12-09 12:31:29','2025-12-09 12:31:29'),('9ce3de76-32c7-48f2-8ec8-9de994b02aa4','373402b3-0adf-490a-90bf-ed58ec0b642c','8e81515c-79ca-4766-88fe-d5ee2782647e',0,1,0,'2025-12-09 12:31:20','2025-12-09 12:31:19','2025-12-09 12:31:20'),('e2e50771-6718-4f4b-b726-b3f56299c31c','373402b3-0adf-490a-90bf-ed58ec0b642c','54dddd13-90e4-4770-b5a6-521b1a808afd',0,1212,0,'2025-12-09 12:31:25','2025-12-09 12:17:47','2025-12-09 12:31:25'),('ef80bb8a-e191-41f1-8bdb-d1f5afb504e3','42dfc356-c580-4dd6-9337-7de95f6c5223','54dddd13-90e4-4770-b5a6-521b1a808afd',0,827,0,'2025-12-09 12:33:36','2025-12-09 12:05:46','2025-12-09 12:33:36');
/*!40000 ALTER TABLE `user_course_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `avatar` varchar(255) NOT NULL DEFAULT 'https://via.placeholder.com/150',
  `department` varchar(100) NOT NULL,
  `role` enum('ENTERPRISE_ADMIN','ADMIN','EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE',
  `status` enum('active','suspended') NOT NULL DEFAULT 'active',
  `lastActive` datetime DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `salt` varchar(255) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `is_lock` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `email_2` (`email`),
  UNIQUE KEY `email_3` (`email`),
  UNIQUE KEY `email_4` (`email`),
  UNIQUE KEY `email_5` (`email`),
  UNIQUE KEY `email_6` (`email`),
  UNIQUE KEY `email_7` (`email`),
  UNIQUE KEY `email_8` (`email`),
  UNIQUE KEY `email_9` (`email`),
  UNIQUE KEY `email_10` (`email`),
  UNIQUE KEY `email_11` (`email`),
  UNIQUE KEY `email_12` (`email`),
  UNIQUE KEY `email_13` (`email`),
  UNIQUE KEY `email_14` (`email`),
  UNIQUE KEY `email_15` (`email`),
  UNIQUE KEY `email_16` (`email`),
  UNIQUE KEY `email_17` (`email`),
  UNIQUE KEY `email_18` (`email`),
  UNIQUE KEY `email_19` (`email`),
  UNIQUE KEY `email_20` (`email`),
  UNIQUE KEY `email_21` (`email`),
  UNIQUE KEY `email_22` (`email`),
  UNIQUE KEY `email_23` (`email`),
  UNIQUE KEY `email_24` (`email`),
  UNIQUE KEY `email_25` (`email`),
  UNIQUE KEY `email_26` (`email`),
  UNIQUE KEY `email_27` (`email`),
  UNIQUE KEY `email_28` (`email`),
  UNIQUE KEY `email_29` (`email`),
  UNIQUE KEY `email_30` (`email`),
  UNIQUE KEY `email_31` (`email`),
  UNIQUE KEY `email_32` (`email`),
  UNIQUE KEY `email_33` (`email`),
  UNIQUE KEY `email_34` (`email`),
  UNIQUE KEY `email_35` (`email`),
  UNIQUE KEY `email_36` (`email`),
  UNIQUE KEY `email_37` (`email`),
  UNIQUE KEY `email_38` (`email`),
  UNIQUE KEY `email_39` (`email`),
  UNIQUE KEY `email_40` (`email`),
  UNIQUE KEY `email_41` (`email`),
  UNIQUE KEY `email_42` (`email`),
  UNIQUE KEY `email_43` (`email`),
  UNIQUE KEY `email_44` (`email`),
  UNIQUE KEY `email_45` (`email`),
  UNIQUE KEY `email_46` (`email`),
  UNIQUE KEY `email_47` (`email`),
  UNIQUE KEY `email_48` (`email`),
  UNIQUE KEY `email_49` (`email`),
  UNIQUE KEY `email_50` (`email`),
  UNIQUE KEY `email_51` (`email`),
  UNIQUE KEY `email_52` (`email`),
  UNIQUE KEY `email_53` (`email`),
  UNIQUE KEY `email_54` (`email`),
  UNIQUE KEY `email_55` (`email`),
  UNIQUE KEY `email_56` (`email`),
  UNIQUE KEY `email_57` (`email`),
  UNIQUE KEY `email_58` (`email`),
  UNIQUE KEY `email_59` (`email`),
  UNIQUE KEY `email_60` (`email`),
  UNIQUE KEY `email_61` (`email`),
  UNIQUE KEY `email_62` (`email`),
  UNIQUE KEY `email_63` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` (`id`, `name`, `email`, `password`, `avatar`, `department`, `role`, `status`, `lastActive`, `createdAt`, `updatedAt`, `salt`, `is_active`, `is_lock`) VALUES ('1b0d0b17-e7e5-4dd7-96f5-4d43ab033c11','和桌旻','hzm@123.com','$2b$10$Dcd8O4Mn2794vyi65HsVmeqrr8bQGIzX3u9sI5PgcIwYvGy9l6hpy','https://ui-avatars.com/api/?name=%E5%92%8C%E6%A1%8C%E6%97%BB&background=random','多元化经营','ADMIN','active',NULL,'2025-12-05 11:59:41','2025-12-05 14:49:01','$2b$10$FjaFjnIKJWXKI89qdUX4le',1,0),('373402b3-0adf-490a-90bf-ed58ec0b642c','hello','test_001@newbund.com','$2b$10$.m/U/R03NqO0/k8e/e9F9u/nCCLQy3wp5q4VKgAAQsf8Gp1Y0Y40m','https://ui-avatars.com/api/?name=hello&background=random','1c168efd-557c-4456-a0a7-f513212b541d','EMPLOYEE','active','2025-12-09 12:16:09','2025-12-05 15:11:18','2025-12-09 12:16:09','$2b$10$Vn9b5OuVyOavR0R8WQfx4O',1,0),('42dfc356-c580-4dd6-9337-7de95f6c5223','菜心怡','admin@example.com','$2b$10$J25p.5QASXNFlFCsGfu2OuF9pf.RBIn5FWluN0/VcjAj5Z6M3F.Re','https://ui-avatars.com/api/?name=%E8%8F%9C%E5%BF%83%E6%80%A1&background=random','人事行政部','ENTERPRISE_ADMIN','active','2025-12-09 12:32:26','2025-12-04 07:10:24','2025-12-09 12:32:26','$2b$10$91j0Q6a/BPEb1jBjdtDUeO',1,0);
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

-- Dump completed on 2025-12-10 11:27:04
