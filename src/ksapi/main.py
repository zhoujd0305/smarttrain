from functools import lru_cache
from pathlib import Path
from knowledge_stack import (
    Configuration,
    ApiClient,
    JobStatusInput,
    ReqSearchChunks,
    SearchApi,
    FoldersApi,
    DocumentsApi,
    JobsApi,
)

KNOWLEDGE_STACK_BASE_URL = "https://ks-api.newbund31.com:18000"
API_KEY = "sk-tenant-QIGGiiESIGDThvRz2VKdjdk33ApxllICtKh4ySj0-X5Qx6EXxAhzbNEwIJ91lgGD"
TENANT_ID = "e74ec3cb-7fd9-433c-9b11-30fde537601b"
TARGET_FOLDER_ID = "7eb6007e-41f5-4b9d-b359-1ae5d620c938"

@lru_cache(maxsize=1)
def create_client() -> ApiClient:
    configuration = Configuration(host=KNOWLEDGE_STACK_BASE_URL)
    configuration.access_token = API_KEY

    return ApiClient(
        configuration=configuration,
        header_name="Authorization",
        header_value=f"Bearer {API_KEY}",
    )


def main():
    ks_client = create_client()

    # 文件夹内容查询
    # folder_api = FoldersApi(ks_client)
    # folder_content_search_result = folder_api.list_folder_contents(
    #     tenant_id=TENANT_ID,
    #     recursive=True,
    # )
    # print(folder_content_search_result)

    # 入库处理任务查询
    # jobs_api = JobsApi(ks_client)
    # jobs_search_result = jobs_api.list_jobs(
    #     tenant_id=TENANT_ID,
    #     status_filter=JobStatusInput.COMPLETED
    # )
    # print(jobs_search_result)
    # 查询单个任务
    # single_job_result = jobs_api.get_job(
    #     tenant_id=TENANT_ID,
    #     job_id="887a1449-08de-456c-b502-0049764ec9af", # A completed example
    # )
    # print(single_job_result.status)

    # # 文件入库
    # documents_api = DocumentsApi(ks_client)
    # file_bytes = Path("myfile.pdf").read_bytes()
    # ingestion_result = documents_api.ingest_document(
    #     tenant_id=TENANT_ID,
    #     folder_id=TARGET_FOLDER_ID,
    #     input_file=file_bytes,
    # )
    # ingestion_job_id = ingestion_result.job_id
    # # 轮训任务结果
    # job_status = JobStatusInput.QUEUED
    # while job_status not in {JobStatusInput.FAILED, JobStatusInput.COMPLETED}:
    #     single_job_result = jobs_api.get_job(
    #         tenant_id=TENANT_ID,
    #         job_id=ingestion_job_id,
    #     )
    #     print(single_job_result.status)

    # 查询Chunk
    search_api = SearchApi(ks_client)
    chunks = search_api.search_chunks(
        tenant_id=TENANT_ID,
        req_search_chunks=ReqSearchChunks(
            query="突发安全事件如何处理？",
            top_k=10, #查询数量
            score_threshold=0.01, # 相似度阀值
            folder_ids=[TARGET_FOLDER_ID],
            search_mode="hybrid", # dense, sparse
            oversampling_factor=2.0, # 仅在hybrid模式支持
        )
    )

    print(chunks)
    



if __name__ == "__main__":
    main()
