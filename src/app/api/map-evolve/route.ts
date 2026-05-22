import { NextResponse } from 'next/server';

interface MapEvolveRequest {
  text: string;
  currentEra: string;
  currentYear: number;
  history?: string[];
  isAutoEvent?: boolean;
}

interface MapEvolveResponse {
  description: string;
  highlightedRegions: { name: string; detail: string }[];
  eraName: string;
  bgColors: [string, string];
  usage?: number;
  error?: string;
}

export async function POST(req: Request): Promise<NextResponse<MapEvolveResponse>> {
  try {
    const body = (await req.json()) as MapEvolveRequest;
    const { text, currentEra, currentYear, history, isAutoEvent } = body;

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: '请提供文本内容' } as any, { status: 400 });
    }

    const API_KEY = process.env.AI_API_KEY;
    const API_URL = process.env.AI_API_URL;

    if (!API_KEY || !API_URL) {
      return NextResponse.json({ error: '服务器配置错误' } as any, { status: 500 });
    }

    const coreInstruction = isAutoEvent
      ? `【时代自动推进】当前处于【${currentEra}】（约 ${currentYear} 年），请自动生成一段符合该时代的历史事件描述，重点描述这个时期的重大文明成就、政权变迁或地理发现。`
      : `【用户探索指令】用户想要了解：“${text}”。当前处于【${currentEra}】（约 ${currentYear} 年），请根据用户的兴趣点，描述该时代相关的文明、地理、政权信息。`;

    const prompt = `你现在是一位世界历史与地理学者。请根据用户的需求，描述人类文明演进过程中的关键节点。

${coreInstruction}

过去的历史记录：
${history && history.length > 0 ? history.map((h, i) => `${i + 1}. ${h}`).join('\n') : "暂无历史记录。"}

请返回一个 JSON 对象，包含以下字段：
- description: 对当前时代的详细描述（100-200字），用历史学者的口吻，包含具体的年代、事件、地理信息。
- highlightedRegions: 数组，包含 2-4 个当前时代最重要的地区/文明，每个对象包含：
  - name: 地区/文明名称（如"美索不达米亚"、"古埃及"）
  - detail: 该地区在这一时期的简要描述（30-50字）
- eraName: 当前时代的中文名称（如"青铜时代"、"文艺复兴时期"）
- bgColors: 两个十六进制颜色码的数组，代表该时代的氛围色调（如 ["#1a0a00", "#2a1500"] 代表古文明暖色调）

务必遵守以下规则：
1. 只返回合法的 JSON 字符串
2. 不要包含任何多余的解释说明
3. 不要使用 Markdown 代码块标记
4. 历史信息要准确，包含真实的年代和事件

预期返回示例：
{
  "description": "约公元前3000年，美索不达米亚的苏美尔人创造了楔形文字，这是人类最早的文字系统之一。乌尔城邦兴起，灌溉农业使两河流域成为'肥沃的新月地带'。",
  "highlightedRegions": [
    { "name": "美索不达米亚", "detail": "苏美尔文明兴起，楔形文字诞生，城邦制度形成" },
    { "name": "古埃及", "detail": "尼罗河畔统一王国建立，金字塔建造开始" }
  ],
  "eraName": "青铜时代早期",
  "bgColors": ["#1a0a00", "#2a1500"]
}`;

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'mimo-v2-pro',
        messages: [
          { role: 'system', content: 'You are a helpful assistant that outputs strictly valid JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('AI API 请求失败:', errorData);
      return NextResponse.json({ error: 'AI 接口请求失败' } as any, { status: 500 });
    }

    const data = await response.json();
    let content = data.choices?.[0]?.message?.content?.trim() || '';
    const tokensUsed = data.usage?.total_tokens || 0;

    if (content.startsWith('```json')) {
      content = content.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    } else if (content.startsWith('```')) {
      content = content.replace(/^```\n?/, '').replace(/\n?```$/, '').trim();
    }

    const parsedData = JSON.parse(content) as MapEvolveResponse;
    parsedData.usage = tokensUsed;

    return NextResponse.json(parsedData);
  } catch (error: any) {
    console.error('POST /api/map-evolve 解析错误:', error?.message || String(error));
    return NextResponse.json({ error: '服务器内部错误' } as any, { status: 500 });
  }
}
