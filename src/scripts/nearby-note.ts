/** Paint the nearby-hub sentence, linking the hub name when that hub has a page. */
export function fillNearbyNote(note: HTMLElement, message: string, href: string | null, hubName: string): void {
  note.replaceChildren();
  if (!message) return;
  const index = href && hubName ? message.lastIndexOf(hubName) : -1;
  if (!href || index < 0) {
    note.textContent = message;
    return;
  }
  note.append(document.createTextNode(message.slice(0, index)));
  const link = document.createElement('a');
  link.href = href;
  link.textContent = hubName;
  note.append(link);
  const rest = message.slice(index + hubName.length);
  if (rest) note.append(document.createTextNode(rest));
}
