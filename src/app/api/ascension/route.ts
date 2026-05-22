import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { history, era } = await req.json();

    const API_KEY = process.env.AI_API_KEY;
    const API_URL = process.env.AI_API_URL;

    if (!API_KEY || !API_URL) {
      return NextResponse.json({ error: 'API config missing' }, { status: 500 });
    }

    const prompt = `在经历了 第 ${era} 纪元 的漫长进化后，这个生物的研究进度达到了 100%，它突破了维度的限制，完成了终极的“升维 (Ascension)”。\n\n请根据以下它的进化缩影，生成一段关于“宇宙终极真理”的神谕（Oracle）。字数在 100 字左右，语言必须极度空灵、神秘、神性、且带有硬核科幻感，仿佛是从高维度传来的耳语：\n\n${history.map((h: string, i: number) => `节点 ${i+1}: ${h}`).join('\n')}`;

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'mimo-v2-pro',
        messages: [
          { role: 'system', content: 'You are a high-dimensional entity revealing the ultimate cosmic truth. Output only the requested oracle text in pure text without any json formatting.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.9
      })
    });

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim() || '';

    return NextResponse.json({ oracle: content, usage: data.usage?.total_tokens || 0 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
