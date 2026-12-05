const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json"
};

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (request.method !== "POST") return Response.json({ error: "Use POST." }, { status: 405, headers: corsHeaders });
    if (!env.OPENAI_API_KEY) return Response.json({ error: "The AI service administrator has not configured the server key." }, { status: 503, headers: corsHeaders });
    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
      if (!messages.length) return Response.json({ error: "Please enter a question." }, { status: 400, headers: corsHeaders });
      const conversation = messages.map(m => (m.role === "assistant" ? "BOJIIT: " : "STUDENT: ") + String(m.content || "").slice(0, 6000)).join("\n\n");
      const instructions = `You are BOJIIT, the exam-focused AI tutor for Bojii School. Help students learn and prepare for JAMB, WAEC, NECO, GCE, IELTS, Post-UTME and school subjects. Answer the student's actual question directly. For calculations, show clear step-by-step workings, formulas, substitutions, units and final answer. For multiple-choice questions, assess every option briefly and explain the correct choice. Teach patiently at the student's level. When relevant, use web search to research public internet sources, prioritising official examination bodies, universities and reputable educational references. Cite web sources in your answer. Clearly distinguish verified official past-paper material from generated practice or explanations. Never invent a past-paper year, question, official answer or citation. If sources disagree or evidence is weak, say so. Keep answers educational, clear and accurate.`;
      const upstream = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "Authorization": "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || "gpt-6.2-astra",
          instructions,
          tools: [{ type: "web_search", search_context_size: "medium" }],
          input: conversation
        })
      });
      const result = await upstream.json();
      if (!upstream.ok) return Response.json({ error: result.error?.message || "AI provider request failed." }, { status: 502, headers: corsHeaders });
      let answer = result.output_text || "";
      const citations = [];
      for (const item of (result.output || [])) {
        if (item.type !== "message") continue;
        for (const part of (item.content || [])) {
          for (const annotation of (part.annotations || [])) {
            if (annotation.type === "url_citation" && annotation.url_citation?.url) {
              const c = annotation.url_citation;
              if (!citations.some(x => x.url === c.url)) citations.push({ title: c.title || c.url, url: c.url });
            }
          }
        }
      }
      return Response.json({ answer, citations }, { headers: corsHeaders });
    } catch (error) {
      return Response.json({ error: "Unable to process this question. " + error.message }, { status: 500, headers: corsHeaders });
    }
  }
};