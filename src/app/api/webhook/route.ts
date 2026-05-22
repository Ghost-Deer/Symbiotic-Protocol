import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function POST(req: Request) {
  try {
    const data = await req.json();
    const { name, survivalDays, description, appendages } = data;

    // 更新本地 README.md (模拟 Webhook 更新 GitHub 的最终表现)
    const readmePath = path.join(process.cwd(), 'README.md');
    if (fs.existsSync(readmePath)) {
      let content = fs.readFileSync(readmePath, 'utf-8');
      
      const badgeText = `![Species: ${name}](https://img.shields.io/badge/Species-${encodeURIComponent(name || 'Unknown')}-blue?style=for-the-badge)\n![Survived: ${survivalDays} Days](https://img.shields.io/badge/Survived-${survivalDays}_Days-success?style=for-the-badge)`;
      const details = `> **Latest Evolution**: ${description}\n>\n> **Appendages**: ${appendages?.join(', ') || 'None'}`;
      
      const section = `\n<!-- EVOLUTION_START -->\n### 🧬 Current Evolution State\n${badgeText}\n\n${details}\n<!-- EVOLUTION_END -->`;
      
      if (content.includes('<!-- EVOLUTION_START -->')) {
        content = content.replace(/<!-- EVOLUTION_START -->[\s\S]*<!-- EVOLUTION_END -->/, section.trim());
      } else {
        content += '\n' + section;
      }
      
      fs.writeFileSync(readmePath, content, 'utf-8');
    }

    return NextResponse.json({ success: true, message: 'README updated successfully via Webhook' });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
