import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * The top of every signed-in screen: title, one line of description, the
 * screen's own actions, and an optional way back.
 *
 * It exists because the same four things were written thirteen times and came
 * out as four different page titles — `text-heading` on the redesigned screens,
 * `text-2xl font-bold` on Research, the report and Team Admin, `text-xl` on a
 * campaign and `text-lg` on Account — so moving between two screens changed the
 * size of the one element that says where you are. The redesigned screens'
 * size wins because it is the majority and because it keeps the title a clear
 * step above a card title without shouting over the content.
 *
 * The back link sits above the title rather than beside the actions: it is
 * navigation, not something this screen does, and on a phone the action row
 * wraps under the title where a back link would be lost among the buttons.
 */
export function PageHeader({
  title,
  description,
  actions,
  back,
  meta,
  className = '',
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { to: string; label: ReactNode };
  /** A status or badge that belongs with the title rather than with the actions. */
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`space-y-3 ${className}`}>
      {back && (
        <Link
          to={back.to}
          className="inline-flex items-center gap-1.5 rounded-control text-label font-medium text-content-muted transition-colors hover:text-content-primary"
        >
          <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          {meta && <div className="mb-1.5 flex flex-wrap items-center gap-2">{meta}</div>}
          <h1 className="text-heading font-semibold text-balance wrap-break-word text-content-primary">{title}</h1>
          {description && <p className="mt-1 max-w-[65ch] text-label text-content-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
