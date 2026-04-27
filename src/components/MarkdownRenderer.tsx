import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
  if (!content) {
    return <p className="text-gray-500 text-center py-8">暂无内容</p>;
  }

  return (
    <div className={`markdown-report ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-2xl font-bold text-gray-900 mt-8 mb-6 pb-3 border-b-2 border-blue-500">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-xl font-bold text-gray-800 mt-7 mb-4 pl-4 border-l-4 border-blue-400">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-lg font-semibold text-gray-800 mt-6 mb-3 flex items-center">
              <span className="w-2 h-2 bg-blue-400 rounded-full mr-3"></span>
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-base font-semibold text-gray-700 mt-5 mb-2">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="text-gray-700 leading-relaxed mb-4 text-justify">
              {children}
            </p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-gray-900 bg-yellow-50 px-1 rounded">
              {children}
            </strong>
          ),
          em: ({ children }) => (
            <em className="text-gray-600 italic">
              {children}
            </em>
          ),
          ul: ({ children }) => (
            <ul className="my-4 space-y-2">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-4 space-y-2 list-decimal list-inside">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="text-gray-700 leading-relaxed pl-2 flex items-start">
              <span className="w-1.5 h-1.5 bg-blue-400 rounded-full mr-3 mt-2 flex-shrink-0"></span>
              <span className="flex-1">{children}</span>
            </li>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-blue-300 bg-blue-50 pl-4 py-3 pr-4 my-5 rounded-r-lg">
              <div className="text-gray-700 italic">
                {children}
              </div>
            </blockquote>
          ),
          code: ({ children, className: codeClassName }) => {
            const isInline = !codeClassName;
            return isInline ? (
              <code className="bg-gray-100 text-gray-800 px-2 py-0.5 rounded text-sm font-mono">
                {children}
              </code>
            ) : (
              <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto my-5">
                <code className={`${codeClassName} text-sm font-mono`}>
                  {children}
                </code>
              </pre>
            );
          },
          pre: ({ children }) => (
            <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto my-5 shadow-lg">
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-6 rounded-lg border border-gray-200 shadow-sm">
              <table className="w-full border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-gray-50">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border border-gray-200 px-4 py-3 text-left text-sm font-semibold text-gray-700 bg-gray-50">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-gray-200 px-4 py-3 text-sm text-gray-700">
              {children}
            </td>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-gray-50 transition-colors">
              {children}
            </tr>
          ),
          hr: () => (
            <hr className="my-8 border-t-2 border-gray-100" />
          ),
          a: ({ children, href }) => (
            <a
              href={href}
              className="text-blue-600 hover:text-blue-800 underline transition-colors"
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>

      <style>{`
        .markdown-report {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
          line-height: 1.8;
          color: #374151;
        }

        .markdown-report h1:first-child {
          margin-top: 0;
        }

        .markdown-report ul ul,
        .markdown-report ol ol,
        .markdown-report ul ol,
        .markdown-report ol ul {
          margin-top: 0.5rem;
          margin-bottom: 0.5rem;
          margin-left: 1rem;
        }

        .markdown-report ul ul li,
        .markdown-report ol ol li,
        .markdown-report ul ol li,
        .markdown-report ol ul li {
          list-style-type: circle;
        }

        .markdown-report blockquote p:last-child {
          margin-bottom: 0;
        }

        .markdown-report blockquote p:first-child {
          margin-top: 0;
        }

        .markdown-report table tbody tr:nth-child(even) {
          background-color: #f9fafb;
        }

        .markdown-report img {
          max-width: 100%;
          height: auto;
          border-radius: 0.5rem;
          margin: 1rem 0;
        }

        .markdown-report p:empty {
          display: none;
        }
      `}</style>
    </div>
  );
};

export default MarkdownRenderer;
