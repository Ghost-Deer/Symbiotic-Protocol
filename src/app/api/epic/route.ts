import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { history } = await req.json();

    const API_KEY = process.env.AI_API_KEY;
    const API_URL = process.env.AI_API_URL;

    if (!API_KEY || !API_URL) {
      return NextResponse.json({ error: 'API config missing' }, { status: 500 });
    }

    const prompt = `你是一个宇宙史诗编年史记录者。请根据以下这个生物在过去十个世代的进化历程，为其谱写一段宏大的“物种史诗”（约 150-200 字，要求文风沧桑、宏大、极具科幻史诗感）：\n\n${history.map((h: string, i: number) => `纪元 ${i+1}: ${h}`).join('\n')}`;

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'mimo-v2-pro',
        messages: [
          { role: 'system', content: 'You are a master sci-fi storyteller. Output only the requested epic story in pure text without any json formatting.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.8
      })
    });

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim() || '';

    return NextResponse.json({ epic: content, usage: data.usage?.total_tokens || 0 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
