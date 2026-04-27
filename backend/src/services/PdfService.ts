import { JSDOM } from 'jsdom';
import { marked } from 'marked';
import path from 'path';
import fs from 'fs';

// 字体配置 - 使用项目自带的 SIMHEI 字体
const projectRoot = path.resolve(__dirname, '../..');
const simheiFontPath = path.join(projectRoot, 'assets/fonts/SIMHEI.TTF');

// 配置字体 - 使用 SIMHEI 支持中文
const fonts: any = {
  Roboto: {
    normal: simheiFontPath,
    bold: simheiFontPath,
    italics: simheiFontPath,
    bolditalics: simheiFontPath,
  }
};

console.log(`[PdfService] 字体配置: 使用 SIMHEI 字体 (${simheiFontPath})`);

/**
 * 将 Markdown 转换为 HTML
 */
function markdownToHtml(markdown: string): string {
  if (!markdown || typeof markdown !== 'string') {
    return '<p></p>';
  }

  // 使用 marked 将 Markdown 转换为 HTML
  const html = marked.parse(markdown, {
    gfm: true,
    breaks: true,
  });

  return typeof html === 'string' ? html : '';
}

/**
 * 简单的 HTML 到 pdfmake 内容转换器
 * 不依赖浏览器环境
 */
function htmlToPdfContent(html: string): any[] {
  // 创建 JSDOM 实例来解析 HTML
  const dom = new JSDOM(`<!DOCTYPE html><html><body>${html}</body></html>`);
  const document = dom.window.document;
  const body = document.body;

  const content: any[] = [];

  function parseElement(element: Element): any {
    const tagName = element.tagName.toLowerCase();

    switch (tagName) {
      case 'h1':
        return {
          text: element.textContent || '',
          fontSize: 18,
          bold: true,
          color: '#1a1a1a',
          margin: [0, 10, 0, 10],
        };
      case 'h2':
        return {
          text: element.textContent || '',
          fontSize: 14,
          bold: true,
          color: '#333333',
          margin: [0, 15, 0, 5],
        };
      case 'h3':
        return {
          text: element.textContent || '',
          fontSize: 12,
          bold: true,
          margin: [0, 10, 0, 5],
          color: '#444444',
        };
      case 'h4':
        return {
          text: element.textContent || '',
          fontSize: 11,
          bold: true,
          margin: [0, 8, 0, 4],
          color: '#555555',
        };
      case 'p':
        return {
          text: element.textContent || '',
          fontSize: 10,
          margin: [0, 4, 0, 4],
          lineHeight: 1.5,
        };
      case 'ul':
        const ulItems = Array.from(element.children).map(li => ({
          text: li.textContent || '',
          fontSize: 10,
          margin: [0, 2, 0, 2],
        }));
        return {
          ul: ulItems,
          margin: [0, 4, 0, 4],
        };
      case 'ol':
        const olItems = Array.from(element.children).map(li => ({
          text: li.textContent || '',
          fontSize: 10,
          margin: [0, 2, 0, 2],
        }));
        return {
          ol: olItems,
          margin: [0, 4, 0, 4],
        };
      case 'li':
        return {
          text: element.textContent || '',
          fontSize: 10,
          margin: [0, 2, 0, 2],
        };
      case 'table':
        return parseTable(element);
      case 'thead':
      case 'tbody':
        // thead/tbody 会被 table 解析器处理，这里直接处理子元素
        const rows = Array.from(element.children)
          .filter(child => child.tagName.toLowerCase() === 'tr')
          .map(tr => parseElement(tr));
        return rows;
      case 'tr':
        const cells = Array.from(element.children)
          .filter(child => ['td', 'th'].includes(child.tagName.toLowerCase()))
          .map(cell => ({
            text: cell.textContent || '',
            fontSize: 9,
            bold: cell.tagName.toLowerCase() === 'th',
          }));
        return cells;
      case 'td':
      case 'th':
        return {
          text: element.textContent || '',
          fontSize: 9,
          bold: tagName === 'th',
        };
      case 'code':
        return {
          text: element.textContent || '',
          fontSize: 9,
          background: '#f5f5f5',
          margin: [4, 2, 4, 2],
        };
      case 'pre':
        return {
          text: element.textContent || '',
          fontSize: 9,
          background: '#f5f5f5',
          margin: [4, 4, 4, 4],
          preserveLeadingSpaces: true,
        };
      case 'blockquote':
        return {
          text: element.textContent || '',
          italics: true,
          color: '#666666',
          margin: [10, 4, 0, 4],
        };
      case 'strong':
      case 'b':
        return {
          text: element.textContent || '',
          bold: true,
          color: '#000000',
        };
      case 'em':
      case 'i':
        return {
          text: element.textContent || '',
          italics: true,
        };
      case 'br':
        return { text: '\n' };
      case 'hr':
        return {
          canvas: [
            {
              type: 'line',
              x1: 0,
              y1: 0,
              x2: 515,
              y2: 0,
              lineWidth: 1,
              lineColor: '#cccccc',
            },
          ],
          margin: [0, 10, 0, 10],
        };
      default:
        // 递归处理子元素
        if (element.children.length > 0) {
          const children = Array.from(element.children)
            .map(child => parseElement(child))
            .filter(item => item !== null);
          if (children.length === 1) {
            return children[0];
          }
          return children;
        }
        return {
          text: element.textContent || '',
          fontSize: 10,
        };
    }
  }

  /**
   * 解析表格元素
   */
  function parseTable(tableElement: Element): any {
    const headers: any[] = [];
    const body: any[][] = [];

    // 解析表头
    const thead = tableElement.querySelector('thead');
    if (thead) {
      const headerRow = thead.querySelector('tr');
      if (headerRow) {
        Array.from(headerRow.children).forEach(th => {
          headers.push({
            text: th.textContent || '',
            bold: true,
            fillColor: '#f5f5f5',
            fontSize: 9,
            alignment: 'center',
          });
        });
      }
    }

    // 解析表格内容
    const tbody = tableElement.querySelector('tbody');
    const rows = tbody ? Array.from(tbody.children) : Array.from(tableElement.children).filter(child => child.tagName.toLowerCase() === 'tr');

    rows.forEach(row => {
      const rowData: any[] = [];
      Array.from(row.children).forEach(cell => {
        rowData.push({
          text: cell.textContent || '',
          fontSize: 9,
          margin: [2, 2, 2, 2],
        });
      });
      if (rowData.length > 0) {
        body.push(rowData);
      }
    });

    // 构建 pdfmake 表格定义
    const tableBody = headers.length > 0 ? [headers, ...body] : body;

    return {
      table: {
        headerRows: headers.length > 0 ? 1 : 0,
        widths: headers.length > 0 ? Array(headers.length).fill('*') : (body[0] ? Array(body[0].length).fill('*') : ['*']),
        body: tableBody,
      },
      layout: {
        hLineWidth: (i: number, node: any) => 0.5,
        vLineWidth: (i: number, node: any) => 0.5,
        hLineColor: (i: number, node: any) => '#cccccc',
        vLineColor: (i: number, node: any) => '#cccccc',
        paddingLeft: (i: number, node: any) => 4,
        paddingRight: (i: number, node: any) => 4,
        paddingTop: (i: number, node: any) => 4,
        paddingBottom: (i: number, node: any) => 4,
      },
      margin: [0, 5, 0, 15],
    };
  }

  // 处理 body 的直接子元素
  Array.from(body.children).forEach(child => {
    const parsed = parseElement(child);
    if (Array.isArray(parsed)) {
      content.push(...parsed);
    } else if (parsed) {
      content.push(parsed);
    }
  });

  return content;
}

