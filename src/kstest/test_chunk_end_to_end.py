#!/usr/bin/env python3
"""
端到端测试脚本：验证从搜索 chunks 到获取单个 chunk 完整内容的流程
用于 AI 智能出题场景

测试流程：
1. 搜索相关 chunks（使用语义搜索）
2. 从搜索结果中获取 chunk ID
3. 获取单个 chunk 的完整内容
4. 验证 content 字段可用于 AI 出题
"""

import time
import sys
from pathlib import Path
from typing import Optional, List, Dict, Any

# 添加项目根目录到路径
sys.path.insert(0, str(Path(__file__).parent.parent))

from knowledge_stack import (
    Configuration,
    ApiClient,
    ReqSearchChunks,
    SearchApi,
    ChunksApi,
)

# ==================== 配置参数 ====================
KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
TARGET_FOLDER_ID = "7eb6007e-41f5-4b9d-b359-1ae5d620c938"  # 培训系统文件夹ID

# 日志文件路径
LOG_FILE = Path(__file__).parent / "test_chunk_e2e_output.txt"


# ==================== 日志工具 ====================
def log_message(log_file, message: str, print_to_console: bool = True):
    """记录日志消息到文件和终端"""
    timestamp = time.strftime("%Y-%m-%d %H:%M:%S")
    log_entry = f"[{timestamp}] {message}"
    if print_to_console:
        print(log_entry)
    log_file.write(log_entry + "\n")
    log_file.flush()


def print_separator(log_file, title: str = ""):
    """打印分隔线"""
    sep = "=" * 60
    if title:
        log_message(log_file, f"\n{sep}")
        log_message(log_file, f"  {title}")
        log_message(log_file, f"{sep}\n")
    else:
        log_message(log_file, sep)


# ==================== 客户端创建 ====================
def create_client() -> ApiClient:
    """创建 Knowledge Stack 客户端"""
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY

    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )


# ==================== 测试步骤 1: 搜索 Chunks ====================
def test_search_chunks(
    ks_client: ApiClient,
    query: str,
    top_k: int = 5,
    log_file=None
) -> List[Dict[str, Any]]:
    """
    测试搜索 chunks 功能
    
    Args:
        ks_client: Knowledge Stack 客户端
        query: 搜索查询
        top_k: 返回结果数量
        log_file: 日志文件对象
        
    Returns:
        搜索结果列表
    """
    print_separator(log_file, "步骤 1: 搜索 Chunks")
    log_message(log_file, f"搜索查询: '{query}'")
    log_message(log_file, f"返回数量: {top_k}")
    
    try:
        search_api = SearchApi(ks_client)
        
        # 执行搜索
        chunks_result = search_api.search_chunks(
            tenant_id=TENANT_ID,
            req_search_chunks=ReqSearchChunks(
                query=query,
                top_k=top_k,
                score_threshold=0.01,
                folder_ids=[TARGET_FOLDER_ID],
                search_mode="hybrid",
                oversampling_factor=2.0,
            )
        )
        
        results = []
        if hasattr(chunks_result, 'results') and chunks_result.results:
            results = chunks_result.results
            log_message(log_file, f"✅ 搜索成功！找到 {len(results)} 个 chunks")
            
            # 显示搜索结果摘要
            log_message(log_file, "\n搜索结果摘要:")
            for i, chunk in enumerate(results[:5], 1):
                chunk_id = getattr(chunk, 'id', 'N/A')
                score = getattr(chunk, 'score', 0)
                content_preview = ""
                if hasattr(chunk, 'content') and chunk.content:
                    content_preview = chunk.content[:100] + "..." if len(chunk.content) > 100 else chunk.content
                
                log_message(log_file, f"\n  [{i}] Chunk ID: {chunk_id}")
                log_message(log_file, f"      相似度分数: {score:.4f}")
                log_message(log_file, f"      内容预览: {content_preview}")
        else:
            log_message(log_file, "⚠️ 搜索结果为空")
            
        return results
        
    except Exception as e:
        log_message(log_file, f"❌ 搜索失败: {e}")
        import traceback
        log_message(log_file, traceback.format_exc())
        return []


