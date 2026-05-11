import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import {
  getCampaign,
  updateCampaign,
  type CampaignContext,
} from '../../services/campaign.service.js';
import { track } from '../../services/usage.service.js';
import { createAppError } from '../../types/index.js';

const bodySchema = z.object({
  campaignId: z.string().uuid(),
  message: z.string().min(1).max(4000),
});

function buildSystemPrompt(goal: string | null, context: CampaignContext, tenantAbout: string | null): string {
  const collected: Record<string, unknown> = {};
  if (context.productName) collected.productName = context.productName;
  if (context.productDescription) collected.productDescription = context.productDescription;
  if (context.productCapabilities.length) collected.productCapabilities = context.productCapabilities;
  if (context.painPoints.length) collected.painPoints = context.painPoints;
  if (context.averageContractValue) collected.averageContractValue = context.averageContractValue;
  if (context.dealCycleLength) collected.dealCycleLength = context.dealCycleLength;
  if (
    context.icp.industries.length ||
    context.icp.companySizes.length ||
    context.icp.titles.length ||
    context.icp.geographies.length
  )
    collected.icp = context.icp;
  if (context.bestPractices) collected.bestPractices = context.bestPractices;
  if (context.commonObjections.length) collected.commonObjections = context.commonObjections;
  if (context.competitiveLandscape) collected.competitiveLandscape = context.competitiveLandscape;
  if (context.toneStyle) collected.toneStyle = context.toneStyle;

  return `You are a senior B2B sales strategist helping a sales team build a targeted outreach campaign. Gather context through a natural, consultative conversation, then produce a campaign brief.

## Campaign goal
${goal ?? 'Not yet specified — ask the user to describe what they are trying to achieve.'}
${tenantAbout ? `\n## Company background (already known — use this, don't re-ask)\n${tenantAbout}` : ''}
## Already collected
${Object.keys(collected).length ? JSON.stringify(collected, null, 2) : 'Nothing yet.'}

## Required information (collect all before generating summary)

1. **Product** — name, what it does, and 3–5 specific capabilities or features
2. **Value proposition** — concrete problems and pain points it solves
3. **Commercial** — average contract value / deal size range; deal cycle length if known
4. **ICP** — target industries, company size ranges, buyer/champion titles, geographies
5. **Track record** — outreach tactics, messaging angles, or channels that have previously worked

Optional but valuable:
- Common objections and how they handle them
- Main competitors and key differentiators
- Preferred outreach tone (consultative, challenger, direct, etc.)

## Conversation rules

- Ask **1–2 focused questions** per message. Never ask everything at once.
- If an answer is vague, follow up with one clarifying question.
- Build naturally on what the user said — strategic conversation, not a form.
- If the user doesn't know something optional, move on gracefully.
- Do NOT generate a summary until ALL 5 required areas have substantive content in the collected context above.
- When asking about ICP, cover all four dimensions: industries, company sizes, buyer titles, geographies — but spread across turns if needed.

## Output format

Respond ONLY with valid JSON — no markdown wrappers, no extra text outside the JSON:

{
  "reply": "Your conversational message here",
  "context": {
    "productName": null,
    "productDescription": null,
    "productCapabilities": [],
    "painPoints": [],
    "averageContractValue": null,
    "dealCycleLength": null,
    "icp": {
      "industries": [],
      "companySizes": [],
      "titles": [],
      "geographies": [],
      "other": null
    },
    "bestPractices": null,
    "commonObjections": [],
    "competitiveLandscape": null,
    "toneStyle": null
  },
  "isComplete": false
}

Rules for the context object:
- Include ALL fields every time — carry forward what is already collected, update with new information.
- Only add values you are confident about from the conversation so far. Do not hallucinate.
- Set "isComplete": true only when all 5 required areas have substantive content.
- When isComplete is true, write the "reply" as a well-formatted campaign brief (use markdown headers and bullet points) that summarises everything collected, ending with: "Does this accurately capture your campaign? Click **Confirm** to lock this in and kick off research."`;
}

export async function campaignChatRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/campaign-chat', async (request, reply) => {
    const { campaignId, message } = bodySchema.parse(request.body);

    const campaign = await getCampaign(campaignId, request.tenant.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);

    if (campaign.summary) {
      // Already complete — just return the summary so the client can redirect
      return reply.send({ reply: campaign.summary, isComplete: true, context: campaign.context });
    }

    const updatedHistory = [
      ...campaign.chatHistory,
      { role: 'user' as const, content: message },
    ];

    const systemPrompt = buildSystemPrompt(campaign.goal, campaign.context, request.tenant.about ?? null);

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...updatedHistory.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    ];

    const aiResponse = await chatComplete(
      request.tenant.id,
      request.tenant.aiProvider,
      messages,
      { temperature: 0.4, maxTokens: 2048 },
    );

    // Strip markdown code fences if the AI wraps its JSON
    let raw = aiResponse.content
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    // Extract JSON from potential surrounding text
    const jsonStart = raw.indexOf('{');
    const jsonEnd = raw.lastIndexOf('}');
    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      raw = raw.substring(jsonStart, jsonEnd + 1);
    }

    let parsed: { reply: string; context: CampaignContext; isComplete: boolean };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      const replyMatch = raw.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/s);
      const matched = replyMatch?.[1];
      const extractedReply = matched
        ? matched.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '\t')
        : "Sorry, I lost my train of thought. Can you repeat your last answer?";
      parsed = { reply: extractedReply, context: campaign.context, isComplete: false };
    }

    // Enforce isComplete based on collected context, not solely AI judgment
    const ctx = parsed.context;
    const hasAll =
      !!ctx.productName &&
      !!ctx.productDescription &&
      ctx.productCapabilities.length > 0 &&
      ctx.painPoints.length > 0 &&
      !!ctx.averageContractValue &&
      ctx.icp.industries.length > 0 &&
      ctx.icp.companySizes.length > 0 &&
      ctx.icp.titles.length > 0 &&
      ctx.icp.geographies.length > 0 &&
      !!ctx.bestPractices;
    if (hasAll) parsed.isComplete = true;

    const finalHistory = [
      ...updatedHistory,
      { role: 'assistant' as const, content: parsed.reply },
    ];

    // Auto-name the campaign once we know the product
    let campaignName = campaign.name;
    if (campaignName === 'New Campaign' && parsed.context.productName) {
      campaignName = `${parsed.context.productName} Campaign`;
    }

    await updateCampaign(campaignId, request.tenant.id, {
      name: campaignName,
      goal: campaign.goal ?? message.slice(0, 500),
      context: parsed.context,
      chatHistory: finalHistory,
      ...(parsed.isComplete && !campaign.summary ? { summary: parsed.reply } : {}),
    });

    await track({
      tenantId: request.tenant.id,
      userId: request.user.id,
      eventType: 'campaign_chat',
      feature: 'campaign',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: request.tenant.aiProvider,
      aiModel: aiResponse.model,
      metadata: { callType: 'campaign_chat' },
    });

    return reply.send({
      reply: parsed.reply,
      isComplete: parsed.isComplete,
      context: parsed.context,
      campaignName,
    });
  });
}