/**
 * 核心：将 Markdown 转换为 PDF Buffer
 */
export async function generatePdfFromMarkdown(
  markdown: string,
  title: string = '考情分析报告'
): Promise<Buffer> {
  // 参数校验
  if (!markdown || typeof markdown !== 'string') {
    console.warn('[PdfService] Invalid markdown content, using empty string');
    markdown = '';
  }
  if (!title || typeof title !== 'string') {
    title = '考情分析报告';
  }

  try {
    console.log('[PdfService] A. 开始生成 PDF...');

    // 1. 将 Markdown 转换为 HTML
    console.log('[PdfService] A.1 将 Markdown 转换为 HTML...');
    const htmlContent = markdownToHtml(markdown);
    console.log(`[PdfService] A.2 HTML 内容长度: ${htmlContent.length} 字符`);

    // 2. 将 HTML 转换为 pdfmake 的内容定义
    console.log('[PdfService] A.3 将 HTML 转换为 pdfmake 内容定义...');
    const contentDefinition = htmlToPdfContent(htmlContent);
    console.log(`[PdfService] A.4 内容定义元素数量: ${contentDefinition.length}`);

    // 3. 构建文档定义
    console.log('[PdfService] A.5 构建文档定义...');
    const docDefinition: any = {
      content: [
        // 标题
        {
          text: title,
          style: 'header',
          alignment: 'center',
          margin: [0, 0, 0, 20],
        },
        // 分隔线
        {
          canvas: [
            {
              type: 'line',
              x1: 0,
              y1: 0,
              x2: 515,
              y2: 0,
              lineWidth: 2,
              lineColor: '#0066cc',
            },
          ],
          margin: [0, 0, 0, 20],
        },
        // 内容
        ...contentDefinition,
      ],
      styles: {
        header: {
          fontSize: 20,
          bold: true,
          color: '#1a1a1a',
        },
      },
      defaultStyle: {
        font: 'Roboto',
        fontSize: 10,
        lineHeight: 1.5,
      },
      pageSize: 'A4',
      pageMargins: [40, 60, 40, 60],
      header: (currentPage: number) => {
        return {
          text: '智能培训平台 - AI分析报告',
          alignment: 'right',
          fontSize: 8,
          margin: [0, 20, 40, 0],
          color: '#999999',
        };
      },
      footer: (currentPage: number, pageCount: number) => {
        return {
          text: `第 ${currentPage} 页，共 ${pageCount} 页`,
          alignment: 'center',
          fontSize: 9,
          color: '#666666',
          margin: [0, 20, 0, 0],
        };
      },
    };

    // 4. 生成 PDF - 使用 Node.js 专用的 PdfPrinter
    console.log('[PdfService] B. 开始写入 PDF 数据流...');

    // 🚨 正确导入 pdfmake 的 Printer 类 (从 js/Printer 路径导入)
    const PrinterModule = require('pdfmake/js/Printer');
    const PdfPrinter = PrinterModule.default || PrinterModule;

    if (typeof PdfPrinter !== 'function') {
      throw new Error('极其异常: 无法找到 PdfPrinter 构造函数，当前模块结构为: ' + JSON.stringify(Object.keys(PrinterModule)));
    }

    // 创建简单的 urlResolver 来避免 resolveUrls 报错
    const urlResolver = {
      resolve: () => {},
      resolved: async () => {}
    };

    console.log('[PdfService] B.1 创建 PdfPrinter 实例...');
    const printer = new PdfPrinter(fonts, null, urlResolver);

    console.log('[PdfService] B.2 调用 createPdfKitDocument...');

    // createPdfKitDocument 是 async 函数，需要 await
    const pdfDoc = await printer.createPdfKitDocument(docDefinition);

    console.log('[PdfService] B.3 pdfDoc 类型:', typeof pdfDoc);
    console.log('[PdfService] B.4 pdfDoc 的键有:', Object.keys(pdfDoc));
    console.log('[PdfService] B.5 pdfDoc.on 类型:', typeof pdfDoc.on);

    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];

      // pdfDoc 是 PDFKit 文档，是一个可读流
      if (pdfDoc && typeof pdfDoc.on === 'function') {
        pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
        pdfDoc.on('end', () => {
          console.log('[PdfService] C. 拼接完成');
          resolve(Buffer.concat(chunks));
        });
        pdfDoc.on('error', (err: any) => {
          console.error('[PdfService] PDFKit 流报错:', err);
          reject(err);
        });

        // 必须手动结束流
        pdfDoc.end();
      } else {
        reject(new Error('PDF 文档对象不是有效的流'));
      }
    });
  } catch (error) {
    console.error('[PdfService] PDF generation failed:', error);
    throw new Error(`PDF 生成失败: ${error instanceof Error ? error.message : '未知错误'}`);
  }
}

export default {
  generatePdfFromMarkdown,
};
