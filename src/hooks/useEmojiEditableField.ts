import { useCallback, useEffect, useRef, useState } from "react";
import sanitizeHtml from "sanitize-html";
import { emojify } from "../utility/emojify";

interface Options {
  value: string;
  allowMultiline?: boolean;
  onCommit: (raw: string) => void;
}

const allowedTags = ["img", "br", "div", "span"];
const allowedAttributes = {
  img: ["src", "alt", "class", "data-emoji"],
};

const DE_EMOJIFY_REGEX = /<img\b[^>]*\bdata-emoji=["']([^"']+)["'][^>]*>/gi;

export function useEmojiEditableField({
  value,
  allowMultiline = true,
  onCommit,
}: Options) {
  const ref = useRef<HTMLDivElement>(null);
  const isFocused = useRef(false);

  const [html, setHtml] = useState(() => emojify(value ?? ""));

  // Initial + external sync (ONLY when not editing)
  useEffect(() => {
    if (isFocused.current) return;

    setHtml(emojify(value ?? ""));

    // 🔁 Retry once after emoji index initialises
    const t = setTimeout(() => {
      if (!isFocused.current) {
        setHtml(emojify(value ?? ""));
      }
    }, 0);

    return () => clearTimeout(t);
  }, [value]);

  const sanitise = (input: string) => {
    if (!allowMultiline) {
      input = input
        .replace(/<div>/g, "")
        .replace(/<\/div>/g, "")
        .replace(/<br\s*\/?>/g, " ");
    }

    return sanitizeHtml(input, {
      allowedTags,
      allowedAttributes,
    });
  };

  const onFocus = useCallback(() => {
    isFocused.current = true;
  }, []);

  const onChange = useCallback(() => {
    if (!ref.current) return;
    const currentHtml = ref.current.innerHTML;
    // Match the browser's exact HTML so ContentEditable leaves its caret alone.
    setHtml(currentHtml);
    const textValue = currentHtml.replace(DE_EMOJIFY_REGEX, "$1");
    onCommit(sanitise(textValue).trim());
  }, [onCommit]);

  const onBlur = useCallback(() => {
    if (!ref.current) return;
    isFocused.current = false;

    const htmlValue = ref.current.innerHTML ?? "";
    const textValue = htmlValue.replace(DE_EMOJIFY_REGEX, "$1");
    const clean = sanitise(textValue).trim();

    setHtml(emojify(clean));
    onCommit(clean);
  }, [onCommit]);

  return {
    ref,
    html,
    onFocus,
    onChange,
    onBlur,
  };
}
