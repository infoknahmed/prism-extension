Prism Project Rules
Core Boundary
packages/core/ must have ZERO imports of chrome.* or document.
Every function in core/ must be pure and synchronous unless explicitly marked async.
If a test fails, FIX THE CODE. NEVER modify the test to pass.
Security
No regex with nested quantifiers or backtracking that could cause ReDoS.
Never log or store prompt text, response text, or any user data.
Build
Do not add new dependencies without explicit approval.
Do not modify manifest.json permissions without explicit approval.
Architecture
core/ is DOM-free. adapters/ handles all browser APIs. extension/ is the shell.
A Turn object is: { prompt, constraints, response, model }.
