import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Campaign } from '../../../types';
import { Button, buttonClass } from '../../../components/ui';
import { StatusBadge } from './StatusBadge';
import { OutcomeBadge } from './OutcomeBadge';

/**
 * One campaign in the list.
 *
 * Every card used to end in a full-width gradient button, so a list of six campaigns was six primary
 * actions of equal volume and the page's real primary action, "New campaign", was the quietest thing
 * on it. The open action is a secondary button now, and the title is the link as well, because the
 * name is where the eye lands and where a click is expected.
 *
 * `min-w-0` is not tidiness: a grid item's minimum width defaults to its content, and a truncated
 * title's content is the whole untruncated string. At 390px a German campaign name pushed the grid
 * wider than the screen and the page scrolled sideways.
 *
 * The background was `rgba(255,255,255,0.03)` — invisible on the light card — and the date was
 * formatted in the browser's locale rather than the app's.
 */
export function CampaignCard({
  campaign,
  onDelete,
}: {
  campaign: Campaign;
  onDelete?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation('campaigns');
  // Research — not the AI chat — activates a campaign, so the card always opens the
  // detail page. A still-draft campaign just hasn't been researched yet.
  const destination = `/campaigns/${campaign.id}`;
  const ctaLabel = campaign.status === 'draft' ? t('card.continueSetup') : t('card.viewCampaign');

  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-panel border border-brand-border bg-surface-card/60 p-5 transition-colors hover:border-brand/40">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={campaign.status} />
          {campaign.outcome && <OutcomeBadge outcome={campaign.outcome} />}
          <time dateTime={campaign.updatedAt} className="text-caption text-content-muted tabular-nums">
            {new Date(campaign.updatedAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })}
          </time>
        </div>
        <h2 className="truncate text-body font-semibold text-content-primary" title={campaign.name}>
          <Link to={destination} className="rounded-control hover:underline hover:underline-offset-4">
            {campaign.name}
          </Link>
        </h2>
        {campaign.goal && <p className="mt-1 line-clamp-2 text-label text-content-muted">{campaign.goal}</p>}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2">
        <Link to={destination} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
          {ctaLabel}
        </Link>
        {onDelete && (
          <Button
            variant="quietDanger"
            size="sm"
            onClick={() => onDelete(campaign.id)}
            aria-label={`${t('card.delete')}: ${campaign.name}`}
          >
            {t('card.delete')}
          </Button>
        )}
      </div>
    </article>
  );
}
