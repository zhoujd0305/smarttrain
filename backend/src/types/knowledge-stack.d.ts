declare module 'knowledge-stack' {
  export class Configuration {
    constructor(config: {
      host: string;
      accessToken: string;
    });
  }

  export class ApiClient {
    constructor(config: {
      configuration: Configuration;
      headerName: string;
      headerValue: string;
    });
  }

  export class FoldersApi {
    constructor(client: ApiClient);
    listFolderContents(params: {
      tenantId: string;
      folderId?: string | null;
      recursive?: boolean;
      content_type?: string;
    }): Promise<any>;
  }

  export class DocumentsApi {
    constructor(client: ApiClient);
    ingestDocument(params: {
      tenantId: string;
      folderId: string;
      inputFile: Buffer;
      filename: string;
    }): Promise<{ jobId: string }>;
  }

  export class JobsApi {
    constructor(client: ApiClient);
    getJob(params: {
      tenantId: string;
      jobId: string;
    }): Promise<{ status: string }>;
  }

  export class SearchApi {
    constructor(client: ApiClient);
    searchChunks(params: {
      tenantId: string;
      reqSearchChunks: ReqSearchChunks;
    }): Promise<{ results: any[] }>;
  }

  export interface ReqSearchChunks {
    query: string;
    topK: number;
    scoreThreshold: number;
    folderIds: string[];
    searchMode: string;
    oversamplingFactor: number;
  }
}