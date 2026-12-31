/** Render safe text with source formatting and patterns familiar from exam notes. */
export function StudyText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\b[12]\d{3}\b|[१२][०-९]{3}|(?:^|\n)[^:\n]{2,48}:)/gu);
  return parts.map((part, index) => {
    if (index % 2 === 0) return part;
    const value = part.replace(/^\*\*|\*\*$|^`|`$/g, "");
    if (part.startsWith("`") || /^(?:[12]\d{3}|[१२][०-९]{3})$/u.test(part)) {
      return <mark key={index} className="rounded bg-indigo-50 px-1 font-medium text-indigo-900">{value}</mark>;
    }
    return <strong key={index} className="font-semibold text-indigo-900">{value}</strong>;
  });
}
