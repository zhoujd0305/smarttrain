#!/usr/bin/env python3
"""
端到端测试脚本：基于新版 KS2 API (Knowledge Stack API)
验证从搜索 chunks 到获取单个 chunk 完整内容的流程

新版 API 基础 URL: /v1/...
认证方式: Authorization: Bearer <api_key>

测试流程：
1. 搜索相关 chunks（使用语义搜索 dense_only）
2. 从搜索结果中获取 chunk ID
3. 获取单个 chunk 的完整内容
4. 验证 content 字段可用于 AI 出题
"""

import time
import json
from pathlib import Path
from typing import Optional, List, Dict, Any
import requests
from urllib.parse import urljoin

# ==================== 配置参数 ====================
# 新版 KS2 API 配置
KS2_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"

# 请求头
HEADERS = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json",
}

# 日志文件路径
LOG_FILE = Path(__file__).parent / "test_ks2_e2e_output.txt"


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


# ==================== API 客户端 ====================
class KS2APIClient:
    """新版 KS2 API 客户端"""
    
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url.rstrip('/')
        self.headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
    
    def _request(self, method: str, endpoint: str, **kwargs) -> Any:
        """发送 HTTP 请求"""
        url = f"{self.base_url}{endpoint}"
        headers = {**self.headers, **kwargs.pop('headers', {})}
        
        try:
            response = requests.request(method, url, headers=headers, timeout=30, **kwargs)
            response.raise_for_status()
            return response.json() if response.content else None
        except requests.exceptions.RequestException as e:
            raise Exception(f"API 请求失败: {e}")
    
    # ========== 文件夹相关 API ==========
    def list_folders(self, parent_path_part_id: Optional[str] = None) -> Dict:
        """列出文件夹"""
        params = {}
        if parent_path_part_id:
            params["parent_path_part_id"] = parent_path_part_id
        return self._request("GET", "/v1/folders", params=params)
    
    def get_folder_contents(self, folder_id: str, **kwargs) -> Dict:
        """获取文件夹内容"""
        params = {k: v for k, v in kwargs.items() if v is not None}
        return self._request("GET", f"/v1/folders/{folder_id}/contents", params=params)
    
    # ========== 文档相关 API ==========
    def list_documents(self, parent_path_part_id: Optional[str] = None) -> Dict:
        """列出文档"""
        params = {}
        if parent_path_part_id:
            params["parent_path_part_id"] = parent_path_part_id
        return self._request("GET", "/v1/documents", params=params)
    
    def get_document(self, document_id: str, with_tags: bool = False) -> Dict:
        """获取文档详情"""
        params = {"with_tags": with_tags}
        return self._request("GET", f"/v1/documents/{document_id}", params=params)
    
    # ========== Chunk 相关 API ==========
    def search_chunks(self, query: str, **kwargs) -> List[Dict]:
        """
        搜索 chunks
        
        Args:
            query: 搜索查询
            search_type: "dense_only" (语义) 或 "full_text" (BM25)
            top_k: 返回数量，默认 5，最大 50
            score_threshold: 最低相似度，默认 0.3
            parent_path_ids: 限制搜索范围的 PathPart ID 列表
            tag_ids: 标签过滤
            chunk_types: 块类型过滤
            active_version_only: 仅返回活跃版本，默认 true
            with_document: 包含文档信息，默认 false
        """
        payload = {
            "query": query,
            "search_type": kwargs.get("search_type", "dense_only"),
            "top_k": kwargs.get("top_k", 5),
            "score_threshold": kwargs.get("score_threshold", 0.3),
            "active_version_only": kwargs.get("active_version_only", True),
            "with_document": kwargs.get("with_document", True),
        }
        
        # 可选参数
        for key in ["parent_path_ids", "tag_ids", "chunk_types", "ingestion_time_after"]:
            if key in kwargs:
                payload[key] = kwargs[key]
        
        return self._request("POST", "/v1/chunks/search", json=payload)
    
    def get_chunk(self, chunk_id: str, with_document: bool = False) -> Dict:
        """
        获取单个 chunk 详情
        
        Args:
            chunk_id: Chunk ID
            with_document: 是否包含关联文档信息
        """
        params = {"with_document": with_document}
        return self._request("GET", f"/v1/chunks/{chunk_id}", params=params)
    
    def get_chunks_bulk(self, chunk_ids: List[str]) -> Dict:
        """
        批量获取 chunks
        
        Args:
            chunk_ids: Chunk ID 列表，最多 200 个
        """
        params = [("chunk_ids", cid) for cid in chunk_ids]
        return self._request("GET", "/v1/chunks/bulk", params=params)
    
    def get_version_chunk_ids(self, document_version_id: str) -> Dict:
        """获取文档版本下的所有 chunk IDs"""
        params = {"document_version_id": document_version_id}
        return self._request("GET", "/v1/chunks/version-chunk-ids", params=params)


