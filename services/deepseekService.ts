import { OpenAI } from 'openai';

// Initialize DeepSeek Client lazily to avoid initialization order issues
let openai: OpenAI | null = null;

const getOpenAIClient = () => {
  if (!openai) {
    openai = new OpenAI({
      apiKey: 'sk-8e70ecfa564f45b5b33696f7e76f9693',
      baseURL: 'https://api.deepseek.com',
      dangerouslyAllowBrowser: true,
    });
  }
  return openai;
};

const MODEL_CHAT = 'deepseek-chat'; // DeepSeek-V3.2-Exp non-thinking mode
const MODEL_REASONER = 'deepseek-reasoner'; // DeepSeek-V3.2-Exp thinking mode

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
 * Generates exam questions based on a topic or text.
 */
export const generateExamQuestions = async (
  topic: string, 
  counts: { choice: number; trueFalse: number; fillInBlank: number },
  signal?: AbortSignal
) => {
  try {
    const total = counts.choice + counts.trueFalse + counts.fillInBlank;
    const prompt = `Generate ${total} exam questions about "${topic}" for corporate training.
    
    Strictly follow these quantities:
    - ${counts.choice} Single Choice questions (type: 'single_choice'). Provide 4 options.
    - ${counts.trueFalse} True/False questions (type: 'true_false'). Options must be ["正确", "错误"].
    - ${counts.fillInBlank} Fill-in-the-Blank questions (type: 'fill_in_the_blank'). The question text MUST contain "____" (4 underscores) to indicate where the blank is. The 'correctAnswer' must be the specific word or phrase that fills the blank. Options array must be empty.
    
    Output a JSON array of questions with the following structure:
    [
      {
        "text": "题目文本",
        "type": "single_choice",
        "options": ["选项1", "选项2", "选项3", "选项4"],
        "correctAnswer": "选项1"
      },
      {
        "text": "题目文本",
        "type": "true_false",
        "options": ["正确", "错误"],
        "correctAnswer": "正确"
      },
      {
        "text": "题目文本____",
        "type": "fill_in_the_blank",
        "options": [],
        "correctAnswer": "填空内容"
      }
    ]
    
    Important rules:
    1. Do NOT include the "id" field in your output.
    2. Use exact values for "type": 'single_choice', 'true_false', or 'fill_in_the_blank'.
    3. For single_choice questions, provide exactly 4 options.
    4. For true_false questions, options must be exactly ["正确", "错误"].
    5. For fill_in_the_blank questions, options must be an empty array [].
    6. The "correctAnswer" must match exactly one of the options for single_choice and true_false questions.
    7. For fill_in_the_blank questions, the "correctAnswer" must be the exact word or phrase that fills the blank.
    8. Output only JSON, no other text, comments, or explanations.
    9. Ensure the JSON is valid and properly formatted.
    10. Make the questions relevant to the topic and suitable for corporate training.`;

    const response = await getOpenAIClient().chat.completions.create({
      model: MODEL_REASONER,
      messages: [
        { role: 'system', content: 'You are a helpful assistant. Always output valid JSON. Do not include any other text, comments, or explanations in your response.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.6,
      max_tokens: 3000,
      ...(signal && { signal }),
    });
    
    const content = response.choices[0].message.content || "[]";
    return JSON.parse(content);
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