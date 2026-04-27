// 测试文档状态解析逻辑

// 模拟 parseDocumentStatus 函数
function parseDocumentStatus(doc: any): { status: string; statusColor: string; selectable: boolean; progress?: number } {
  // KS2 API 文档状态字段分析
  // 实际状态存储在：active_version.metadata.pipeline_state.status
  // 四种状态：completed, processing, pending, failed

  const hasActiveVersion = !!doc.active_version?.id;

  // 获取处理状态（小写）
  const pipelineState = doc.active_version?.metadata?.pipeline_state;
  const processingStatus = (pipelineState?.status || '').toLowerCase();

  // 获取处理进度（如果有）
  const progress = pipelineState?.chunks_processed || 0;

  // 如果文档被归档，显示不可用
  if (doc.status === 'ARCHIVED') {
    return { status: '已归档', statusColor: 'bg-gray-100 text-gray-600', selectable: false };
  }

  // 根据处理状态返回对应的状态
  switch (processingStatus) {
    case 'completed':
      // 处理完成，可以使用
      return {
        status: '就绪',
        statusColor: 'bg-green-50 text-green-700',
        selectable: true
      };

    case 'processing':
      // 正在处理中
      return {
        status: progress > 0 ? `解析中 ${Math.round(progress)}%` : '解析中',
        statusColor: 'bg-blue-50 text-blue-700',
        selectable: false,
        progress
      };

    case 'pending':
      // 等待处理
      return {
        status: '等待解析',
        statusColor: 'bg-yellow-50 text-yellow-700',
        selectable: false
      };

    case 'failed':
      // 处理失败
      return {
        status: '解析失败',
        statusColor: 'bg-red-50 text-red-700',
        selectable: false
      };

    default:
      // 如果没有活跃版本或状态未知
      if (!hasActiveVersion) {
        return {
          status: '等待解析',
          statusColor: 'bg-yellow-50 text-yellow-700',
          selectable: false
        };
      }
      // 默认状态
      return {
        status: '处理中',
        statusColor: 'bg-yellow-50 text-yellow-700',
        selectable: false
      };
  }
}

// 测试用例
const testCases = [
  {
    name: 'completed 状态',
    doc: {
      id: 'doc-1',
      name: '测试文档1.pdf',
      active_version: {
        id: 'ver-1',
        metadata: {
          pipeline_state: {
            status: 'completed',
            chunks_processed: 100
          }
        }
      }
    }
  },
  {
    name: 'processing 状态（有进度）',
    doc: {
      id: 'doc-2',
      name: '测试文档2.pdf',
      active_version: {
        id: 'ver-2',
        metadata: {
          pipeline_state: {
            status: 'processing',
            chunks_processed: 45
          }
        }
      }
    }
  },
  {
    name: 'processing 状态（无进度）',
    doc: {
      id: 'doc-3',
      name: '测试文档3.pdf',
      active_version: {
        id: 'ver-3',
        metadata: {
          pipeline_state: {
            status: 'processing'
          }
        }
      }
    }
  },
  {
    name: 'pending 状态',
    doc: {
      id: 'doc-4',
      name: '测试文档4.pdf',
      active_version: {
        id: 'ver-4',
        metadata: {
          pipeline_state: {
            status: 'pending'
          }
        }
      }
    }
  },
  {
    name: 'failed 状态',
    doc: {
      id: 'doc-5',
      name: '测试文档5.pdf',
      active_version: {
        id: 'ver-5',
        metadata: {
          pipeline_state: {
            status: 'failed'
          }
        }
      }
    }
  },
  {
    name: '无活跃版本',
    doc: {
      id: 'doc-6',
      name: '测试文档6.pdf',
      active_version: null
    }
  },
  {
    name: 'ARCHIVED 状态',
    doc: {
      id: 'doc-7',
      name: '测试文档7.pdf',
      status: 'ARCHIVED',
      active_version: {
        id: 'ver-7',
        metadata: {
          pipeline_state: {
            status: 'completed'
          }
        }
      }
    }
  },
  {
    name: '未知状态',
    doc: {
      id: 'doc-8',
      name: '测试文档8.pdf',
      active_version: {
        id: 'ver-8',
        metadata: {
          pipeline_state: {
            status: 'unknown'
          }
        }
      }
    }
  }
];

console.log('=== 文档状态解析测试 ===\n');

testCases.forEach((testCase, index) => {
  const result = parseDocumentStatus(testCase.doc);
  console.log(`[${index + 1}] ${testCase.name}`);
  console.log(`    状态: ${result.status}`);
  console.log(`    样式: ${result.statusColor}`);
  console.log(`    可选: ${result.selectable}`);
  if (result.progress !== undefined) {
    console.log(`    进度: ${result.progress}%`);
  }
  console.log();
});

console.log('=== 测试完成 ===');
