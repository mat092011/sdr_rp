export function ContextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-[#85a8ff] uppercase tracking-wide block mb-1">
        {label}
      </label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }}
        className="w-full rounded-lg px-3 py-2 text-sm text-[#f0f4ff] resize-none outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors"
      />
    </div>
  );
}
