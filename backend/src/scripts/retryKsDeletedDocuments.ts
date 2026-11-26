/**
 * 重试清理知识库中的「已删除文件」
 *
 * 背景：旧版删除逻辑没有先获取 KS 文档写锁（checkout），DELETE 会返回 409，
 * 导致文件的数据库记录被置为 deleted，但知识库里的文档仍然存在。
 * 由于前端列表已经过滤掉 deleted 记录，这些文档无法再通过界面删除。
 *
 * 本脚本会：
 *   1. 找出 status = 'deleted' 且仍有 ks_document_id 的文件；
 *   2. 调用 KnowledgeStackService.deleteDocument（内部会先 checkout 再删除）；
 *   3. 删除成功后清空 ks_document_id，避免重复处理。
 *
 * 运行方式（在 backend 目录下）：
 *   npm run retry-ks-delete
 */

import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function main() {
  // 必须在模型索引加载后再引用模型，保证关联已注册
  await import('../models/index');
  const { default: File } = await import('../models/File');
  const { default: knowledgeStackService } = await import('../services/KnowledgeStackService');

  const dryRun = process.argv.includes('--dry-run');

  const files = await File.findAll({
    where: { status: 'deleted' },
  });

  const pending = files.filter((f: any) => !!f.ksDocumentId);

  console.log(`=== 待清理知识库文档：${pending.length} 个${dryRun ? '（dry-run，不执行删除）' : ''} ===`);

  let success = 0;
  let failed = 0;

  for (const file of pending as any[]) {
    const docId = file.ksDocumentId;
    console.log(`\n处理文件 ${file.id} ${file.originalName} -> KS ${docId}`);

    if (dryRun) {
      console.log('  (dry-run) 跳过删除');
      continue;
    }

    const deleted = await knowledgeStackService.deleteDocument(docId);
    if (deleted) {
      await file.update({ ksDocumentId: null });
      success++;
      console.log('  ✓ 已从知识库删除');
    } else {
      failed++;
      console.log('  ✗ 删除失败，保留 ks_document_id 以便下次重试');
    }
  }

  console.log(`\n=== 完成：成功 ${success} 个，失败 ${failed} 个 ===`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(error => {
  console.error('脚本执行失败:', error);
  process.exit(1);
});
