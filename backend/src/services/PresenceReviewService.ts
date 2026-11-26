import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { logLLMError } from '../utils/llmError';
interface PresenceReviewResult {
  presence: 'present' | 'absent' | 'uncertain';
  confidence: number;
  reasons: string[];
}

class PresenceReviewService {
  private apiKey: string;
  private apiUrl: string;
  private model: string;

  constructor() {
    this.apiKey = process.env.DASHSCOPE_API_KEY || process.env.ALIYUN_API_KEY || '';
    this.apiUrl = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
    this.model = process.env.PRESENCE_REVIEW_MODEL || 'qwen-vl-plus';
  }

  async reviewImage(imagePath: string): Promise<PresenceReviewResult> {
    if (!this.apiKey) {
      throw new Error('DASHSCOPE_API_KEY or ALIYUN_API_KEY not configured');
    }

    const fullPath = path.resolve(imagePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Image not found: ${fullPath}`);
    }

    const imageBuffer = fs.readFileSync(fullPath);
    const base64Image = imageBuffer.toString('base64');

    const prompt = `你是一位学习在席检测辅助判断模型。你的任务是：根据提供的图片，判断画面中是否有一个真实用户大概率在摄像头前参与学习。

重要约束：
1. 你不做身份识别，不输出姓名、性别、年龄、种族、情绪等个人信息。
2. 你只输出三分类判断结果。
3. 如果画面中明显有至少一个人脸且看起来是真人（不是照片、海报、屏幕截图），输出 present。
4. 如果画面中没有人脸，或人脸明显是照片/海报/屏幕翻拍，输出 absent。
5. 如果画面质量太差、太暗、或你无法确定，输出 uncertain。

请严格按照以下 JSON 格式输出，不要添加任何其他文字：
{"presence": "present|absent|uncertain", "confidence": 0.0~1.0, "reasons": ["reason1", "reason2"]}`;

    let response;
    try {
      response = await axios.post(
        this.apiUrl,
        {
          model: this.model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:image/jpeg;base64,${base64Image}`,
                  },
                },
              ],
            },
          ],
          max_tokens: 512,
          temperature: 0.1,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 8000,
        }
      );
    } catch (error: any) {
      const detail = logLLMError('[PresenceReviewService] 视觉模型调用失败', error, {
        model: this.model,
      });
      const wrapped: any = new Error(detail);
      wrapped.code = error.code || (error.response ? `HTTP_${error.response.status}` : 'LLM_REQUEST_ERROR');
      throw wrapped;
    }

    const content = response.data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Empty response from AI model');
    }

    // 尝试从内容中提取 JSON
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in AI response');
    }

    const parsed = JSON.parse(jsonMatch[0]);

    const presence = ['present', 'absent', 'uncertain'].includes(parsed.presence)
      ? parsed.presence
      : 'uncertain';

    return {
      presence,
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [String(parsed.reasons || 'no_reason')],
    };
  }
}

export default new PresenceReviewService();
