#!/usr/bin/env python3
"""
知识库入库测试脚本
测试知识库的入库功能，参考：/src/ksapi/main.py
"""

import time
import sys
from pathlib import Path
from knowledge_stack import (
    Configuration,
    ApiClient,
    JobStatusInput,
    FoldersApi,
    DocumentsApi,
    JobsApi,
)

# 配置参数
KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
TARGET_FOLDER_ID = "7eb6007e-41f5-4b9d-b359-1ae5d620c938"

# 测试文件路径
TEST_FILE_PATH = "（根据用户上传的课程文件资源填写！！）"

# 日志文件路径
LOG_FILE = Path(__file__).parent / "test_ingestion_output.txt"

def log_message(log_file, message):
    """记录日志消息到文件和终端"""
    timestamp = time.strftime("%Y-%m-%d %H:%M:%S")
    log_entry = f"[{timestamp}] {message}"
    print(log_entry)
    log_file.write(log_entry + "\n")
    log_file.flush()

def create_client() -> ApiClient:
    """创建知识库客户端"""
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY

    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )

def test_folder_content_query(ks_client, log_file):
    """测试文件夹内容查询功能"""
    log_message(log_file, "=== 测试文件夹内容查询 ===")
    
    try:
        folder_api = FoldersApi(ks_client)
        folder_content_search_result = folder_api.list_folder_contents(
            tenant_id=TENANT_ID,
            folder_id=TARGET_FOLDER_ID,  # 指定目标文件夹ID
            recursive=True,
        )
        
        log_message(log_file, f"文件夹查询成功！共找到 {len(folder_content_search_result.folders)} 个文件夹")
        log_message(log_file, f"共找到 {len(folder_content_search_result.documents)} 个文档")
        
        # 显示前几个文件夹和文档
        if folder_content_search_result.folders:
            log_message(log_file, "\n文件夹:")
            for i, folder in enumerate(folder_content_search_result.folders[:5]):
                log_message(log_file, f"  {i+1}. {folder.name} (ID: {folder.id})")
        
        if folder_content_search_result.documents:
            log_message(log_file, "\n文档列表:")
            for i, doc in enumerate(folder_content_search_result.documents[:10]):
                log_message(log_file, f"  {i+1}. {doc.name} (ID: {doc.id})")
        
        return True
    except Exception as e:
        log_message(log_file, f"文件夹查询失败: {e}")
        return False

def test_document_ingestion(ks_client, file_path, log_file):
    """测试文档入库功能"""
    log_message(log_file, "\n=== 测试文档入库功能 ===")
    
    # 检查文件是否存在
    if not Path(file_path).exists():
        log_message(log_file, f"错误: 文件 {file_path} 不存在")
        return None
    
    try:
        # 读取文件内容
        file_bytes = Path(file_path).read_bytes()
        file_name = Path(file_path).name
        
        log_message(log_file, f"准备入库文件: {file_name} ({len(file_bytes)} 字节)")
        
        # 执行入库 - 使用元组格式传递文件名和文件内容
        documents_api = DocumentsApi(ks_client)
        
        # 使用元组格式 (文件名, 文件字节)
        ingestion_result = documents_api.ingest_document(
            tenant_id=TENANT_ID,
            folder_id=TARGET_FOLDER_ID,
            input_file=(file_name, file_bytes),
        )
        
        ingestion_job_id = ingestion_result.job_id
        log_message(log_file, f"入库任务已提交，任务ID: {ingestion_job_id}")
        
        # 轮询任务状态
        jobs_api = JobsApi(ks_client)
        job_status = JobStatusInput.QUEUED
        max_attempts = 30  # 最多尝试30次
        attempt = 0
        
        log_message(log_file, "等待入库任务完成...")
        while job_status not in {JobStatusInput.FAILED, JobStatusInput.COMPLETED} and attempt < max_attempts:
            attempt += 1
            single_job_result = jobs_api.get_job(
                tenant_id=TENANT_ID,
                job_id=ingestion_job_id,
            )
            
            new_status = single_job_result.status
            if new_status != job_status:
                log_message(log_file, f"任务状态更新: {job_status.value} -> {new_status.value}")
                job_status = new_status
            
            if job_status in {JobStatusInput.FAILED, JobStatusInput.COMPLETED}:
                break
                
            time.sleep(2)  # 等待2秒后再次查询
        
        if job_status == JobStatusInput.COMPLETED:
            log_message(log_file, "✅ 入库任务完成！")
            return ingestion_job_id
        elif job_status == JobStatusInput.FAILED:
            log_message(log_file, "❌ 入库任务失败")
            return None
        else:
            log_message(log_file, f"⚠️ 入库任务超时，当前状态: {job_status.value}")
            return None
            
    except Exception as e:
        log_message(log_file, f"入库过程出错: {e}")
        return None



def main():
    """主测试函数"""
    # 创建日志文件
    with open(LOG_FILE, 'w', encoding='utf-8') as log_file:
        log_message(log_file, "知识库入库测试")
        log_message(log_file, f"测试文件: {TEST_FILE_PATH}")
        
        # 创建客户端
        try:
            ks_client = create_client()
            log_message(log_file, "✅ 知识库客户端创建成功")
        except Exception as e:
            log_message(log_file, f"❌ 客户端创建失败: {e}")
            return
        
        # 测试文件夹内容查询
        folder_test_passed = test_folder_content_query(ks_client, log_file)
        
        # 测试文档入库
        job_id = test_document_ingestion(ks_client, TEST_FILE_PATH, log_file)
        
        if job_id:
            log_message(log_file, f"✅ 入库任务完成，任务ID: {job_id}")
        else:
            log_message(log_file, "❌ 入库任务失败")

if __name__ == "__main__":
    main()