// What a username may look like. The Community page checks it while you type,
// and functions/api/community.js checks it again before saving.
export const tidyName = v => String(v ?? '').trim().replace(/^@/, '').toLowerCase().slice(0, 30);

// Look-alike spellings count as the word they imitate
const plain = v => v.replace(/_/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't');
const KEPT = /tradingf[li]ow|admin|officia[li]|moderator|support|staff|^(?:mod|help|team|owner|root|system|everyone|anonymous|deleted|null|undefined)$/;
const RUDE = /fuck|shit|cunt|bitch|nigg|fagg|kike|rapist|porn|whore|slut|retard|hitler|nazi/;
const SCAM = /telegram|whatsapp|discord|cashapp|paypal|venmo|dmme|textme|guarant/;

/** Why a username cannot be used, or '' if it is fine. */
export function nameProblem(name) {
  if (name.length < 3) return 'Use at least 3 letters.';
  if (name.length > 20) return 'Use 20 letters or fewer.';
  if (!/^[a-z0-9_]+$/.test(name)) return 'Use only letters, numbers and _.';
  if (!/[a-z]/.test(name)) return 'Use at least one letter.';
  if (/\d{7}/.test(name)) return 'That looks like a phone number. Pick something else.';
  const p = plain(name);
  if (KEPT.test(p) || KEPT.test(name)) return 'That username is reserved.';
  if (RUDE.test(p) || SCAM.test(p)) return 'Pick a different username.';
  return '';
}
