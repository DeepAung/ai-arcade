import { NextResponse } from "next/server";

/** What the AI is told about a new line. It all comes from the game's tables, see lib/lineNames.ts. */
interface NameRequest {
  parents?: unknown;
  looks?: unknown;
  signature?: unknown;
  affinity?: unknown;
}

const words = (v: unknown): string =>
  (Array.isArray(v) ? v : [v])
    .filter((x): x is string => typeof x === "string")
    .slice(0, 5)
    .map((x) => x.slice(0, 40))
    .join(", ") || "none";

/** The first JSON array of strings in a model answer, or nothing. */
function parseNames(text: unknown): string[] {
  const match = typeof text === "string" ? text.match(/\[[\s\S]*\]/) : null;
  const parsed: unknown = match ? JSON.parse(match[0]) : [];
  return Array.isArray(parsed) ? parsed.slice(0, 3).map((s) => String(s).slice(0, 40)) : [];
}

/** Up to 3 AI names for a new line. `names` is empty without an API key or on any failure: the client has its own fallback. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as NameRequest;
    const prompt = `Suggest exactly 3 short, whimsical names (1-2 words, at most 14 characters each) for a newly bred pixel-art fruit tree line.
Parents: ${words(body.parents)}
Looks (tree, leaf, fruit shape, fruit colour, canopy pattern): ${words(body.looks)}
Signature part: ${words(body.signature)}
Typical traits: ${words(body.affinity)}
No brand names, no real people, nothing offensive.
Return ONLY a JSON array of 3 strings, e.g. ["Name One", "Name Two", "Name Three"].`;

    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.9, maxOutputTokens: 120 },
          }),
        }
      );
      const names = res.ok ? parseNames((await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text) : [];
      if (names.length > 0) return NextResponse.json({ names });
    }

    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.9,
          max_tokens: 120,
        }),
      });
      if (res.ok) return NextResponse.json({ names: parseNames((await res.json())?.choices?.[0]?.message?.content) });
    }
  } catch (e) {
    console.error("name-cultivar:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ names: [] });
}
