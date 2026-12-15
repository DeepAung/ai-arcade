import { NextResponse } from "next/server";

interface NameRequest {
  speciesName: string;
  tier: string;
  element: string;
  traits?: string[];
  leafColorName?: string;
  fruitColorName?: string;
  generation?: number;
}

const ELEMENT_PREFIXES: Record<string, string[]> = {
  Sun: ["Solstice", "Helio", "Gilded", "Dawncrest", "Sunwoven"],
  Moon: ["Lunaris", "Nocturne", "Silverveil", "Crescent", "Moonkissed"],
  Forest: ["Sylvan", "Verdant", "Briarheart", "Canopy", "Elderwood"],
  Frost: ["Rimeborn", "Glaciera", "Snowglass", "Cryo", "Winterbloom"],
  Ember: ["Cinder", "Pyre", "Saffron", "Emberveil", "Sunforge"],
  Cosmic: ["Astral", "Nebula", "Starborn", "Aether", "Voidpetal"],
};

const TIER_SUFFIXES: Record<string, string[]> = {
  Common: ["Sprout", "Pip", "Bloom", "Seedling"],
  Uncommon: ["Grove", "Nectar", "Bough", "Orchard"],
  Rare: ["Crown", "Relic", "Jewel", "Charm"],
  Epic: ["Mirage", "Prism", "Sovereign", "Beacon"],
  Legendary: ["Mythos", "Dynasty", "Aureole", "Sanctum"],
  Mythic: ["Genesis", "Eternity", "Worldheart", "Paragon"],
};

function generateFallbackNames(req: NameRequest): string[] {
  const prefixes = ELEMENT_PREFIXES[req.element] ?? ELEMENT_PREFIXES.Forest;
  const suffixes = TIER_SUFFIXES[req.tier] ?? TIER_SUFFIXES.Rare;
  const traitWord = req.traits?.[0] ? `${req.traits[0]} ` : "";
  const colorWord = req.fruitColorName ?? req.leafColorName ?? "Emerald";
  const baseWord = req.speciesName.split(" ").pop() ?? req.speciesName;

  const p1 = prefixes[Math.floor(Math.random() * prefixes.length)];
  const p2 = prefixes[(prefixes.indexOf(p1) + 2) % prefixes.length];
  const s1 = suffixes[Math.floor(Math.random() * suffixes.length)];
  const s2 = suffixes[(suffixes.indexOf(s1) + 1) % suffixes.length];

  return [
    `${p1} ${traitWord}${baseWord}`.replace(/\s+/g, " ").trim(),
    `${colorWord} ${baseWord} ${s1}`.replace(/\s+/g, " ").trim(),
    `${p2} ${s2} ${baseWord}`.replace(/\s+/g, " ").trim(),
  ];
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as NameRequest;
    const speciesName = body.speciesName || "Grove Seed";
    const tier = body.tier || "Rare";
    const element = body.element || "Forest";
    const traits = body.traits ?? [];

    const prompt = `Suggest exactly 3 short, whimsical botanical cultivar names (2-3 words each) for a newly discovered pixel-art fantasy plant.
Species: ${speciesName}
Tier: ${tier}
Element: ${element}
Traits: ${traits.join(", ") || "None"}
Leaf Color: ${body.leafColorName || "Emerald"}
Fruit Color: ${body.fruitColorName || "Ruby"}
Generation: ${body.generation ?? 1}
Return ONLY a JSON array of 3 strings, e.g. ["Name One", "Name Two", "Name Three"].`;

    // Optional live Gemini API if configured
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
      if (res.ok) {
        const data = await res.json();
        const text: string =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        const match = text.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed) && parsed.length >= 3) {
            return NextResponse.json({
              suggestions: parsed.slice(0, 3).map((s) => String(s).slice(0, 40)),
              source: "ai",
            });
          }
        }
      }
    }

    // Optional OpenAI API if configured
    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.9,
          max_tokens: 120,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text: string = data?.choices?.[0]?.message?.content ?? "";
        const match = text.match(/\[[\s\S]*\]/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed) && parsed.length >= 3) {
            return NextResponse.json({
              suggestions: parsed.slice(0, 3).map((s) => String(s).slice(0, 40)),
              source: "ai",
            });
          }
        }
      }
    }

    return NextResponse.json({
      suggestions: generateFallbackNames(body),
      source: "local",
    });
  } catch {
    return NextResponse.json({
      suggestions: ["Starlight Sprout", "Emerald Crown", "Gilded Orchard"],
      source: "local",
    });
  }
}
