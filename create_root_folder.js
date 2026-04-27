const KnowledgeStackService = require('./backend/src/services/KnowledgeStackService').default;

async function createRootFolder() {
  try {
    // 调用createSubfolder方法，将parentFolderId设置为null来创建根目录文件夹
    const folderId = await KnowledgeStackService.createSubfolder("培训课程测试", null);
    if (folderId) {
      console.log(`成功创建根目录文件夹 "培训课程测试"，文件夹ID: ${folderId}`);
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
createRootFolder();
