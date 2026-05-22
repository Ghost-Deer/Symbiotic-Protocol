import { NextResponse } from 'next/server';

interface EvolveRequest {
  text: string;
  history?: string[];
  survivalDays?: number;
  isAutoEvent?: boolean;
  epoch?: string;
  cosmicTimeStr?: string;
}

interface EvolveResponse {
  color?: string;
  scale?: number;
  speed?: number;
  shapeState?: 'organic' | 'berserk' | 'crystal';
  envState?: 'normal' | 'snow' | 'implosion';
  bgColors?: [string, string];
  description?: string;
  evolutionPath?: string;
  survivalDays?: number;
  shaderParameter?: {
    frequency: number;
    amplitude: number;
    distortion: number;
    edgeGlow: number;
  };
  appendages?: string[]; // 新增：附属器官数组
  satelliteLayout?: 'none' | 'orbit' | 'float' | 'lattice'; // 新增：卫星碎片的排列方式
  nodeFormation?: 'double_helix' | 'mobius' | 'quantum'; // 新增：100个核心子节点的量子阵列形态
  usage?: number; // 新增：单次请求消耗的 token 数量
  error?: string;
}

/**
 * 进化接口 /api/evolve
 * @param req 请求对象
 * @returns 返回 AI 解析出的包含 color, scale, speed 的 JSON
 */
