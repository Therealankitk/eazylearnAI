import { Folder, Palette, Trash2 } from 'lucide-react';
import Menu from '../common/Menu';
import { formatBytes, pluralize, timeAgo } from '../../utils/format';

export default function FolderCard({ folder, onOpen, onEdit, onDelete, style }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(folder)}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(folder)}
      className="card card-hover doc-tint group animate-fade-up flex cursor-pointer flex-col overflow-hidden p-5"
      style={{ '--doc-color': folder.color, ...style }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 opacity-60" style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${folder.color} 14%, transparent), transparent)` }} />
      <div className="relative flex items-start justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: folder.color }}>
          <Folder size={22} fill="currentColor" fillOpacity={0.25} />
        </div>
        <Menu
          className="-mt-1 -mr-2"
          items={[
            { label: 'Edit name & colour', icon: <Palette size={16} />, onClick: () => onEdit(folder) },
            { label: 'Delete folder', icon: <Trash2 size={16} />, onClick: () => onDelete(folder), danger: true },
          ]}
        />
      </div>
      <h3 className="relative mt-4 truncate font-display text-base font-bold text-ink">{folder.name}</h3>
      <p className="relative mt-1 text-xs font-semibold text-muted">
        {pluralize(folder.documentCount || 0, 'document')} · {formatBytes(folder.totalSize || 0)}
      </p>
      <p className="relative mt-3 text-[11px] font-semibold text-subtle">
        {folder.lastUsed ? `Last used ${timeAgo(folder.lastUsed)}` : `Created ${timeAgo(folder.createdAt)}`}
      </p>
    </div>
  );
}
