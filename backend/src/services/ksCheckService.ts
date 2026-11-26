import { Op } from 'sequelize';
import Course from '../models/Course';
import File from '../models/File';
import knowledgeStackService from './KnowledgeStackService';
const ROOT_FOLDER_PATH_PART_ID = '019ce501-95ac-72af-a7f1-5f5f686e5c51';

export interface CourseAnomaly {
  type: 'missing_folder_id' | 'root_folder_id' | 'no_same_name_folder' | 'folder_id_mismatch';
  title: string;
  courseId: string;
  detail: string;
}

export interface FileAnomaly {
  type: 'missing_doc_id' | 'wrong_folder' | 'status_abnormal' | 'doc_not_found';
  courseTitle: string;
  fileName: string;
  fileId: string;
  detail: string;
}

export interface CheckResult {
  totalCourses: number;
  totalFiles: number;
  courseAnomalies: CourseAnomaly[];
  fileAnomalies: FileAnomaly[];
  summary: {
    correctCourses: number;
    correctFiles: number;
    missingDocIdCount: number;
    wrongFolderCount: number;
  };
}

/**
 * 检查所有课程与KS知识库的数据同步状态
 */
export async function checkKSSync(): Promise<CheckResult> {
  const courseAnomalies: CourseAnomaly[] = [];
  const fileAnomalies: FileAnomaly[] = [];

  // 1. 查询所有 published/draft 课程
  const courses = await Course.findAll({
    where: { status: { [Op.in]: ['published', 'draft'] } },
    order: [['title', 'ASC']],
  });

  // 2. 查询所有 active 文件
  const files = await File.findAll({
    where: { status: 'active' },
    order: [['courseId', 'ASC'], ['createdAt', 'ASC']],
  });

  const filesByCourse: { [courseId: string]: File[] } = {};
  for (const f of files) {
    const cid = f.getDataValue('courseId') as string;
    if (!filesByCourse[cid]) filesByCourse[cid] = [];
    filesByCourse[cid].push(f);
  }

  let correctFolder = 0;
  let correctFile = 0;

  for (const course of courses) {
    const courseId = course.id;
    const title = course.title;
    const ksFolderId = course.ksFolderId;
    const courseFiles = filesByCourse[courseId] || [];

    // ===== 1. 检查课程 ksFolderId =====
    if (!ksFolderId) {
      courseAnomalies.push({
        type: 'missing_folder_id',
        title,
        courseId,
        detail: '课程没有ksFolderId',
      });
    } else if (ksFolderId === ROOT_FOLDER_PATH_PART_ID) {
      courseAnomalies.push({
        type: 'root_folder_id',
        title,
        courseId,
        detail: 'ksFolderId指向根文件夹，而非课程同名子文件夹',
      });
    }

    // ===== 2. 在KS中搜索同名文件夹 =====
    // 名称比较必须 trim：KS 保存文件夹名时会去掉首尾空白，而历史课程标题
    // 可能带有尾随空格，严格相等会导致误报“KS无同名文件夹”。
    const normalizedTitle = (title || '').trim();
    const trainingCoursePathPartId = knowledgeStackService.getTrainingCoursePathPartId();
    const ksFolders = await knowledgeStackService.searchFolderByName(normalizedTitle, 50);
    const sameNameFolders = ksFolders.filter(
      (item: any) =>
        item.part_type === 'FOLDER' &&
        item.path_part_id &&
        (item.name || '').trim() === normalizedTitle
    );

    // 课程文件夹应当是培训课程根目录的直接子文件夹；优先选它，避免误把
    // “课程文件夹/课程文件夹”这种嵌套重复目录当成正确位置。
    const ksFolder =
      sameNameFolders.find((item: any) => item.parent_path_part_id === trainingCoursePathPartId) ||
      sameNameFolders.find((item: any) => item.path_part_id === ksFolderId) ||
      sameNameFolders[0] ||
      null;

    if (!ksFolder) {
      courseAnomalies.push({
        type: 'no_same_name_folder',
        title,
        courseId,
        detail: 'KS中不存在与课程同名的文件夹',
      });
    } else if (ksFolderId && ksFolderId !== ksFolder.path_part_id) {
      courseAnomalies.push({
        type: 'folder_id_mismatch',
        title,
        courseId,
        detail: `数据库ksFolderId (${ksFolderId}) 与KS同名文件夹的path_part_id (${ksFolder.path_part_id}) 不一致`,
      });
    } else if (ksFolderId === ksFolder.path_part_id) {
      correctFolder++;
    }

    // ===== 3. 检查课程文件 =====
    const expectedFolderId = ksFolder ? ksFolder.path_part_id : ksFolderId || null;

    for (const file of courseFiles) {
      const ksDocumentId = file.ksDocumentId;
      // 音视频不参与知识库同步，缺失 ksDocumentId 不算异常
      const isMedia =
        /^(video|audio)\//i.test(file.mimetype || '') ||
        /\.(mp4|mov|avi|wmv|flv|webm|mp3|wav|m4a)$/i.test(file.originalName || '');

      if (!ksDocumentId) {
        if (isMedia) {
          continue;
        }
        fileAnomalies.push({
          type: 'missing_doc_id',
          courseTitle: title,
          fileName: file.originalName,
          fileId: file.id,
          detail: '文件没有ksDocumentId（未上传到KS）',
        });
        continue;
      }

      const doc = await knowledgeStackService.getDocumentDetails(ksDocumentId);
      if (!doc) {
        fileAnomalies.push({
          type: 'doc_not_found',
          courseTitle: title,
          fileName: file.originalName,
          fileId: file.id,
          detail: 'ksDocumentId在KS中无法获取详情（可能已被删除）',
        });
        continue;
      }

      const docParentPathPartId = doc.parent_path_part_id || null;

      if (expectedFolderId && docParentPathPartId !== expectedFolderId) {
        fileAnomalies.push({
          type: 'wrong_folder',
          courseTitle: title,
          fileName: file.originalName,
          fileId: file.id,
          detail: `文档位于错误的文件夹下 (期望: ${expectedFolderId}, 实际: ${docParentPathPartId || '未知'})`,
        });
      } else {
        if (!isDocumentStatusNormal(doc)) {
          fileAnomalies.push({
            type: 'status_abnormal',
            courseTitle: title,
            fileName: file.originalName,
            fileId: file.id,
            detail: '文档在KS中的状态异常',
          });
        } else {
          correctFile++;
        }
      }
    }
  }

  const missingDocIdCount = fileAnomalies.filter(f => f.type === 'missing_doc_id').length;
  const wrongFolderCount = fileAnomalies.filter(f => f.type === 'wrong_folder').length;

  return {
    totalCourses: courses.length,
    totalFiles: files.length,
    courseAnomalies,
    fileAnomalies,
    summary: {
      correctCourses: correctFolder,
      correctFiles: correctFile,
      missingDocIdCount,
      wrongFolderCount,
    },
  };
}

function isDocumentStatusNormal(doc: any): boolean {
  if (!doc) return false;
  if (doc.active_version && doc.active_version.id) return true;
  const status = doc.active_version?.metadata?.pipeline_state?.status;
  if (status && status !== 'completed' && status !== 'indexed') {
    return false;
  }
  return true;
}