export async function POST(req: Request): Promise<NextResponse<EvolveResponse>> {
  try {
    const body = (await req.json()) as EvolveRequest;
    const { text, history, survivalDays, isAutoEvent, epoch, cosmicTimeStr } = body;

    // 边界条件：确保用户提供了输入文本
    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: '请提供文本内容 (text 字段)' }, { status: 400 });
    }

    const API_KEY = process.env.AI_API_KEY;
    const API_URL = process.env.AI_API_URL;

    // 边界条件：确保环境变量已正确配置
    if (!API_KEY || !API_URL) {
      console.error('环境变量 AI_API_KEY 或 AI_API_URL 未设置');
      return NextResponse.json({ error: '服务器配置错误' }, { status: 500 });
    }

    // 根据是否为突发事件决定不同的系统核心提示词
    const coreInstruction = isAutoEvent 
      ? `【自然演化推演】：在当前的宇宙纪元【${epoch || '未知'}】阶段（宇宙已度过 ${cosmicTimeStr || '0'}），你需要自发推进一次符合当前纪元物理规律的重大演化事件。请在 description 中详细描绘这场演化，并让观测体的形态发生对应的转变！`
      : `【观测干预指令】：请分析观测聚焦条件：“${text}”，根据当前宇宙纪元【${epoch || '未知'}】（已度过 ${cosmicTimeStr || '0'}），推断出观测体接下来会发生怎样的物理形态演化。`;

    // 构建发给 AI 的提示词，强制要求只输出 JSON 格式
    const prompt = `你现在是宇宙的观测者。请根据当前的宇宙寿命（以亿年为单位），给出符合物理演化规律的指令。
早期请在 description 中返回关于温度、密度、夸克聚合的数据。
中期请在 description 中返回关于超新星爆发、重元素合成的数据。
后期（当前地球阶段）请在 description 中返回关于有机分子、生命信号、甚至文明电磁波的数据。
你的日志应该是一部“宇宙简史”，而不是单纯的“生物突变”。

${coreInstruction}

当前宇宙历时：${cosmicTimeStr || '0'}。
过去 5 次演化的历史摘要如下：
${history && history.length > 0 ? history.map((h, i) => `${i + 1}. ${h}`).join('\n') : "无历史记录，这是大爆炸的起点。"}

你需要返回一个 JSON 数据格式，包含以下字段：
- color: 天体/观测体的颜色，使用十六进制颜色码 (例如: "#ff00cc")
- scale: 观测体的缩放比例，浮点数，默认约 1.5，范围在 0.5 到 3.0 之间
- speed: 运转和波动速度乘数，浮点数，默认约 1.0，范围在 0.1 到 5.0 之间
- shapeState: 描述观测体形态的状态，必须是这三个字符串之一："organic" (有机平滑)、"berserk" (狂暴剧烈)、"crystal" (结晶/冰冷)
- envState: 环境状态，只能是这三个之一："normal" (常规浮动)、"snow" (极寒环境，缓慢飘落)、"implosion" (坍缩，流光向心汇聚)
- bgColors: 环境背景的渐变颜色，包含两个十六进制颜色码的数组 (例如: ["#050505", "#1a1a2e"])
- description: 宇宙简史日志。用严谨的宇宙学或物理学口吻解释这次演化，并包含对应阶段的具体数据（如温度、密度、化学元素、生命信号等）。如果在演化中达到了极高能量转化率，请在描述中明确包含字眼：“能量转化率 99.999%”，这将触发隐藏的维度编织视觉特效！
- evolutionPath: 这个演化阶段的专有名字（例如：“夸克-胶子等离子体”、“超新星遗迹”或“行星大气形成”）
- survivalDays: 整数，代表微调后的推进数值（用于底层进度，必须略大于传给你的数值）。
- shaderParameter: 生物表面纹理与发光的高级参数控制对象，必须包含以下四个数值字段：
  - frequency: 噪波频率 (0.5 到 5.0，值越大细节越细碎嶙峋)
  - amplitude: 噪波振幅 (0.0 到 1.0，值越大形状扭曲变形越夸张)
  - distortion: 噪波演化速度/扭曲度 (0.1 到 5.0，控制表面波动的剧烈程度)
  - edgeGlow: 边缘发光(Fresnel)强度 (0.5 到 5.0，值越大边缘越流光溢彩，适合能量过载的形态)
- appendages: 字符串数组，代表生物当前进化出的额外器官或结构。你可以根据环境和状态，决定它是否长出这些结构（可以选择 0 到 5 个）：
  - "rings" (环绕带，代表引力场或星环)
  - "core" (高亮内核，代表能量结晶或心脏碎片)
  - "shell" (外层防护骨架，代表防御形态)
  - "tentacles" (能量触须/突刺，代表攻击性或感知蔓延)
  - "satellites" (能量碎片/伴星，代表能量过载分裂出的小型子体)
- satelliteLayout: 字符串，当 appendages 包含 "satellites" 时生效，决定碎片的阵列结构。必须是这四个之一："none"、"orbit" (环绕轨道)、"float" (随机漂浮)、"lattice" (对称晶格阵列)。
- nodeFormation: 字符串，决定构成核心生命体的 100 个微型子节点的运转阵型。必须是这三个之一："double_helix" (双螺旋结构)、"mobius" (莫比乌斯环)、"quantum" (量子纠缠态随机闪烁)。

务必遵守以下规则：
1. 只能返回合法的 JSON 字符串。
2. 不要包含任何多余的解释说明。
3. 不要使用 Markdown 代码块标记（如 \`\`\`json）。

预期返回示例:
{
  "color": "#00ffcc",
  "scale": 1.5,
  "speed": 1.2,
  "shapeState": "organic",
  "envState": "normal",
  "bgColors": ["#050505", "#002233"],
  "description": "感知到纯净水源，细胞膜变得更加通透活跃。",
  "evolutionPath": "水生初生体",
  "survivalDays": 3650,
  "shaderParameter": {
    "frequency": 1.5,
    "amplitude": 0.2,
    "distortion": 1.0,
    "edgeGlow": 1.5
  },
  "appendages": ["core", "tentacles", "satellites"],
  "satelliteLayout": "lattice",
  "nodeFormation": "double_helix"
}`;

    // 向 AI 接口发送请求
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'mimo-v2-pro', // NOTE: 此处模型名称可根据您实际使用的 API 调整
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
      return NextResponse.json({ error: 'AI 接口请求失败' }, { status: 500 });
    }

    const data = await response.json();
    let content = data.choices?.[0]?.message?.content?.trim() || '';
    const tokensUsed = data.usage?.total_tokens || 0; // 从 AI 接口的 usage 对象提取

    // HACK: 尽管要求了不使用 Markdown 代码块，但有些模型依然会加上，这里做一下兼容处理以防解析失败
    if (content.startsWith('```json')) {
      content = content.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    } else if (content.startsWith('```')) {
      content = content.replace(/^```\n?/, '').replace(/\n?```$/, '').trim();
    }

    // 解析 AI 返回的 JSON 字符串
    const parsedData = JSON.parse(content) as EvolveResponse;
    parsedData.usage = tokensUsed; // 将使用量强行挂载回下发给前端的响应体中

    return NextResponse.json(parsedData);
  } catch (error: any) {
    // 仅打印纯文本错误信息，避免打印复杂的 Error 或 Request 对象导致 Circular Reference
    console.error('POST /api/evolve 解析错误:', error?.message || String(error));
    return NextResponse.json({ error: '服务器内部错误' }, { status: 500 });
  }
}
