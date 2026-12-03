import { createContext, useContext } from "react";

export const FontsContext = createContext([]);

// The store's visible pages (written in Pages), so a link can point at one
export const StorePagesContext = createContext([]);

// The store's published blog posts, so a link can point at one
export const BlogPostsContext = createContext([]);

// Image fields: show a picked image in the preview at once, and hold autosave until uploads finish
export const UploadsContext = createContext(null);

// Opens a group of the theme settings (e.g. "typography") from a link under a field
export const ThemeLinkContext = createContext(null);

// A link to a group of the theme settings: { label, group }
export function ThemeLink({ link }) {
  const open = useContext(ThemeLinkContext);
  if (!link || !open) return null;
  return (
    <button
      type="button"
      onClick={() => open(link.group)}
      className="mt-1 block text-left text-[11px] font-medium text-ink underline"
    >
      {link.label}
    </button>
  );
}
