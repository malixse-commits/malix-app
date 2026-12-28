'use strict';
const status = document.getElementById('status');
const content = document.getElementById('content');
let sequence = 0;
async function check() {
  const request = ++sequence;
  content.hidden = true;
  try {
    const response = await fetch('/session', {cache:'no-store', credentials:'same-origin', redirect:'error'});
    const result = await response.json();
    if (request !== sequence || document.visibilityState === 'hidden') return;
    if (!response.ok || result.ok !== true) throw Error();
    status.textContent = 'Teståtkomst verifierad. Ingen migrering är möjlig.';
    content.hidden = false;
  } catch {
    if (request === sequence) status.textContent = 'Säker paus: logga in igen när anslutningen fungerar.';
  }
}
function hide() { ++sequence; content.hidden = true; status.textContent = 'Teståtkomst behöver kontrolleras.'; }
window.addEventListener('pagehide', hide);
window.addEventListener('pageshow', check);
document.addEventListener('visibilitychange', () => document.hidden ? hide() : check());
window.addEventListener('offline', hide);
window.addEventListener('online', check);
