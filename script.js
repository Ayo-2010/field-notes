const NOTES_KEY = 'fieldnotes:notes:v1';
const GLOVE_KEY = 'fieldnotes:glove:v1';
const CATEGORIES = ['Trail', 'Water', 'Wildlife', 'Weather', 'Camp', 'Gear'];
const CAT_COLORS = {
  Trail: 'var(--pine)',
  Water: 'var(--blue)',
  Wildlife: 'var(--brown)',
  Weather: 'var(--plum)',
  Camp: 'var(--orange)',
  Gear: 'var(--olive)'
};

const noteBody = document.getElementById('noteBody');
const categorySelect = document.getElementById('category');
const placeInput = document.getElementById('place');
const counter = document.getElementById('counter');
const noteForm = document.getElementById('noteForm');
const formMessage = document.getElementById('formMessage');
const geoBtn = document.getElementById('geoBtn');
const geoLabel = document.getElementById('geoLabel');
const geoNote = document.getElementById('geoNote');
const voiceBtn = document.getElementById('voiceBtn');
const voiceLabel = document.getElementById('voiceLabel');
const noteList = document.getElementById('noteList');
const noteCount = document.getElementById('noteCount');
const logTitle = document.getElementById('logTitle');
const empty = document.getElementById('empty');
const emptyTitle = document.getElementById('emptyTitle');
const emptyText = document.getElementById('emptyText');
const emptyAction = document.getElementById('emptyAction');
const searchInput = document.getElementById('search');
const filters = document.getElementById('filters');
const exportBtn = document.getElementById('exportBtn');
const clearBtn = document.getElementById('clearBtn');
const gloveBtn = document.getElementById('gloveBtn');
const installBtn = document.getElementById('installBtn');
const netStatus = document.getElementById('netStatus');
const netLabel = document.getElementById('netLabel');
const toast = document.getElementById('toast');
const toastText = document.getElementById('toastText');
const toastAction = document.getElementById('toastAction');

let notes = loadNotes();
let activeFilter = 'all';
let query = '';
let geo = null;
let toastTimer = null;
let messageTimer = null;
let clearArmed = false;
let clearTimer = null;
let deferredPrompt = null;
let recognition = null;
let listening = false;
let voiceBase = '';
let voiceFinal = '';

function pad(value) {
  return String(value).padStart(2, '0');
}

function uid() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return String(Date.now()) + Math.random().toString(16).slice(2);
}

function seedNotes() {
  const now = Date.now();
  return [
    {
      id: uid(),
      body: 'Wind shifted west at the ridge line. Cloud base dropping fast, maybe forty minutes before rain. Packed the stove away early.',
      category: 'Weather',
      place: 'West ridge',
      lat: 51.5074,
      lon: -0.1278,
      created: now - 38 * 60 * 1000,
      pinned: true
    },
    {
      id: uid(),
      body: 'Fresh otter tracks along the north bank, leading under the footbridge. Two sets, one smaller. No sign of the animals themselves.',
      category: 'Wildlife',
      place: 'North bank',
      lat: null,
      lon: null,
      created: now - 3 * 60 * 60 * 1000,
      pinned: false
    },
    {
      id: uid(),
      body: 'Spring is running clean above the second switchback. Filled both bottles. Flow is stronger than last month.',
      category: 'Water',
      place: 'Second switchback',
      lat: null,
      lon: null,
      created: now - 26 * 60 * 60 * 1000,
      pinned: false
    },
    {
      id: uid(),
      body: 'Left boot seam is starting to separate near the toe. Needs repair before the next long day.',
      category: 'Gear',
      place: 'Camp',
      lat: null,
      lon: null,
      created: now - 2 * 24 * 60 * 60 * 1000,
      pinned: false
    }
  ];
}

function validNote(item) {
  return item && typeof item.body === 'string' && item.body.trim().length > 0 && CATEGORIES.includes(item.category) && Number.isFinite(Number(item.created));
}

function loadNotes() {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (raw === null) return seedNotes();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return seedNotes();
    return parsed.filter(validNote).map((item) => ({
      id: item.id || uid(),
      body: String(item.body).slice(0, 500),
      category: item.category,
      place: typeof item.place === 'string' ? item.place.slice(0, 60) : '',
      lat: Number.isFinite(Number(item.lat)) ? Number(item.lat) : null,
      lon: Number.isFinite(Number(item.lon)) ? Number(item.lon) : null,
      created: Number(item.created),
      pinned: Boolean(item.pinned)
    }));
  } catch (error) {
    return seedNotes();
  }
}

