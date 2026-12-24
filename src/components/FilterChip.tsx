/** Nút lọc hình viên thuốc ở kho đề Writing và Speaking. */
export default function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface text-ink-2 hover:bg-sunk'}`}
    >
      {children}
    </button>
  );
}