# ==================== 测试步骤 1: 探索文件夹结构 ====================
def test_explore_folders(client: KS2APIClient, log_file) -> Optional[str]:
    """
    探索文件夹结构，找到一个有效的文件夹
    
    Returns:
        第一个文件夹的 path_part_id
    """
    print_separator(log_file, "步骤 0: 探索文件夹结构")
    
    try:
        # 列出根目录下的文件夹
        folders_result = client.list_folders()
        
        if not folders_result or "items" not in folders_result:
            log_message(log_file, "⚠️ 未找到文件夹或返回格式异常")
            return None
        
        items = folders_result.get("items", [])
        log_message(log_file, f"找到 {len(items)} 个文件夹/文档")
        
        # 找到第一个文件夹
        for item in items:
            part_type = item.get("part_type")
            name = item.get("name", "Unknown")
            path_part_id = item.get("path_part_id")
            
            log_message(log_file, f"  - {name} (Type: {part_type}, PathPartID: {path_part_id})")
            
            if part_type == "FOLDER" and path_part_id:
                log_message(log_file, f"\n✅ 选择文件夹: {name}")
                return path_part_id
        
        log_message(log_file, "⚠️ 未找到文件夹类型")
        return None
        
    except Exception as e:
        log_message(log_file, f"❌ 探索文件夹失败: {e}")
        return None


# ==================== 测试步骤 1: 搜索 Chunks ====================
def test_search_chunks(
    client: KS2APIClient,
    query: str,
    parent_path_ids: Optional[List[str]] = None,
    top_k: int = 5,
    log_file=None
) -> List[Dict]:
    """
    测试搜索 chunks 功能
    
    Args:
        client: KS2 API 客户端
        query: 搜索查询
        parent_path_ids: 限制搜索范围的 PathPart ID 列表
        top_k: 返回结果数量
        log_file: 日志文件对象
        
    Returns:
        搜索结果列表
    """
    print_separator(log_file, "步骤 1: 搜索 Chunks (KS2 API)")
    log_message(log_file, f"搜索查询: '{query}'")
    log_message(log_file, f"返回数量: {top_k}")
    
    try:
        # 执行搜索
        results = client.search_chunks(
            query=query,
            search_type="dense_only",  # 语义搜索
            top_k=top_k,
            score_threshold=0.3,
            parent_path_ids=parent_path_ids,
            active_version_only=True,
            with_document=True,  # 包含文档信息
        )
        
        if results and isinstance(results, list):
            log_message(log_file, f"✅ 搜索成功！找到 {len(results)} 个 chunks")
            
            # 显示搜索结果摘要
            log_message(log_file, "\n搜索结果摘要:")
            for i, chunk in enumerate(results[:5], 1):
                chunk_id = chunk.get("id", "N/A")
                score = chunk.get("score", 0)
                chunk_type = chunk.get("chunk_type", "Unknown")
                
                content_preview = ""
                content = chunk.get("content", "")
                if content:
                    content_preview = content[:100] + "..." if len(content) > 100 else content
                
                # 文档信息
                doc_info = chunk.get("document", {})
                doc_name = doc_info.get("name", "Unknown") if doc_info else "Unknown"
                
                log_message(log_file, f"\n  [{i}] Chunk ID: {chunk_id}")
                log_message(log_file, f"      类型: {chunk_type}")
                log_message(log_file, f"      相似度分数: {score:.4f}")
                log_message(log_file, f"      来源文档: {doc_name}")
                log_message(log_file, f"      内容预览: {content_preview}")
        else:
            log_message(log_file, "⚠️ 搜索结果为空")
            results = []
            
        return results
        
    except Exception as e:
        log_message(log_file, f"❌ 搜索失败: {e}")
        import traceback
        log_message(log_file, traceback.format_exc())
        return []