function saveNotes() {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch (error) {
    showToast('Storage is full. Export your notes and remove a few.');
  }
}

function loadGlove() {
  try {
    return localStorage.getItem(GLOVE_KEY) === 'true';
  } catch (error) {
    return false;
  }
}

function saveGlove(value) {
  try {
    localStorage.setItem(GLOVE_KEY, String(value));
  } catch (error) {
    return;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[character];
  });
}

function relativeTime(timestamp) {
  const diff = Date.now() - timestamp;
  if (diff < 60 * 1000) return 'Just now';
  if (diff < 60 * 60 * 1000) {
    const minutes = Math.floor(diff / (60 * 1000));
    return `${minutes} min ago`;
  }
  if (diff < 24 * 60 * 60 * 1000) {
    const hours = Math.floor(diff / (60 * 60 * 1000));
    return `${hours} h ago`;
  }
  if (diff < 48 * 60 * 60 * 1000) return 'Yesterday';
  return new Date(timestamp).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fullDate(timestamp) {
  return new Date(timestamp).toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function noteMatches(note) {
  const filterMatch = activeFilter === 'all' || note.category === activeFilter;
  const haystack = `${note.body} ${note.place} ${note.category}`.toLowerCase();
  return filterMatch && (!query || haystack.includes(query));
}

function visibleNotes() {
  return notes.filter(noteMatches).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.created - a.created;
  });
}

function renderNotes() {
  const visible = visibleNotes();
  noteCount.textContent = `${visible.length} of ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`;
  logTitle.textContent = activeFilter === 'all' ? 'All notes' : `${activeFilter} notes`;

  if (!visible.length) {
    noteList.innerHTML = '';
    empty.hidden = false;
    if (!notes.length) {
      emptyTitle.textContent = 'The log is empty';
      emptyText.textContent = 'Add the first note before the details fade.';
      emptyAction.textContent = 'Start a note';
    } else {
      emptyTitle.textContent = 'No matching notes';
      emptyText.textContent = 'Try another category or a different search term.';
      emptyAction.textContent = 'Clear filters';
    }
    return;
  }

  empty.hidden = true;
  noteList.innerHTML = visible.map((note) => {
    const color = CAT_COLORS[note.category] || 'var(--pine)';
    const pinned = note.pinned ? '<span class="pin-flag">Pinned</span>' : '';
    const location = note.place ? `<span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 18s6-5.4 6-10A6 6 0 0 0 4 8c0 4.6 6 10 6 10Z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="8" r="2.1" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>${escapeHtml(note.place)}</span>` : '';
    const coords = note.lat !== null && note.lon !== null ? `<span>${note.lat.toFixed(3)}, ${note.lon.toFixed(3)}</span>` : '';
    return `<article class="note${note.pinned ? ' is-pinned' : ''}" data-id="${note.id}" style="--cat:${color}">
      <div class="note-top">
        <span class="note-cat">${note.category}</span>
        <time datetime="${new Date(note.created).toISOString()}" title="${fullDate(note.created)}">${relativeTime(note.created)}</time>
      </div>
      ${pinned}
      <p class="note-body">${escapeHtml(note.body)}</p>
      <p class="note-meta">${location}${coords}</p>
      <div class="note-actions">
        <button class="act-btn" type="button" data-action="pin" aria-pressed="${note.pinned}">${note.pinned ? 'Unpin' : 'Pin to top'}</button>
        <button class="act-btn" type="button" data-action="copy">Copy</button>
        <button class="act-btn delete" type="button" data-action="delete">Delete</button>
      </div>
    </article>`;
  }).join('');
}

function updateCounter() {
  const length = noteBody.value.length;
  counter.textContent = `${length} / 500`;
  counter.classList.toggle('is-near', length > 440);
}

function showMessage(message, isError) {
  formMessage.textContent = message;
  formMessage.hidden = false;
  formMessage.style.borderColor = isError ? 'var(--orange)' : 'var(--pine)';
  formMessage.style.background = isError ? 'rgba(217, 93, 33, 0.09)' : 'rgba(31, 77, 54, 0.08)';
  formMessage.style.color = isError ? 'var(--orange)' : 'var(--pine)';
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => {
    formMessage.hidden = true;
  }, 4000);
}

function showToast(message, actionLabel, action) {
  toastText.textContent = message;
  toastAction.hidden = !actionLabel;
  toastAction.textContent = actionLabel || '';
  toastAction.onclick = action || null;
  toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 6000);
}

