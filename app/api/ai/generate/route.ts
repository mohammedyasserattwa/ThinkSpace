import { NextRequest, NextResponse } from "next/server";
import { AI_ENABLED } from "@/lib/features";

export async function POST(request: NextRequest) {
    if (!AI_ENABLED) {
        return NextResponse.json({ error: "AI features are disabled." }, { status: 404 });
    }
    if (!process.env.DEEPSEEK_ENDPOINT || !process.env.DEEPSEEK_API_KEY) {
        console.error("AI generation is enabled but the endpoint or API key is missing.");
        return NextResponse.json({ error: "AI is not configured." }, { status: 503 });
    }
    try{
        const { prompt } = await request.json();
        if (typeof prompt !== "string" || !prompt.trim()) {
            return NextResponse.json({ error: "A nonempty prompt is required." }, { status: 400 });
        }

        const finalPrompt = ` Generate a BlockNote-JS compatible array of blocks about ${prompt}. 
        Follow these rules STRICTLY: 
        1. Output MUST be a valid JSON array of block objects. 
        2. Each block MUST include:   
            - "id" (unique string, e.g., "block-1")
            - "type" (e.g., "paragraph", "heading", "bulletListItem")
            - "content" (string or inline content array)
             - "props" (object, e.g., '{ "textAlignment": "left" }' or '{ "level": 2 }' for headings)
        3. NEVER include '{ "blocks": [...] }' or any outer wrapper. ONLY the array.
        4. NEVER include Markdown, backticks, or explanations. ONLY raw JSON.
        5. Do not start with a title or heading. Make the first block a paragraph related to the topic.
        Example valid output:
        [
            {"id":"1","type":"paragraph","content":"Text","props":{}},
            {"id":"2","type":"heading","content":"Title","props":{"level":2}}
        ]`;

        const response = await fetch(process.env.DEEPSEEK_ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${process.env.DEEPSEEK_API_KEY}`
            },
            body: JSON.stringify({
                model: "deepseek/deepseek-chat:free",
                messages: [
                    {
                        role: "user",
                        content: finalPrompt
                    }
                ]
            })
        })

        if (!response.ok) throw new Error(`AI provider returned HTTP ${response.status}.`);
        const data = await response.json()

        return NextResponse.json(data);
    } catch (e) {
        // Log full error details
        console.error("Error in /api/ai/generate:", e);
        return NextResponse.json({ error: "AI generation failed." }, { status: 500 });
    }
    }