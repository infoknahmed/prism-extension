/**
 * Claude.ai DOM adapter.
 *
 * This is the browser boundary: it reads the page directly and exposes plain
 * data to the DOM-free core. It uses no extension APIs (no chrome.scripting)
 * and is intended to run inside a content script.
 */

/** Selector for a rendered Claude assistant message. */
export const CLAUDE_ASSISTANT_MESSAGE_SELECTOR = '.font-claude-message';

/**
 * Older/alternate markup. Kept separate from the primary selector so a layout
 * change in one place does not hide the other.
 */
export const CLAUDE_ASSISTANT_FALLBACK_SELECTOR = '[data-is-streaming]';

function collectNodes(): Element[] {
  const primary = Array.from(
    document.querySelectorAll(CLAUDE_ASSISTANT_MESSAGE_SELECTOR),
  );
  if (primary.length > 0) return primary;

  return Array.from(document.querySelectorAll(CLAUDE_ASSISTANT_FALLBACK_SELECTOR));
}

function nodeText(node: Element): string {
  const text =
    node instanceof HTMLElement ? node.innerText : (node.textContent ?? '');
  return text.trim();
}

/**
 * Read the text of the most recent assistant message on the page.
 *
 * Walks backwards and returns the first message with non-empty text, so an
 * empty placeholder or a just-mounted streaming node does not blank the result.
 * Returns null when no assistant message is present or all of them are empty.
 */
export function getLastResponseElement(): Element | null {
  const nodes = collectNodes();

  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    if (nodeText(nodes[i]).length > 0) return nodes[i];
  }

  return null;
}

export function getLastResponse(): string | null {
  const node = getLastResponseElement();
  return node ? nodeText(node) : null;
}
