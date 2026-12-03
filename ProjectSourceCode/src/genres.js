/*
  Gen AI usage (CSCI 3308 syllabus, "Usage of Gen AI tools"): Claude (Anthropic), via Claude Code, 2026-12-02.
Prompt: "First check github again for anything new, then launch agents to spec & build each one (tests first) - then open a PR"
  Response (significant part): the fixed genre list (#119) and a helper that checks a genre value.
*/
const GENRES = [
  'Rock', 'Pop', 'Jazz', 'Blues', 'Country', 'Folk', 'Hip-Hop', 'R&B',
  'Classical', 'Electronic', 'Latin', 'Metal', 'Indie', 'Acoustic', 'Other',
];

// Returns the canonical genre for a string in the list, or null.
function normalizeGenre(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return GENRES.includes(trimmed) ? trimmed : null;
}

module.exports = { GENRES, normalizeGenre };
