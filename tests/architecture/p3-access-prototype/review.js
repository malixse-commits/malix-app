'use strict';
const view = document.getElementById('review');
let active = true;
function pause() {
  active = false;
  view.textContent = 'Granskningen är pausad. Logga in och granska igen.';
}
addEventListener('pagehide', pause);
addEventListener('pageshow', event => { if (event.persisted) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
fetch('/review/data', {cache: 'no-store', credentials: 'same-origin'})
  .then(response => { if (!response.ok) throw new Error('paused'); return response.json(); })
  .then(data => { if (active) view.textContent = JSON.stringify(data, null, 2); })
  .catch(pause);
