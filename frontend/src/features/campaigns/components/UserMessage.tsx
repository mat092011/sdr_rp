/**
 * The rep's turn in the campaign chat. Its fill was `rgba(255,255,255,0.06)` — white on white in the
 * light theme, so the rep's own messages had no bubble at all there.
 */
export function UserMessage({ content }: { content: string }) {
  return (
    <div className="flex justify-end gap-3">
      <div className="max-w-[75%] whitespace-pre-wrap wrap-break-word rounded-card border border-brand/25 bg-brand/15 px-4 py-3 text-label text-content-primary">
        {content}
      </div>
    </div>
  );
}
