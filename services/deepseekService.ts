import { OpenAI } from 'openai';
import { examApi } from './apiService';

// Initialize Alibaba Qwen Client lazily to avoid initialization order issues
let openai: OpenAI | null = null;

const getOpenAIClient = () => {
  if (!openai) {
    openai = new OpenAI({
      apiKey: process.env.ALIYUN_API_KEY || 'sk-64bca1e97413475ead6a116f3298b757',
      baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      dangerouslyAllowBrowser: true,
    });
  }
  return openai;
};

const MODEL_CHAT = 'qwen3.5-plus'; // Alibaba Qwen chat model
const MODEL_REASONER = 'qwen3.5-plus'; // Alibaba Qwen reasoning model

/**
 * Generates a video script based on raw training material text.
 */
export const generateVideoScript = async (rawText: string, tone: string = "Professional"): Promise<string> => {
  try {
    const prompt = `
      You are an expert instructional designer. 
      Convert the following raw training material into a concise, engaging video script for a Digital Human avatar to read.
      
      Tone: ${tone}
      Target Audience: Corporate Employees
      
      Raw Material:
      ${rawText}
      
      Output only the script text to be spoken. Do not include scene directions unless necessary for context in brackets.
    `;

    const response = await getOpenAIClient().chat.completions.create({
      model: MODEL_CHAT,
      messages: [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 1000,
    });

    return response.choices[0].message.content || "Failed to generate script.";
  } catch (error) {
    console.error("Error generating script:", error);
    return "Error generating script. Please try again.";
  }
};

/**
 * Generates exam questions based on a topic or text via backend API.
 */
export const generateExamQuestions = async (
  topic: string,
  counts: { choice: number; multipleChoice: number; trueFalse: number; fillInBlankSingle: number; fillInBlankMulti: number },
  signal?: AbortSignal
) => {
  try {
    // Create a timeout controller if signal is not provided
    const timeoutController = new AbortController();
    const finalSignal = signal || timeoutController.signal;

    // Set a longer timeout for exam generation
    const timeoutId = setTimeout(() => {
      timeoutController.abort();
    }, 60000);

    try {
      // Call backend API using apiService with longer timeout
      const response = await examApi.generateExam({
        courseContent: topic,
        questionType: 'mixed', // Pass mixed type, backend will handle distribution based on counts
        questionCount: counts.choice + counts.multipleChoice + counts.trueFalse + counts.fillInBlankSingle + counts.fillInBlankMulti,
        countChoice: counts.choice,
        countMultipleChoice: counts.multipleChoice,
        countTrueFalse: counts.trueFalse,
        countFillInBlank: counts.fillInBlankSingle,
        countFillInBlankMulti: counts.fillInBlankMulti
      }, {
        timeout: 60000 // Set longer timeout for exam generation
      });

      clearTimeout(timeoutId);
      return response.questions || [];
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  } catch (error) {
    console.error("Error generating exam:", error);
    return [];
  }
};

/**
 * Chat with AI Tutor
 */
export const chatWithTutor = async (message: string, history: {role: string, parts: {text: string}[]}[] = []) => {
  try {
    // Convert history format to OpenAI format
    const formattedHistory = history.map(h => ({
      role: h.role as 'system' | 'user' | 'assistant',
      content: h.parts[0].text
    }));

    const response = await getOpenAIClient().chat.completions.create({
      model: MODEL_CHAT,
      messages: [
        { role: 'system', content: 'You are a helpful corporate AI Tutor. Answer questions briefly and professionally.' },
        ...formattedHistory,
        { role: 'user', content: message }
      ],
      temperature: 0.7,
      max_tokens: 500,
    });

    return response.choices[0].message.content || "I am having trouble connecting to the knowledge base right now.";
  } catch (error) {
    console.error("Chat error:", error);
    return "I am having trouble connecting to the knowledge base right now.";
  }
};