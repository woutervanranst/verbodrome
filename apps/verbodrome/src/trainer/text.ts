/** What does not count when comparing: capitals, spacing, the kind of apostrophe and a closing "!". */
export function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/' /g, "'")
    .trim()
    .replace(/\s*!$/, '');
}
