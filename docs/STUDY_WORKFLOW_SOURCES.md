# Study workflow data and verification

The imported image is an interpretation, not an authoritative schedule. Users edit
and explicitly approve the selected week before saving. Actual saved session
topics supply progress and seven-day review tasks independently of that schedule.

## Curriculum references checked on 2026-12-13

These are secondary teacher-resource indexes, not official edition certification:

- Persian 12: https://gama.ir/papers?section=67&base=1170&course=1171&lesson=4912
- English 10: https://gama.ir/papers?section=67&base=1168&course=1171&lesson=1185
- English 11: https://gama.ir/papers?section=67&base=1169&course=1171&lesson=3851
- English 12: https://gama.ir/papers?section=67&base=1170&course=1171&lesson=4917
- Religion 12: https://gama.ir/papers?section=67&base=1170&course=1171&lesson=4920
- Health 12: https://gama.ir/papers?section=67&base=1170&course=1171&lesson=4916

Only checked titles were added; other entries remain numbered. English 10 has
four lessons, whereas English 11 and 12 have three. Official textbook sites were
unreachable during this work. Arabic/social-studies coverage and complete
edition/stream-specific chapter titles remain incomplete and must be checked
against the learner's actual book. AI matching against this list is a prompt
reference, not a guarantee of correct OCR or curriculum validation.

## Provider and note limitations

Groq compatibility reference: https://console.groq.com/docs/openai
Custom endpoints must allow browser CORS and expose OpenAI-compatible models and
chat-completions endpoints. Image import requires an image-capable model. Live
provider access, quotas, prices and supplied model IDs are not certified by the
app; model discovery is explicitly requested by the user. API keys are excluded
from settings sync, its outbox and JSON backups.

Leitner similarity and polarity hints run locally without AI. They flag possible
duplicates or differing negation, not factual/scientific contradictions. Users
review matching notes and explicitly override warnings. Formatting uses safe
plain-text markers, rendered as React text rather than HTML.