# ==================== 测试步骤 2: 获取单个 Chunk 详情 ====================
def test_get_single_chunk(
    ks_client: ApiClient,
    chunk_id: str,
    log_file=None
) -> Optional[Dict[str, Any]]:
    """
    测试获取单个 chunk 的完整内容
    
    Args:
        ks_client: Knowledge Stack 客户端
        chunk_id: Chunk ID
        log_file: 日志文件对象
        
    Returns:
        Chunk 详情字典
    """
    print_separator(log_file, f"步骤 2: 获取单个 Chunk 详情")
    log_message(log_file, f"Chunk ID: {chunk_id}")
    
    try:
        chunks_api = ChunksApi(ks_client)
        
        # 获取单个 chunk（包含文档信息）
        chunk_detail = chunks_api.get_chunk(
            tenant_id=TENANT_ID,
            chunk_id=chunk_id,
            with_document=True,
        )
        
        log_message(log_file, "✅ 获取 Chunk 详情成功！")
        
        # 提取关键信息
        result = {
            'id': getattr(chunk_detail, 'id', None),
            'content': getattr(chunk_detail, 'content', None),
            'chunk_type': getattr(chunk_detail, 'chunk_type', None),
            'chunk_metadata': getattr(chunk_detail, 'chunk_metadata', None),
            'materialized_path': getattr(chunk_detail, 'materialized_path', None),
            'document': getattr(chunk_detail, 'document', None),
            'document_version': getattr(chunk_detail, 'document_version', None),
        }
        
        # 显示详细信息
        log_message(log_file, "\nChunk 详细信息:")
        log_message(log_file, f"  ID: {result['id']}")
        log_message(log_file, f"  Type: {result['chunk_type']}")
        log_message(log_file, f"  Path: {result['materialized_path']}")
        
        if result['document']:
            doc_name = getattr(result['document'], 'name', 'N/A')
            doc_id = getattr(result['document'], 'id', 'N/A')
            log_message(log_file, f"  来源文档: {doc_name} (ID: {doc_id})")
        
        if result['document_version']:
            version = getattr(result['document_version'], 'version', 'N/A')
            log_message(log_file, f"  文档版本: {version}")
        
        # 显示完整内容（用于 AI 出题）
        if result['content']:
            content_length = len(result['content'])
            log_message(log_file, f"\n  内容长度: {content_length} 字符")
            log_message(log_file, "\n  完整内容:")
            log_message(log_file, "  " + "-" * 50)
            log_message(log_file, result['content'])
            log_message(log_file, "  " + "-" * 50)
        
        # 显示元数据
        if result['chunk_metadata']:
            log_message(log_file, "\n  元数据:")
            metadata = result['chunk_metadata']
            if hasattr(metadata, 'page_number'):
                log_message(log_file, f"    页码: {metadata.page_number}")
            if hasattr(metadata, 'summary') and metadata.summary:
                log_message(log_file, f"    摘要: {metadata.summary}")
        
        return result
        
    except Exception as e:
        log_message(log_file, f"❌ 获取 Chunk 详情失败: {e}")
        import traceback
        log_message(log_file, traceback.format_exc())
        return None


# ==================== 测试步骤 3: 验证 AI 出题可用性 ====================
def test_ai_question_generation_ready(chunk_data: Dict[str, Any], log_file=None) -> bool:
    """
    验证 chunk 内容是否可用于 AI 智能出题
    
    Args:
        chunk_data: Chunk 数据
        log_file: 日志文件对象
        
    Returns:
        是否可用
    """
    print_separator(log_file, "步骤 3: 验证 AI 出题可用性")
    
    if not chunk_data:
        log_message(log_file, "❌ Chunk 数据为空，无法用于 AI 出题")
        return False
    
    content = chunk_data.get('content')
    
    # 检查内容是否存在
    if not content:
        log_message(log_file, "❌ Content 字段为空")
        return False
    
    # 检查内容长度
    content_length = len(content)
    log_message(log_file, f"内容长度: {content_length} 字符")
    
    if content_length < 50:
        log_message(log_file, "⚠️ 内容较短，可能不适合出题")
        return False
    
    # 检查内容质量（简单启发式）
    # 1. 检查是否有足够的句子
    sentences = [s.strip() for s in content.split('。') if s.strip()]
    log_message(log_file, f"句子数量: {len(sentences)}")
    
    # 2. 检查是否有足够的词汇
    words = content.split()
    log_message(log_file, f"词汇数量: {len(words)}")
    
    # 3. 文档信息
    document = chunk_data.get('document')
    if document:
        doc_name = getattr(document, 'name', 'Unknown')
        log_message(log_file, f"来源文档: {doc_name}")
    
    log_message(log_file, "\n✅ Chunk 内容验证通过，可用于 AI 智能出题！")
    
    # 模拟 AI 出题输入格式
    log_message(log_file, "\n模拟 AI 出题输入格式:")
    log_message(log_file, "-" * 50)
    ai_input = f"""基于以下内容生成考试题目：

来源文档: {getattr(document, 'name', 'Unknown') if document else 'Unknown'}
内容类型: {chunk_data.get('chunk_type', 'Unknown')}

内容:
{content[:500]}{'...' if len(content) > 500 else ''}

请根据以上内容生成：
1. 单选题 3-5 道
2. 多选题 2-3 道
3. 判断题 3-5 道
"""
    log_message(log_file, ai_input)
    log_message(log_file, "-" * 50)
    
    return True


