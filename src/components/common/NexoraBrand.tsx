export function NexoraBrand({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  return (
    <div className="group relative inline-flex items-center gap-3" title={compact ? 'Nexora' : undefined}>
      <img src={import.meta.env.BASE_URL + 'nexora.svg'} alt={compact ? 'Nexora' : ''}
        width={44} height={44}
        className={`shrink-0 rounded-[27%] transition-[filter] duration-300 group-hover:hue-rotate-15 motion-reduce:transition-none ${inverse ? 'h-12 w-12 ring-1 ring-white/30' : 'h-11 w-11 shadow-lg shadow-blue-500/20'}`} />
      {!compact && (
        <div className={`text-[22px] font-extrabold leading-6 tracking-[-0.045em] ${inverse ? 'text-white' : 'text-slate-900'}`}>Nexora</div>
      )}
    </div>
  );
}
