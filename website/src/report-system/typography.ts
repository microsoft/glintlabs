export function keepLastWordsTogether(text: string) {
  return text.replace(/[^\S\r\n]+(?=\S+\s*$)/u, space => "\u00a0".repeat(space.length));
}
