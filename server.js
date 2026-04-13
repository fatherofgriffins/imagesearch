const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3001;

// Allow requests from any origin (your frontend)
app.use(cors());
app.use(express.json({ limit: "20mb" })); // Images can be large

// Health check
app.get("/", (req, res) => {
  res.json({ status: "DeepFind API running" });
});

// Main analyse endpoint
app.post("/analyse", async (req, res) => {
  const { base64, mediaType } = req.body;

  if (!base64) {
    return res.status(400).json({ error: "No image data provided" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY not set on server" });
  }

  // Validate media type
  const validTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  const safeMediaType = validTypes.includes(mediaType) ? mediaType : "image/jpeg";

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
        "x-api-key": apiKey
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        messages: [{
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: safeMediaType, data: base64 }
            },
            {
              type: "text",
              text: `You are an expert at identifying collectibles, products, and items from photos taken at any angle.

Analyse this image. Respond ONLY with a raw JSON object — no markdown, no backticks, nothing else.

{"summary":"2-3 sentences: what this is, type, style, colours, any text/logos/characters, material","queries":["term1","term2","term3","term4","term5","term6"],"specificDetails":"brand, character, series, licence, edition if visible"}

For queries: 6 search strings a collector/buyer would use on eBay or Etsy. Mix broad and specific. Include brand names, character names, material, colour, style.`
            }
          ]
        }]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: `Anthropic API error ${response.status}: ${errText.slice(0, 200)}` });
    }

    const data = await response.json();

    if (!data.content?.[0]?.text) {
      return res.status(502).json({ error: "Empty response from Anthropic" });
    }

    let raw = data.content[0].text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.status(502).json({ error: "No JSON in AI response: " + raw.slice(0, 100) });
    }

    const parsed = JSON.parse(jsonMatch[0]);
    res.json(parsed);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`DeepFind server running on port ${PORT}`);
});