# ==================== 测试步骤 2: 获取单个 Chunk 详情 ====================
def test_get_single_chunk(
    client: KS2APIClient,
    chunk_id: str,
    log_file=None
) -> Optional[Dict]:
    """
    测试获取单个 chunk 的完整内容
    
    Args:
        client: KS2 API 客户端
        chunk_id: Chunk ID
        log_file: 日志文件对象
        
    Returns:
        Chunk 详情字典
    """
    print_separator(log_file, f"步骤 2: 获取单个 Chunk 详情")
    log_message(log_file, f"Chunk ID: {chunk_id}")
    
    try:
        # 获取单个 chunk（包含文档信息）
        chunk_detail = client.get_chunk(
            chunk_id=chunk_id,
            with_document=True,
        )
        
        if not chunk_detail:
            log_message(log_file, "⚠️ 返回结果为空")
            return None
        
        log_message(log_file, "✅ 获取 Chunk 详情成功！")
        
        # 显示详细信息
        log_message(log_file, "\nChunk 详细信息:")
        log_message(log_file, f"  ID: {chunk_detail.get('id')}")
        log_message(log_file, f"  Path Part ID: {chunk_detail.get('path_part_id')}")
        log_message(log_file, f"  Content ID: {chunk_detail.get('content_id')}")
        log_message(log_file, f"  Type: {chunk_detail.get('chunk_type')}")
        log_message(log_file, f"  Path: {chunk_detail.get('materialized_path')}")
        
        # 文档信息
        document = chunk_detail.get("document")
        if document:
            log_message(log_file, f"\n  来源文档:")
            log_message(log_file, f"    ID: {document.get('id')}")
            log_message(log_file, f"    名称: {document.get('name')}")
            log_message(log_file, f"    类型: {document.get('document_type')}")
        
        # 版本信息
        doc_version = chunk_detail.get("document_version")
        if doc_version:
            log_message(log_file, f"\n  文档版本:")
            log_message(log_file, f"    ID: {doc_version.get('id')}")
            log_message(log_file, f"    版本号: {doc_version.get('version')}")
            log_message(log_file, f"    名称: {doc_version.get('name')}")
        
        # 显示完整内容（用于 AI 出题）
        content = chunk_detail.get("content")
        if content:
            content_length = len(content)
            log_message(log_file, f"\n  内容长度: {content_length} 字符")
            log_message(log_file, "\n  完整内容:")
            log_message(log_file, "  " + "-" * 50)
            log_message(log_file, content)
            log_message(log_file, "  " + "-" * 50)
        else:
            log_message(log_file, "\n  ⚠️ Content 字段为空")
        
        # 显示元数据
        metadata = chunk_detail.get("chunk_metadata")
        if metadata:
            log_message(log_file, "\n  元数据:")
            for key, value in metadata.items():
                if value is not None:
                    log_message(log_file, f"    {key}: {value}")
        
        return chunk_detail
        
    except Exception as e:
        log_message(log_file, f"❌ 获取 Chunk 详情失败: {e}")
        import traceback
        log_message(log_file, traceback.format_exc())
        return None


# ==================== 测试步骤 3: 验证 AI 出题可用性 ====================
def test_ai_question_generation_ready(chunk_data: Optional[Dict], log_file=None) -> bool:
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
    
    content = chunk_data.get("content")
    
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
    
    # 检查内容质量
    # 1. 检查是否有足够的句子
    sentences = [s.strip() for s in content.split('。') if s.strip()]
    log_message(log_file, f"句子数量: {len(sentences)}")
    
    # 2. 检查是否有足够的词汇
    words = content.split()
    log_message(log_file, f"词汇数量: {len(words)}")
    
    # 3. 文档信息
    document = chunk_data.get("document")
    doc_name = document.get("name", "Unknown") if document else "Unknown"
    log_message(log_file, f"来源文档: {doc_name}")
    
    # 4. Chunk 类型
    chunk_type = chunk_data.get("chunk_type", "Unknown")
    log_message(log_file, f"Chunk 类型: {chunk_type}")
    
    log_message(log_file, "\n✅ Chunk 内容验证通过，可用于 AI 智能出题！")
    
    # 模拟 AI 出题输入格式
    log_message(log_file, "\n模拟 AI 出题输入格式:")
    log_message(log_file, "-" * 50)
    ai_input = f"""基于以下内容生成考试题目：

来源文档: {doc_name}
内容类型: {chunk_type}
Chunk ID: {chunk_data.get('id', 'Unknown')}

内容:
{content[:500]}{'...' if len(content) > 500 else ''}

请根据以上内容生成：
1. 单选题 3-5 道
2. 多选题 2-3 道
3. 判断题 3-5 道

要求：
- 题目应覆盖内容的主要知识点
- 选项应有干扰性
- 提供正确答案和解析
"""
    log_message(log_file, ai_input)
    log_message(log_file, "-" * 50)
    
    return True


