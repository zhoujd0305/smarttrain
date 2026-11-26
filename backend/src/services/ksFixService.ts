import fs from 'fs';
import path from 'path';
import { Op } from 'sequelize';
import Course from '../models/Course';
import File from '../models/File';
import knowledgeStackService from './KnowledgeStackService';

export interface FixResult {
  courseFix: { successCount: number; failCount: number };
  fileReupload: { successCount: number; failCount: number };
  oldDocDelete: { successCount: number; failCount: number };
  failedItems: Array<{
    fileName?: string;
    courseTitle?: string;
    reason: string;
  }>;
}

/**
 * 修复课程KS数据
 */
export async function fixKSSync(): Promise<FixResult> {
  const result: FixResult = {
    courseFix: { successCount: 0, failCount: 0 },
    fileReupload: { successCount: 0, failCount: 0 },
    oldDocDelete: { successCount: 0, failCount: 0 },
    failedItems: [],
  };

  // 1. 查询所有 published/draft 课程
  const courses = await Course.findAll({
    where: { status: { [Op.in]: ['published', 'draft'] } },
    order: [['title', 'ASC']],
  });

  // 2. 在KS中搜索每个课程的同名文件夹，修复 ksFolderId
  const trainingCoursePathPartId = knowledgeStackService.getTrainingCoursePathPartId();

  for (const course of courses) {
    const normalizedTitle = (course.title || '').trim();
    const ksFolders = await knowledgeStackService.searchFolderByName(normalizedTitle, 50);
    const sameNameFolders = ksFolders.filter(
      (item: any) =>
        item.part_type === 'FOLDER' &&
        item.path_part_id &&
        (item.name || '').trim() === normalizedTitle
    );

    // 课程文件夹应当是培训课程根目录的直接子文件夹，优先选它
    const ksFolder =
      sameNameFolders.find((item: any) => item.parent_path_part_id === trainingCoursePathPartId) ||
      sameNameFolders.find((item: any) => item.path_part_id === course.ksFolderId) ||
      sameNameFolders[0] ||
      null;

    if (!ksFolder) {
      result.courseFix.failCount++;
      result.failedItems.push({
        courseTitle: course.title,
        reason: 'KS中未找到同名文件夹',
      });
      continue;
    }

    if (course.ksFolderId !== ksFolder.path_part_id) {
      try {
        await course.update({ ksFolderId: ksFolder.path_part_id });
        result.courseFix.successCount++;
      } catch (error: any) {
        result.courseFix.failCount++;
        result.failedItems.push({
          courseTitle: course.title,
          reason: `更新ksFolderId失败: ${error.message}`,
        });
      }
    } else {
      result.courseFix.successCount++;
    }
  }

  // 3. 查询所有 active 文件
  const files = await File.findAll({
    where: { status: 'active' },
    order: [['courseId', 'ASC'], ['createdAt', 'ASC']],
  });

  // 4. 补传缺失 ksDocumentId 的文件
  //    这类文件当初因类型不在旧白名单（只允许 PDF/图片）被跳过，
  //    本地 uploads 里有文件、数据库有记录，但知识库中没有对应文档。
  for (const file of files) {
    if (file.ksDocumentId) continue;

    const course = courses.find(c => c.id === file.getDataValue('courseId'));
    if (!course || !course.ksFolderId) continue;

    // 音视频不自动同步（体积大、上传耗时长）
    const isMedia =
      /^(video|audio)\//i.test(file.mimetype || '') ||
      /\.(mp4|mov|avi|wmv|flv|webm|mp3|wav|m4a)$/i.test(file.originalName || '');
    if (isMedia) continue;

    const localPath = path.resolve(__dirname, '../../uploads', file.path);
    if (!fs.existsSync(localPath)) {
      result.fileReupload.failCount++;
      result.failedItems.push({
        fileName: file.originalName,
        courseTitle: course.title,
        reason: `本地文件不存在: ${localPath}`,
      });
      continue;
    }

    try {
      const fileBuffer = fs.readFileSync(localPath);
      const newDocumentId = await knowledgeStackService.uploadDocument(
        fileBuffer,
        file.originalName,
        course.ksFolderId
      );

      if (!newDocumentId) {
        result.fileReupload.failCount++;
        result.failedItems.push({
          fileName: file.originalName,
          courseTitle: course.title,
          reason: 'KS上传失败',
        });
        continue;
      }

      await file.update({ ksDocumentId: newDocumentId, ksFolderId: course.ksFolderId });
      result.fileReupload.successCount++;
    } catch (error: any) {
      result.fileReupload.failCount++;
      result.failedItems.push({
        fileName: file.originalName,
        courseTitle: course.title,
        reason: `补传失败: ${error.message}`,
      });
    }
  }

  // 5. 修复位置错误的文件：重新上传到正确文件夹
  for (const file of files) {
    if (!file.ksDocumentId) continue;

    const course = courses.find(c => c.id === file.getDataValue('courseId'));
    if (!course) continue;

    const doc = await knowledgeStackService.getDocumentDetails(file.ksDocumentId);
    if (!doc) continue;

    const docParentPathPartId = doc.parent_path_part_id || null;
    const expectedFolderId = course.ksFolderId;

    if (!expectedFolderId || docParentPathPartId === expectedFolderId) {
      continue; // 位置正确，跳过
    }

    // 需要重新上传
    const localPath = path.resolve(__dirname, '../../uploads', file.path);
    if (!fs.existsSync(localPath)) {
      result.fileReupload.failCount++;
      result.failedItems.push({
        fileName: file.originalName,
        courseTitle: course.title,
        reason: `本地文件不存在: ${localPath}`,
      });
      continue;
    }

    const fileBuffer = fs.readFileSync(localPath);
    const newDocumentId = await knowledgeStackService.uploadDocument(
      fileBuffer,
      file.originalName,
      expectedFolderId
    );

    if (!newDocumentId) {
      result.fileReupload.failCount++;
      result.failedItems.push({
        fileName: file.originalName,
        courseTitle: course.title,
        reason: 'KS上传失败',
      });
      continue;
    }

    // 更新数据库
    try {
      await file.update({ ksDocumentId: newDocumentId, ksFolderId: expectedFolderId });
      result.fileReupload.successCount++;
    } catch (error: any) {
      result.fileReupload.failCount++;
      result.failedItems.push({
        fileName: file.originalName,
        courseTitle: course.title,
        reason: `数据库更新失败: ${error.message}`,
      });
      continue;
    }

    // 删除旧文档
    const deleted = await knowledgeStackService.deleteDocument(file.ksDocumentId);
    if (deleted) {
      result.oldDocDelete.successCount++;
    } else {
      result.oldDocDelete.failCount++;
    }
  }

  return result;
}
