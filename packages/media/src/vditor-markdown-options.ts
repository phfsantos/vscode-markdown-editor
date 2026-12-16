/**
 * Vditor options that change how Lute parses and serialises Markdown. The
 * editor (init-vditor.ts) and the fidelity harness
 * (test/markdown-fidelity.browser.test.ts) both use these, so the harness
 * proves the shipped parsing behaviour rather than a copy of it.
 */
export const VDITOR_MATH_OPTIONS = {
  inlineDigit: true,
};

export const VDITOR_MARKDOWN_OPTIONS = {
  mark: true,
  fixTermTypo: false, // Disable automatic typo fixing
  linkify: false, // Disable automatic link detection
  autoSpace: false, // Disable automatic space correction
  paragraphBeginningSpace: false, // Disable space insertion at paragraph beginning
  // Vditor 3.11.3 parses callouts by default and rewrites them on save (an
  // untitled `> [!warning]` gains a ` warning` title). Keep them as plain
  // blockquotes so the source round-trips as it did on 3.11.2.
  callout: false,
  // Vditor 4 made inline math a Lute option (default true); pin the 3.x behaviour.
  inlineMath: true,
};
