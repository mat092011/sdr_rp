import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import {
  getCampaign,
  updateCampaign,
  MULTI_FIELDS,
  SINGLE_FIELDS,
  type CampaignContext,
  type CampaignQuestion,
} from '../../services/campaign.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoUserTokenBudget, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { createAppError } from '../../types/index.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';
import { logger } from '../../lib/logger.js';

const bodySchema = z.object({
  campaignId: z.string().uuid(),
  message: z.string().min(1).max(4000),
});

function validateQuestion(raw: unknown): CampaignQuestion | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const q = raw as Record<string, unknown>;
  const field = typeof q.field === 'string' ? q.field : null;
  const kind = q.kind === 'single' || q.kind === 'multi' ? q.kind : null;
  const choices = Array.isArray(q.choices) ? q.choices : null;
  if (!field || !kind || !choices) return undefined;
  if (kind === 'multi' && !MULTI_FIELDS.has(field)) return undefined;
  if (kind === 'single' && !SINGLE_FIELDS.has(field)) return undefined;
  const cleaned = choices
    .filter((c): c is string => typeof c === 'string')
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && c.length <= 200);
  if (cleaned.length < 2 || cleaned.length > 5) return undefined;
  const allowCustom = typeof q.allowCustom === 'boolean' ? q.allowCustom : true;
  return { field, kind, choices: cleaned, allowCustom };
}

function buildCollectedBlock(context: CampaignContext): string {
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
  if (context.userNotes) collected.userNotes = context.userNotes;

  return Object.keys(collected).length ? JSON.stringify(collected, null, 2) : 'Nothing yet.';
}

export async function campaignChatRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/campaign-chat', {
    preHandler: [requireTenantConsistency()],
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const { campaignId, message } = bodySchema.parse(request.body);

    const campaign = await getCampaign(campaignId, request.tenant.id, request.user.id);
    if (!campaign) throw createAppError('NOT_FOUND', 'Campaign not found', 404);

    // Note: even once the brief is complete (campaign.summary set) we keep processing
    // messages so the user can return and keep refining the context. The summary is only
    // written once below; subsequent turns just update `context`.

    const updatedHistory = [
      ...campaign.chatHistory,
      { role: 'user' as const, content: message },
    ];

    const prompts = getAiPrompts();
    const tenantAbout = request.tenant.about ?? null;
    const systemPrompt = interpolate(prompts.campaign_chat_system ?? '', {
      goal: campaign.goal ?? 'Not yet specified — ask the user to describe what they are trying to achieve.',
      companyBackground: tenantAbout
        ? `\n## Company background (already known — use this, don't re-ask)\n${tenantAbout}\n`
        : '',
      collected: buildCollectedBlock(campaign.context),
    }, 'campaign_chat_system');

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...updatedHistory.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    ];

    const t0 = Date.now();
    const aiResponse = await aiApi.generateText(
      request.tenant.id,
      messages,
      { temperature: 0.4, maxTokens: 2048, expectJson: true },
    );
    const aiMs = Date.now() - t0;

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

    let parsed: { reply: string; context: CampaignContext; isComplete: boolean; question?: unknown };
    let parseFailed = false;
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      logger.warn(
        {
          tenantId: request.tenant.id,
          campaignId,
          provider: 'openai',
          model: aiResponse.model,
          rawContent: raw.slice(0, 500),
        },
        'campaign-chat JSON parse failed',
      );
      const replyMatch = raw.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/s);
      const matched = replyMatch?.[1];
      const extractedReply = matched
        ? matched.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '\t')
        : "Sorry, I lost my train of thought. Can you repeat your last answer?";
      parseFailed = !matched;
      parsed = { reply: extractedReply, context: campaign.context, isComplete: false };
    }

    const validatedQuestion = validateQuestion(parsed.question);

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

    const finalHistory = parseFailed
      ? updatedHistory
      : [
          ...updatedHistory,
          { role: 'assistant' as const, content: parsed.reply },
        ];

    // Auto-name the campaign once we know the product
    let campaignName = campaign.name;
    if (campaignName === 'New Campaign' && parsed.context.productName) {
      campaignName = `${parsed.context.productName} Campaign`;
    }

    // The brief-builder AI won't echo user-authored notes — preserve them across turns.
    const mergedContext: CampaignContext = {
      ...parsed.context,
      userNotes: parsed.context.userNotes ?? campaign.context.userNotes,
    };

    // Completing the brief activates the campaign (draft/confirmed → active), matching
    // the "research OR completed brief = active" model. Never touch a completed campaign.
    const shouldActivate =
      parsed.isComplete && (campaign.status === 'draft' || campaign.status === 'confirmed');

    await updateCampaign(campaignId, request.tenant.id, request.user.id, {
      name: campaignName,
      goal: campaign.goal ?? message.slice(0, 500),
      context: mergedContext,
      chatHistory: finalHistory,
      ...(parsed.isComplete && !campaign.summary ? { summary: parsed.reply } : {}),
      ...(shouldActivate ? { status: 'active' as const } : {}),
    });

    await track({
      tenantId: request.tenant.id,
      userId: request.user.id,
      eventType: 'campaign_chat',
      feature: 'campaign',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      costUsd: aiResponse.costUsd,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: { callType: 'campaign_chat', aiMs },
    });

    return reply.send({
      reply: parsed.reply,
      isComplete: parsed.isComplete,
      context: mergedContext,
      campaignName,
      question: parsed.isComplete ? undefined : validatedQuestion,
    });
  });
}