function resetComposer() {
  noteBody.value = '';
  placeInput.value = '';
  geo = null;
  geoBtn.setAttribute('aria-pressed', 'false');
  geoLabel.textContent = 'Tag location';
  geoNote.textContent = '';
  geoNote.classList.remove('is-error');
  updateCounter();
}

function saveNote(event) {
  event.preventDefault();
  const body = noteBody.value.trim();
  if (!body) {
    showMessage('Write a note first.', true);
    noteBody.focus();
    return;
  }
  const note = {
    id: uid(),
    body: body.slice(0, 500),
    category: categorySelect.value,
    place: placeInput.value.trim().slice(0, 60),
    lat: geo ? geo.lat : null,
    lon: geo ? geo.lon : null,
    created: Date.now(),
    pinned: false
  };
  notes.unshift(note);
  saveNotes();
  resetComposer();
  activeFilter = 'all';
  query = '';
  searchInput.value = '';
  filters.querySelectorAll('.chip').forEach((chip) => {
    const active = chip.dataset.filter === 'all';
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', String(active));
  });
  renderNotes();
  showMessage('Note saved to the field log.');
  showToast('Note saved.');
  noteBody.focus();
}

function deleteNote(note) {
  const index = notes.findIndex((item) => item.id === note.id);
  if (index < 0) return;
  const backup = notes.slice();
  notes.splice(index, 1);
  saveNotes();
  renderNotes();
  showToast('Note deleted.', 'Undo', () => {
    notes = backup;
    saveNotes();
    renderNotes();
    toast.hidden = true;
  });
}

function togglePin(note) {
  note.pinned = !note.pinned;
  saveNotes();
  renderNotes();
  showToast(note.pinned ? 'Pinned to the top.' : 'Unpinned.');
}

async function copyNote(note) {
  const text = `${note.category}${note.place ? ' · ' + note.place : ''}\n${fullDate(note.created)}\n\n${note.body}`;
  try {
    await navigator.clipboard.writeText(text);
    showToast('Note copied.');
  } catch (error) {
    showToast('Copy is unavailable in this browser.');
  }
}