# ==================== 附加测试: 批量获取 Chunks ====================
def test_bulk_get_chunks(
    client: KS2APIClient,
    chunk_ids: List[str],
    log_file=None
) -> List[Dict]:
    """
    测试批量获取 chunks
    
    Args:
        client: KS2 API 客户端
        chunk_ids: Chunk ID 列表
        log_file: 日志文件对象
        
    Returns:
        Chunks 列表
    """
    print_separator(log_file, "附加测试: 批量获取 Chunks")
    log_message(log_file, f"请求 Chunk IDs: {chunk_ids}")
    
    try:
        bulk_result = client.get_chunks_bulk(chunk_ids)
        
        if not bulk_result:
            log_message(log_file, "⚠️ 批量获取结果为空")
            return []
        
        # 处理返回结果
        results = bulk_result if isinstance(bulk_result, list) else bulk_result.get("chunks", [])
        
        log_message(log_file, f"✅ 批量获取成功！返回 {len(results)} 个 chunks")
        
        for i, chunk in enumerate(results[:5], 1):  # 只显示前5个
            content_preview = ""
            content = chunk.get("content", "")
            if content:
                content_preview = content[:80] + "..." if len(content) > 80 else content
            log_message(log_file, f"  [{i}] {chunk.get('id', 'N/A')}: {content_preview}")
            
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
        print_separator(log_file, "KS2 API Chunk 端到端测试")
        log_message(log_file, f"API 基础地址: {KS2_BASE_URL}")
        log_message(log_file, f"API 版本: v1 (新版 KS2 API)")
        
        # 创建客户端
        try:
            client = KS2APIClient(KS2_BASE_URL, API_KEY)
            log_message(log_file, "✅ KS2 API 客户端创建成功\n")
        except Exception as e:
            log_message(log_file, f"❌ 客户端创建失败: {e}")
            return
        
        # 步骤 0: 探索文件夹（可选）
        folder_path_part_id = test_explore_folders(client, log_file)
        
        # 测试查询（可修改）
        test_query = "突发安全事件如何处理？"
        
        # 步骤 1: 搜索 chunks
        search_results = test_search_chunks(
            client=client,
            query=test_query,
            parent_path_ids=[folder_path_part_id] if folder_path_part_id else None,
            top_k=5,
            log_file=log_file
        )
        
        if not search_results:
            log_message(log_file, "\n❌ 搜索未返回结果，尝试不限制文件夹范围...")
            # 尝试不限制文件夹
            search_results = test_search_chunks(
                client=client,
                query=test_query,
                top_k=5,
                log_file=log_file
            )
            
            if not search_results:
                log_message(log_file, "\n❌ 搜索仍未返回结果，测试终止")
                print_separator(log_file, "测试结束")
                return
        
        # 获取第一个 chunk ID 进行详细测试
        first_chunk = search_results[0]
        first_chunk_id = first_chunk.get("id")
        
        if not first_chunk_id:
            log_message(log_file, "\n❌ 无法获取 Chunk ID，测试终止")
            print_separator(log_file, "测试结束")
            return
        
        # 步骤 2: 获取单个 chunk 详情
        chunk_detail = test_get_single_chunk(
            client=client,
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
            chunk_ids = [c.get("id") for c in search_results[:3] if c.get("id")]
            if chunk_ids:
                test_bulk_get_chunks(
                    client=client,
                    chunk_ids=chunk_ids,
                    log_file=log_file
                )
        
        # 测试总结
        print_separator(log_file, "测试总结")
        log_message(log_file, f"搜索查询: '{test_query}'")
        log_message(log_file, f"搜索结果数: {len(search_results)}")
        log_message(log_file, f"单个 Chunk 获取: {'✅ 成功' if chunk_detail else '❌ 失败'}")
        log_message(log_file, f"AI 出题可用性: {'✅ 可用' if is_ready else '❌ 不可用'}")
        
        if chunk_detail and chunk_detail.get("content"):
            log_message(log_file, f"内容长度: {len(chunk_detail['content'])} 字符")
        
        # 流程打通状态
        print_separator(log_file, "流程打通状态")
        if search_results and chunk_detail and is_ready:
            log_message(log_file, "✅ 端到端流程已完全打通！")
            log_message(log_file, "✅ 可以基于 Chunk 内容进行 AI 智能出题")
            log_message(log_file, "\n流程验证:")
            log_message(log_file, "  1. ✅ 搜索 Chunks - /v1/chunks/search")
            log_message(log_file, "  2. ✅ 获取单个 Chunk - /v1/chunks/{chunk_id}")
            log_message(log_file, "  3. ✅ Content 字段包含完整内容")
            log_message(log_file, "  4. ✅ 可用于 AI 智能出题")
        else:
            log_message(log_file, "❌ 端到端流程存在问题，需要检查")
        
        print_separator(log_file, "测试完成")
        log_message(log_file, f"详细日志已保存至: {LOG_FILE}")


if __name__ == "__main__":
    main()
