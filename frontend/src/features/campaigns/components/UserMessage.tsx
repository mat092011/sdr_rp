export function UserMessage({ content }: { content: string }) {
  return (
    <div className="flex gap-3 justify-end">
      <div
        style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}
        className="max-w-[75%] rounded-xl px-4 py-3 text-sm text-content-primary"
      >
        {content}
      </div>
    </div>
  );
}
