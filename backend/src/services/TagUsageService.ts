import { Transaction } from 'sequelize';
import CourseTag from '../models/CourseTag';
import Tag from '../models/Tag';

/**
 * 重新计算指定标签的使用次数。
 *
 * tags.usage_count 是冗余统计字段，凡是批量增删 course_tags 关联的操作
 * 都必须调用本方法，否则计数会与实际关联数漂移。
 */
export async function recalculateTagUsageCounts(
  tagIds: Array<string | null | undefined>,
  transaction?: Transaction
): Promise<void> {
  const uniqueTagIds = [...new Set(tagIds.filter((id): id is string => Boolean(id)))];

  for (const tagId of uniqueTagIds) {
    const usageCount = await CourseTag.count({
      where: { tagId },
      transaction
    });

    await Tag.update(
      { usageCount },
      {
        where: { id: tagId },
        transaction
      }
    );
  }
}
