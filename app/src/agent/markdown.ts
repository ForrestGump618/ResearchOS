// Repair common model output formatting while leaving code and clinical values intact.
export function normalizeAssistantMarkdown(text: string) {
  let value = text.replace(/\r\n?/g, '\n');
  const wrapper = value.match(/^\s*(`{3,}|~{3,})\s*(?:markdown|md)[ \t]*\n([\s\S]*)\n\1[ \t]*\s*$/i);
  if (wrapper) value = wrapper[2];
  const lines = value.split('\n');
  const output: string[] = [];
  let fence = '';
  let svg = false;
  for (const [index, raw] of lines.entries()) {
    const marker = raw.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker && !svg) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = '';
      output.push(raw);
      continue;
    }
    if (!fence && !svg && /^\s*<svg\b/i.test(raw)) {
      svg = true;
      output.push('', '```svg');
    }
    if (svg) {
      output.push(raw.trimStart());
      if (/<\/svg\s*>/i.test(raw)) {
        output.push('```', '');
        svg = false;
      }
      continue;
    }
    if (fence || /^(?: {4}|\t)/.test(raw)) {
      output.push(raw);
      continue;
    }
    const line = raw.replace(/^(#{1,6})(?=[^#\s])/, '$1 ')
      .split(/(`+[^`]+`+)/).map((part, i) => i % 2 ? part : part.replace(/\*\*[ \t]*([^*\n]+?)[ \t]*\*\*/g, (_m, content) => `**${content}**`)).join('');
    const table = /^\s*\|.+\|\s*$/.test(raw) && /^\s*\|?\s*:?-{2,}/.test(lines[index + 1] || '');
    if ((table || /^#{1,6} /.test(line)) && output.at(-1)?.trim()) output.push('');
    output.push(line);
  }
  return output.join('\n');
}
