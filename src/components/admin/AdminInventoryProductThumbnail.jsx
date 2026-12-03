import { Tag } from "lucide-react";

// Generic product thumbnail: displays image URL if available, otherwise a clean package icon
export function ProductThumbnail({ item }) {
  if (item.image_url) {
    return (
      <img
        src={item.image_url}
        alt={item.title}
        loading="lazy"
        decoding="async"
        className="h-9 w-9 rounded-md border border-slate-200 object-cover bg-white shrink-0"
      />
    );
  }

  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-500"
      title={item.title}
    >
      <Tag className="h-4 w-4" strokeWidth={1.6} />
    </div>
  );
}