function exportNotes() {
  if (!notes.length) {
    showToast('There are no notes to export.');
    return;
  }
  const payload = {
    app: 'Field Notes',
    exportedAt: new Date().toISOString(),
    notes: notes.slice().sort((a, b) => b.created - a.created)
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const date = new Date();
  link.href = url;
  link.download = `field-notes-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(`Exported ${notes.length} notes.`);
}

function disarmClear() {
  clearArmed = false;
  clearBtn.textContent = 'Clear all notes';
  clearBtn.classList.remove('danger-armed');
  window.clearTimeout(clearTimer);
}

function clearAll() {
  if (!notes.length) {
    showToast('The log is already empty.');
    return;
  }
  if (!clearArmed) {
    clearArmed = true;
    clearBtn.textContent = 'Tap again to clear';
    clearBtn.classList.add('danger-armed');
    clearTimer = window.setTimeout(disarmClear, 4000);
    return;
  }
  disarmClear();
  const backup = notes.slice();
  notes = [];
  saveNotes();
  renderNotes();
  showToast('All notes cleared.', 'Undo', () => {
    notes = backup;
    saveNotes();
    renderNotes();
    toast.hidden = true;
  });
}

function updateNetworkStatus() {
  const online = navigator.onLine;
  netStatus.classList.toggle('is-offline', !online);
  netLabel.textContent = online ? 'Online' : 'Offline';
  netStatus.title = online ? 'Connected. Notes are saved locally.' : 'Offline. Notes still save on this device.';
}

function setGloveMode(enabled, announce) {
  document.body.classList.toggle('glove', enabled);
  gloveBtn.setAttribute('aria-pressed', String(enabled));
  saveGlove(enabled);
  if (announce) showToast(enabled ? 'Glove mode on.' : 'Glove mode off.');
}

function tagLocation() {
  if (geo) {
    geo = null;
    geoBtn.setAttribute('aria-pressed', 'false');
    geoLabel.textContent = 'Tag location';
    geoNote.textContent = 'Location removed.';
    geoNote.classList.remove('is-error');
    return;
  }
  if (!navigator.geolocation) {
    geoNote.textContent = 'Location is unavailable in this browser.';
    geoNote.classList.add('is-error');
    return;
  }
  geoBtn.disabled = true;
  geoLabel.textContent = 'Locating';
  geoNote.textContent = 'Getting your position...';
  geoNote.classList.remove('is-error');
  navigator.geolocation.getCurrentPosition((position) => {
    geo = { lat: position.coords.latitude, lon: position.coords.longitude };
    geoBtn.disabled = false;
    geoBtn.setAttribute('aria-pressed', 'true');
    geoLabel.textContent = 'Location tagged';
    geoNote.textContent = `${geo.lat.toFixed(3)}, ${geo.lon.toFixed(3)} added to this note.`;
    geoNote.classList.remove('is-error');
  }, () => {
    geoBtn.disabled = false;
    geoLabel.textContent = 'Tag location';
    geoNote.textContent = 'Location permission was denied.';
    geoNote.classList.add('is-error');
  }, { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 });
}

function stopVoice() {
  if (recognition && listening) recognition.stop();
  listening = false;
  voiceBtn.setAttribute('aria-pressed', 'false');
  voiceLabel.textContent = 'Dictate';
}

function startVoice() {
  if (!recognition) return;
  voiceBase = noteBody.value.trim();
  voiceFinal = '';
  listening = true;
  voiceBtn.setAttribute('aria-pressed', 'true');
  voiceLabel.textContent = 'Stop dictation';
  geoNote.textContent = 'Listening. Speak your note.';
  geoNote.classList.remove('is-error');
  try {
    recognition.start();
  } catch (error) {
    stopVoice();
  }
}

function setupVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return;
  voiceBtn.hidden = false;
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = navigator.language || 'en-US';
  recognition.onresult = (event) => {
    let interim = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const transcript = event.results[index][0].transcript;
      if (event.results[index].isFinal) voiceFinal += `${transcript} `;
      else interim += transcript;
    }
    noteBody.value = `${voiceBase}${voiceBase ? ' ' : ''}${voiceFinal}${interim}`.slice(0, 500);
    updateCounter();
  };
  recognition.onerror = () => {
    stopVoice();
    geoNote.textContent = 'Dictation stopped. Check microphone permission.';
    geoNote.classList.add('is-error');
  };
  recognition.onend = () => {
    listening = false;
    voiceBtn.setAttribute('aria-pressed', 'false');
    voiceLabel.textContent = 'Dictate';
    if (geoNote.textContent === 'Listening. Speak your note.') geoNote.textContent = 'Dictation added to the note.';
  };
}

noteForm.addEventListener('submit', saveNote);

noteBody.addEventListener('input', updateCounter);

noteBody.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    noteForm.requestSubmit();
  }
});

filters.addEventListener('click', (event) => {
  const chip = event.target.closest('.chip');
  if (!chip) return;
  activeFilter = chip.dataset.filter;
  filters.querySelectorAll('.chip').forEach((item) => {
    const active = item === chip;
    item.classList.toggle('is-active', active);
    item.setAttribute('aria-pressed', String(active));
  });
  renderNotes();
});

searchInput.addEventListener('input', () => {
  query = searchInput.value.trim().toLowerCase();
  renderNotes();
});

noteList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const card = button.closest('.note');
  const note = notes.find((item) => item.id === card.dataset.id);
  if (!note) return;
  const action = button.dataset.action;
  if (action === 'pin') togglePin(note);
  if (action === 'copy') copyNote(note);
  if (action === 'delete') deleteNote(note);
});

emptyAction.addEventListener('click', () => {
  if (!notes.length) {
    noteBody.focus();
    document.getElementById('capture').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  activeFilter = 'all';
  query = '';
  searchInput.value = '';
  filters.querySelectorAll('.chip').forEach((chip) => {
    const active = chip.dataset.filter === 'all';
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', String(active));
  });
  renderNotes();
});

gloveBtn.addEventListener('click', () => {
  setGloveMode(!document.body.classList.contains('glove'), true);
});

geoBtn.addEventListener('click', tagLocation);

voiceBtn.addEventListener('click', () => {
  if (listening) stopVoice();
  else startVoice();
});

exportBtn.addEventListener('click', exportNotes);

clearBtn.addEventListener('click', clearAll);

window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  installBtn.hidden = false;
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.hidden = true;
  showToast('Field Notes installed.');
});

window.addEventListener('appinstalled', () => {
  installBtn.hidden = true;
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

setGloveMode(loadGlove(), false);
updateNetworkStatus();
updateCounter();
setupVoice();
saveNotes();
renderNotes();
