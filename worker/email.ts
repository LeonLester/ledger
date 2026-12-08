/** The address a mailbox is known by, so two spellings of one inbox map to one account.
 *  Lower case, trimmed. Gmail and Googlemail ignore dots and anything after "+" in the name, so those go too. */
export function emailKey(raw: string): string {
  const e = raw.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  const dom = e.slice(at + 1);
  if (dom !== "gmail.com" && dom !== "googlemail.com") return e;
  return `${e.slice(0, at).split("+")[0].replace(/\./g, "")}@gmail.com`;
}
