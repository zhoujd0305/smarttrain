import KnowledgeStackService from './src/services/KnowledgeStackService';

async function createTrainingFolder() {
  try {
    // 调用createSubfolder方法，使用默认参数（不指定parentFolderId）
    const folderId = await KnowledgeStackService.createSubfolder("培训课程测试");
    if (folderId) {
      console.log(`成功创建文件夹 "培训课程测试"，文件夹ID: ${folderId}`);
      return folderId;
    } else {
      console.error("创建文件夹失败");
      return null;
    }
  } catch (error) {
    console.error("创建文件夹时发生错误:", error);
    return null;
  }
}

// 执行函数
createTrainingFolder();
