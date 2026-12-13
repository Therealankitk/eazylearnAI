import { FILE_TYPE_META } from '../../utils/constants';

export default function FileTypeBadge({ type, size = 44 }) {
  const meta = FILE_TYPE_META[type] || FILE_TYPE_META.txt;
  return (
    <div
      className="relative flex shrink-0 items-end justify-center overflow-hidden rounded-xl pb-1.5 font-display font-bold text-white"
      style={{ width: size, height: size * 1.18, background: `linear-gradient(160deg, ${meta.color}, color-mix(in srgb, ${meta.color} 70%, #000))`, fontSize: size * 0.22 }}
    >
      <span
        className="absolute top-0 right-0 h-[30%] w-[30%] rounded-bl-lg"
        style={{ background: 'rgba(255,255,255,0.35)' }}
      />
      {meta.label}
    </div>
  );
}
