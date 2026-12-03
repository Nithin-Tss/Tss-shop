import { useEffect, useRef } from "react";

export const RICH_TEXT_TOOLS = [
  { label: "B", title: "Bold", className: "font-bold", command: "bold" },
  { label: "I", title: "Italic", className: "italic", command: "italic" },
  { label: "U", title: "Underline", className: "underline", command: "underline" },
  { label: "H", title: "Heading", className: "font-bold", command: "formatBlock", arg: "<h3>" },
  { label: "“", title: "Quote", command: "formatBlock", arg: "<blockquote>" },
  { label: "¶", title: "Normal text", command: "formatBlock", arg: "<p>" },
  { label: "• List", title: "Bulleted list", command: "insertUnorderedList" },
  { label: "1. List", title: "Numbered list", command: "insertOrderedList" },
  { label: "Link", title: "Add a link", command: "createLink" },
];

export function RichTextEditor({ value, onChange }) {
  const ref = useRef(null);

  // Set the content once on mount; afterwards the editor owns it (keeps the cursor in place)
  useEffect(() => {
    if (ref.current) ref.current.innerHTML = value;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // New lines become <p> paragraphs rather than <div>s
  const preferParagraphs = () => document.execCommand("defaultParagraphSeparator", false, "p");

  function run(command, arg) {
    ref.current?.focus();
    document.execCommand(command, false, arg);
    onChange(ref.current?.innerHTML || "");
  }

  function apply(tool) {
    if (tool.command !== "createLink") return run(tool.command, tool.arg);
    const url = window.prompt("Link address (https://... or /collections/all)");
    if (url) run("createLink", url.trim());
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 focus-within:border-orange-600">
      <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-100 p-1">
        {RICH_TEXT_TOOLS.map((tool) => (
          <button
            key={tool.title}
            type="button"
            title={tool.title}
            aria-label={tool.title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(tool)}
            className={`h-7 min-w-7 rounded px-2 text-xs text-charcoal-navy hover:bg-white ${tool.className || ""}`}
          >
            {tool.label}
          </button>
        ))}
      </div>

      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        onFocus={preferParagraphs}
        onInput={(e) => onChange(e.currentTarget.innerHTML)}
        className="min-h-30 px-3 py-2 text-sm leading-relaxed outline-none [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:italic [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
      />
    </div>
  );
}