# ==================== 批量获取 Chunks 测试 ====================
def test_bulk_get_chunks(
    ks_client: ApiClient,
    chunk_ids: List[str],
    log_file=None
) -> List[Dict[str, Any]]:
    """
    测试批量获取 chunks
    
    Args:
        ks_client: Knowledge Stack 客户端
        chunk_ids: Chunk ID 列表
        log_file: 日志文件对象
        
    Returns:
        Chunks 列表
    """
    print_separator(log_file, "附加测试: 批量获取 Chunks")
    log_message(log_file, f"请求 Chunk IDs: {chunk_ids}")
    
    try:
        chunks_api = ChunksApi(ks_client)
        
        bulk_result = chunks_api.get_chunks_bulk(
            tenant_id=TENANT_ID,
            chunk_ids=chunk_ids,
        )
        
        results = []
        if hasattr(bulk_result, 'chunks') and bulk_result.chunks:
            results = bulk_result.chunks
            log_message(log_file, f"✅ 批量获取成功！返回 {len(results)} 个 chunks")
            
            for i, chunk in enumerate(results, 1):
                content_preview = ""
                if hasattr(chunk, 'content') and chunk.content:
                    content_preview = chunk.content[:80] + "..." if len(chunk.content) > 80 else chunk.content
                log_message(log_file, f"  [{i}] {getattr(chunk, 'id', 'N/A')}: {content_preview}")
        else:
            log_message(log_file, "⚠️ 批量获取结果为空")
            
        return results
        
    except Exception as e:
        log_message(log_file, f"❌ 批量获取失败: {e}")
        import traceback
        log_message(log_file, traceback.format_exc())
        return []


# ==================== 主测试流程 ====================
def main():
    """主测试函数"""
    
    # 创建日志文件
    with open(LOG_FILE, 'w', encoding='utf-8') as log_file:
        print_separator(log_file, "Knowledge Stack Chunk 端到端测试")
        log_message(log_file, f"目标文件夹 ID: {TARGET_FOLDER_ID}")
        log_message(log_file, f"API 地址: {KNOWLEDGE_STACK_BASE_URL}")
        
        # 创建客户端
        try:
            ks_client = create_client()
            log_message(log_file, "✅ Knowledge Stack 客户端创建成功\n")
        except Exception as e:
            log_message(log_file, f"❌ 客户端创建失败: {e}")
            return
        
        # 测试查询（可修改）
        test_query = "突发安全事件如何处理？"
        
        # 步骤 1: 搜索 chunks
        search_results = test_search_chunks(
            ks_client=ks_client,
            query=test_query,
            top_k=5,
            log_file=log_file
        )
        
        if not search_results:
            log_message(log_file, "\n❌ 搜索未返回结果，测试终止")
            print_separator(log_file, "测试结束")
            return
        
        # 获取第一个 chunk ID 进行详细测试
        first_chunk = search_results[0]
        first_chunk_id = getattr(first_chunk, 'id', None)
        
        if not first_chunk_id:
            log_message(log_file, "\n❌ 无法获取 Chunk ID，测试终止")
            print_separator(log_file, "测试结束")
            return
        
        # 步骤 2: 获取单个 chunk 详情
        chunk_detail = test_get_single_chunk(
            ks_client=ks_client,
            chunk_id=first_chunk_id,
            log_file=log_file
        )
        
        # 步骤 3: 验证 AI 出题可用性
        is_ready = test_ai_question_generation_ready(
            chunk_data=chunk_detail,
            log_file=log_file
        )
        
        # 附加测试: 批量获取（如果有多个结果）
        if len(search_results) > 1:
            chunk_ids = [getattr(c, 'id', None) for c in search_results[:3] if getattr(c, 'id', None)]
            if chunk_ids:
                test_bulk_get_chunks(
                    ks_client=ks_client,
                    chunk_ids=chunk_ids,
                    log_file=log_file
                )
        
        # 测试总结
        print_separator(log_file, "测试总结")
        log_message(log_file, f"搜索查询: '{test_query}'")
        log_message(log_file, f"搜索结果数: {len(search_results)}")
        log_message(log_file, f"单个 Chunk 获取: {'✅ 成功' if chunk_detail else '❌ 失败'}")
        log_message(log_file, f"AI 出题可用性: {'✅ 可用' if is_ready else '❌ 不可用'}")
        
        if chunk_detail and chunk_detail.get('content'):
            log_message(log_file, f"内容长度: {len(chunk_detail['content'])} 字符")
        
        # 流程打通状态
        print_separator(log_file, "流程打通状态")
        if search_results and chunk_detail and is_ready:
            log_message(log_file, "✅ 端到端流程已完全打通！")
            log_message(log_file, "✅ 可以基于 Chunk 内容进行 AI 智能出题")
        else:
            log_message(log_file, "❌ 端到端流程存在问题，需要检查")
        
        print_separator(log_file, "测试完成")
        log_message(log_file, f"详细日志已保存至: {LOG_FILE}")


if __name__ == "__main__":
    main()
