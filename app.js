'use strict';

const STORAGE_KEY = 'lernkompass-v12-state';
const AI_CONFIG_KEY = 'lernkompass-ai-config-v1';
const CHAT_STORAGE_KEY = 'lernkompass-ai-chat-v1';
const tabs = ['erklaerung', 'grafik', 'beispiel', 'ueben'];
const defaults = {
  subject: 'Mathematik', topic: 'Lineare Funktionen', source: 'Schulmaterialien', mode: 'Verstehen',
  theme: 'dark', activeTab: 'erklaerung', completed: [], fontScale: 100
};
let state = loadState();
let toastTimer;
let materialText = '';
let chatHistory = loadChat();
let isSending = false;

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return { ...defaults, ...parsed, completed: Array.isArray(parsed.completed) ? parsed.completed : [] };
  } catch { return { ...defaults }; }
}
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const el = document.getElementById('save-status');
    if (el) el.innerHTML = '<span class="status-dot"></span> Auf diesem Gerät gespeichert';
  } catch {
    const el = document.getElementById('save-status');
    if (el) el.textContent = 'Speichern nicht verfügbar';
  }
}
function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}
function setTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#101114' : '#f2f3f7';
  const button = document.getElementById('theme-toggle');
  if (button) {
    button.setAttribute('aria-label', theme === 'dark' ? 'Helles Erscheinungsbild einschalten' : 'Dunkles Erscheinungsbild einschalten');
    button.title = button.getAttribute('aria-label');
    button.innerHTML = theme === 'dark'
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.6 8.6 0 1 0 20.5 15.2Z"/></svg>';
  }
  saveState();
}
function updateProgress() {
  const count = state.completed.length;
  const pct = Math.round((count / tabs.length) * 100);
  document.getElementById('progress-number').textContent = `${pct}%`;
  document.getElementById('progress-fill').style.width = `${pct}%`;
}
function updateLessonHeading() {
  const topic = document.getElementById('topic-input').value.trim() || 'Deine Lerneinheit';
  state.topic = topic;
  state.subject = document.getElementById('subject-select').value;
  document.getElementById('lesson-title').textContent = topic;
  document.getElementById('lesson-meta').textContent = `${state.subject} · Klasse 10 · Realschule`;
  saveState();
}
function setActiveTab(tab, markComplete = false) {
  if (!tabs.includes(tab)) return;
  if (markComplete && !state.completed.includes(state.activeTab)) state.completed.push(state.activeTab);
  state.activeTab = tab;
  document.querySelectorAll('.lesson-tab').forEach(button => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.lesson-pane').forEach(pane => {
    const active = pane.id === `pane-${tab}`;
    pane.hidden = !active;
    pane.classList.toggle('active', active);
  });
  updateProgress();
  saveState();
}
function getSelectedSource() {
  return document.querySelector('input[name="source"]:checked')?.value || 'Schulmaterialien';
}
function selectSubject(subject) {
  state.subject = subject;
  document.getElementById('subject-select').value = subject;
  document.querySelectorAll('.subject-item').forEach(button => button.classList.toggle('selected', button.dataset.subject === subject));
  updateLessonHeading();
}
function navigate(view) {
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === view));
  const targets = { lernen: 'start', material: 'material-section', fortschritt: 'lesson-area', einstellungen: 'tutor-card' };
  if (view === 'fortschritt') showToast(`Du hast ${state.completed.length} von ${tabs.length} Lernschritten abgeschlossen.`);
  if (view === 'einstellungen') showToast('Die KI-Verbindung findest du im Erklärbereich.');
  document.getElementById(targets[view] || 'start')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

function loadAIConfig() {
  try { return JSON.parse(localStorage.getItem(AI_CONFIG_KEY) || '{}'); }
  catch { return {}; }
}
function saveAIConfig() {
  const endpointInput = document.getElementById('ai-endpoint');
  const codeInput = document.getElementById('app-access-code');
  const endpointRaw = endpointInput.value.trim();
  const accessCode = codeInput.value.trim();
  let endpoint;
  try { endpoint = new URL(endpointRaw); }
  catch { showToast('Bitte eine gültige Worker-Adresse eintragen.'); endpointInput.focus(); return false; }
  if (endpoint.protocol !== 'https:' || !endpoint.pathname.endsWith('/chat')) {
    showToast('Die Worker-Adresse muss mit https:// beginnen und auf /chat enden.'); endpointInput.focus(); return false;
  }
  if (accessCode.length < 16) {
    showToast('Der persönliche App-Zugangscode muss mindestens 16 Zeichen haben.'); codeInput.focus(); return false;
  }
  localStorage.setItem(AI_CONFIG_KEY, JSON.stringify({ endpoint: endpoint.href, accessCode }));
  setAIStatus('Verbindungsdaten gespeichert · noch nicht getestet', false);
  showToast('KI-Verbindung gespeichert. Teste sie jetzt.');
  return true;
}
function setAIStatus(label, online) {
  const status = document.getElementById('ai-status');
  status.textContent = label;
  status.classList.toggle('online', Boolean(online));
  status.classList.toggle('offline', !online);
}
function loadChat() {
  try {
    const messages = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || '[]');
    return Array.isArray(messages) ? messages.filter(m => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').slice(-16) : [];
  } catch { return []; }
}
function saveChat() {
  try { localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatHistory.slice(-16))); }
  catch { showToast('Der Chatverlauf konnte nicht gespeichert werden.'); }
}
function addChatMessage(role, content, options = {}) {
  const container = document.getElementById('tutor-chat');
  const message = document.createElement('div');
  message.className = `chat-message ${role}${options.pending ? ' pending' : ''}${options.error ? ' error' : ''}`;
  const label = document.createElement('span');
  label.className = 'chat-role';
  label.textContent = role === 'user' ? 'Du' : 'LernKompass';
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';
  bubble.textContent = content;
  message.append(label, bubble);
  if (options.note) {
    const note = document.createElement('small');
    note.className = 'chat-note';
    note.textContent = options.note;
    message.append(note);
  }
  container.append(message);
  container.scrollTop = container.scrollHeight;
  return message;
}
function renderChat() {
  const container = document.getElementById('tutor-chat');
  container.replaceChildren();
  if (!chatHistory.length) {
    addChatMessage('assistant', 'Hallo! Ich kann dir Themen erklären, Rechenwege zeigen und mit dir üben. Stelle mir deine erste Frage.');
    return;
  }
  chatHistory.forEach(message => addChatMessage(message.role, message.content));
}
function getAIConfig() {
  const config = loadAIConfig();
  if (!config.endpoint || !config.accessCode) return null;
  return config;
}
function buildContext() {
  const includeMaterial = document.getElementById('include-material').checked;
  return {
    subject: state.subject,
    topic: state.topic,
    mode: state.mode,
    source: state.source,
    materialText: includeMaterial ? materialText.slice(0, 6000) : ''
  };
}
async function testAIConnection() {
  const config = getAIConfig();
  if (!config) { showToast('Speichere zuerst Worker-Adresse und App-Zugangscode.'); return; }
  const button = document.getElementById('test-ai-connection');
  button.disabled = true;
  button.textContent = 'Teste Verbindung …';
  try {
    const response = await fetch(config.endpoint.replace(/\/chat$/, '/health'), {
      method: 'GET', headers: { 'X-Lernkompass-Code': config.accessCode }, cache: 'no-store'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok !== true) throw new Error(data.error || `HTTP ${response.status}`);
    setAIStatus(`Verbunden · ${data.model || 'KI bereit'}`, true);
    showToast('Die Verbindung zur KI funktioniert.');
  } catch (error) {
    setAIStatus('Verbindung fehlgeschlagen', false);
    showToast(error.message === 'Failed to fetch' ? 'Server nicht erreichbar. Prüfe Worker-Adresse und Freigabe.' : `Verbindung fehlgeschlagen: ${error.message}`);
  } finally {
    button.disabled = false;
    button.textContent = 'Verbindung testen';
  }
}
async function sendTutorQuestion(questionOverride = '') {
  const input = document.getElementById('tutor-question');
  const question = (questionOverride || input.value).trim();
  if (!question) { showToast('Schreibe zuerst deine Frage auf.'); return; }
  if (isSending) return;
  const config = getAIConfig();
  if (!config) {
    setAIStatus('Noch nicht verbunden', false);
    showToast('Richte zuerst die KI-Verbindung ein. Die Anleitung liegt im Projektordner.');
    document.getElementById('ai-connection').open = true;
    document.getElementById('ai-endpoint').focus();
    return;
  }
  if (!sessionStorage.getItem('lernkompass-ai-privacy-confirmed')) {
    const ok = window.confirm('Deine Frage, der Lernkontext und ggf. ausdrücklich ausgewählter Schulmaterialtext werden an Cloudflare Workers AI gesendet. Cloudflare gibt für normale, nicht zustandsbehaftete KI-Anfragen an, Eingaben und Ausgaben nach der Verarbeitung nicht zu speichern und sie nicht zum Trainieren von KI-Modellen zu verwenden. Technische Betriebsdaten können weiterhin verarbeitet werden. Bitte sende keine vollständigen Namen, Adressen, Passwörter oder vertraulichen Angaben. Möchtest du fortfahren?');
    if (!ok) return;
    sessionStorage.setItem('lernkompass-ai-privacy-confirmed', 'yes');
  }
  const context = buildContext();
  // Materialtext wird separat in context.materialText übertragen und erst im Worker einmalig angehängt.
  const outgoingQuestion = question;
  const previous = chatHistory.slice(-8).map(m => ({ role: m.role, content: m.content.slice(-1200) }));
  chatHistory.push({ role: 'user', content: question });
  chatHistory = chatHistory.slice(-16);
  saveChat();
  renderChat();
  input.value = '';
  const sendButton = document.getElementById('ask-tutor');
  const pending = addChatMessage('assistant', 'Ich denke nach …', { pending: true });
  isSending = true;
  sendButton.disabled = true;
  sendButton.textContent = 'Antwort wird erstellt …';
  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Lernkompass-Code': config.accessCode },
      body: JSON.stringify({ message: outgoingQuestion, history: previous, context })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw new Error('Der App-Zugangscode stimmt nicht. Bitte kontrolliere die Verbindungseinstellungen.');
      if (response.status === 429) throw new Error('Zu viele Anfragen in kurzer Zeit. Warte kurz und versuche es erneut.');
      throw new Error(data.error || `Der KI-Server antwortet mit HTTP ${response.status}.`);
    }
    if (typeof data.answer !== 'string' || !data.answer.trim()) throw new Error('Die KI hat keine lesbare Antwort zurückgegeben.');
    pending.remove();
    const answer = data.answer.trim();
    chatHistory.push({ role: 'assistant', content: answer });
    chatHistory = chatHistory.slice(-16);
    saveChat();
    addChatMessage('assistant', answer, { note: `KI-Antwort · ${data.model || 'GLM-4.7-Flash'} · Chatverlauf lokal gespeichert` });
    setAIStatus(`Verbunden · ${data.model || 'KI bereit'}`, true);
  } catch (error) {
    pending.remove();
    addChatMessage('assistant', `Die KI konnte gerade nicht antworten. ${error.message}\n\nDeine Frage blieb lokal auf diesem Gerät gespeichert.`, { error: true });
    setAIStatus('Vorübergehend nicht erreichbar', false);
  } finally {
    isSending = false;
    sendButton.disabled = false;
    sendButton.innerHTML = 'KI fragen <span aria-hidden="true">→</span>';
    input.focus();
  }
}

// Restore saved choices and configuration.
document.getElementById('subject-select').value = state.subject;
document.getElementById('topic-input').value = state.topic;
document.querySelector(`input[name="source"][value="${CSS.escape(state.source)}"]`)?.click();
document.querySelectorAll('.mode-button').forEach(button => button.classList.toggle('selected', button.dataset.mode === state.mode));
setTheme(state.theme);
selectSubject(state.subject);
setActiveTab(state.activeTab);
const savedAI = loadAIConfig();
document.getElementById('ai-endpoint').value = savedAI.endpoint || '';
document.getElementById('app-access-code').value = savedAI.accessCode || '';
if (savedAI.endpoint && savedAI.accessCode) setAIStatus('Verbindungsdaten gespeichert · noch nicht getestet', false);
renderChat();

// Settings and navigation.
document.getElementById('theme-toggle').addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
document.getElementById('subject-select').addEventListener('change', event => selectSubject(event.target.value));
document.getElementById('topic-input').addEventListener('change', updateLessonHeading);
document.querySelectorAll('input[name="source"]').forEach(input => input.addEventListener('change', () => { state.source = getSelectedSource(); saveState(); }));
document.querySelectorAll('.mode-button').forEach(button => button.addEventListener('click', () => {
  state.mode = button.dataset.mode;
  document.querySelectorAll('.mode-button').forEach(item => item.classList.toggle('selected', item === button));
  saveState();
}));
document.querySelectorAll('.subject-item').forEach(button => button.addEventListener('click', () => selectSubject(button.dataset.subject)));
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.view)));
document.getElementById('start-session').addEventListener('click', () => {
  updateLessonHeading();
  state.source = getSelectedSource();
  setActiveTab('erklaerung');
  document.getElementById('lesson-area').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  if (state.source === 'Schulmaterialien' && !materialText) {
    showToast('Lade zuerst deine Schulmaterialien hoch oder stelle eine allgemeine Frage im KI-Erklärbereich.');
  } else {
    const prompt = state.source === 'KI-Recherche'
      ? `Erstelle einen verständlichen Lernstart zu „${state.topic}“ im Fach ${state.subject}. Gib eine kurze Übersicht, die wichtigsten Begriffe und ein einfaches Beispiel. Nutze dein vorhandenes Wissen und nenne offen, wenn etwas nicht sicher oder aktuell ist; behaupte keine Live-Webrecherche.`
      : state.source === 'Kombination'
        ? `Starte eine Lerneinheit zu „${state.topic}“ im Fach ${state.subject}. Erkläre das Thema und ergänze den bereitgestellten Schulmaterialtext nur, falls ich ihn ausdrücklich zum Mitsenden ausgewählt habe.`
        : `Ich habe Schulmaterial zu „${state.topic}“ im Fach ${state.subject} ausgewählt. Bitte prüfe zuerst, ob ich Materialtext mitgeschickt habe. Wenn nicht, frage danach und behaupte nicht, meine Unterlagen gelesen zu haben.`;
    sendTutorQuestion(prompt);
  }
});
document.querySelectorAll('.lesson-tab').forEach(button => button.addEventListener('click', () => setActiveTab(button.dataset.tab)));
document.getElementById('previous-tab').addEventListener('click', () => {
  const index = tabs.indexOf(state.activeTab);
  setActiveTab(tabs[Math.max(0, index - 1)]);
});
document.getElementById('next-tab').addEventListener('click', () => {
  const index = tabs.indexOf(state.activeTab);
  if (index === tabs.length - 1) {
    if (!state.completed.includes(state.activeTab)) state.completed.push(state.activeTab);
    setActiveTab(tabs[0]);
    showToast('Lernrunde abgeschlossen. Du kannst jederzeit wiederholen.');
    updateProgress(); saveState();
  } else {
    setActiveTab(tabs[index + 1], true);
  }
});

// Practice task.
document.getElementById('check-answer').addEventListener('click', () => {
  const answer = document.querySelector('input[name="answer"]:checked')?.value;
  const feedback = document.getElementById('quiz-feedback');
  if (!answer) {
    feedback.className = 'quiz-feedback retry';
    feedback.textContent = 'Wähle zuerst eine Antwort aus. Du hast keinen Zeitdruck.';
    return;
  }
  if (answer === '2') {
    feedback.className = 'quiz-feedback success';
    feedback.textContent = 'Richtig! b = 2. Der Startwert steht als Zahl ohne x in der Formel.';
    if (!state.completed.includes('ueben')) state.completed.push('ueben');
    updateProgress(); saveState();
  } else {
    feedback.className = 'quiz-feedback retry';
    feedback.textContent = 'Noch nicht ganz. Schau auf die Zahl hinter dem Pluszeichen und versuche es noch einmal.';
  }
});

// Suggestions and actual cloud tutor.
document.querySelectorAll('.suggestion').forEach(button => button.addEventListener('click', () => {
  document.getElementById('tutor-question').value = button.dataset.question;
  document.getElementById('tutor-question').focus();
}));
document.getElementById('ask-tutor').addEventListener('click', () => sendTutorQuestion());
document.getElementById('tutor-question').addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault(); sendTutorQuestion();
  }
});
document.getElementById('save-ai-config').addEventListener('click', saveAIConfig);
document.getElementById('test-ai-connection').addEventListener('click', testAIConnection);
document.getElementById('clear-chat').addEventListener('click', () => {
  if (!window.confirm('Den lokal gespeicherten Chatverlauf auf diesem Gerät wirklich löschen?')) return;
  chatHistory = [];
  localStorage.removeItem(CHAT_STORAGE_KEY);
  renderChat();
  showToast('Chatverlauf auf diesem Gerät gelöscht.');
});

// Local text/Markdown file reader. Files stay local unless the explicit send checkbox is enabled.
document.getElementById('material-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  const preview = document.getElementById('material-preview');
  if (!file) return;
  if (!/\.(txt|md)$/i.test(file.name)) {
    materialText = '';
    preview.textContent = `${file.name} ausgewählt. In dieser Version können TXT- und MD-Dateien eingelesen werden. PDF-Unterstützung ist noch nicht eingerichtet.`;
    return;
  }
  if (file.size > 1_000_000) {
    materialText = '';
    preview.textContent = 'Die Datei ist größer als 1 MB. Bitte wähle eine kleinere Textdatei.';
    return;
  }
  try {
    const text = await file.text();
    materialText = text.slice(0, 8000);
    preview.textContent = `${file.name}\n\n${text.slice(0, 5000)}${text.length > 5000 ? '\n\n… Vorschau auf 5.000 Zeichen begrenzt.' : ''}\n\nDie Datei bleibt lokal, bis du ausdrücklich „Schulmaterial an die KI senden“ aktivierst und eine Frage abschickst.`;
    showToast('Datei lokal eingelesen. Sie wird nicht automatisch übertragen.');
  } catch {
    materialText = '';
    preview.textContent = 'Die Datei konnte nicht gelesen werden.';
  }
});

// PWA installation: native browser prompt where available, clear platform help elsewhere.
let deferredInstallPrompt = null;
const installButton = document.getElementById('install-app');
const installDialog = document.getElementById('install-dialog');
const installInstructions = document.getElementById('install-instructions');
const installNote = document.getElementById('install-note');
const installIntro = document.getElementById('install-dialog-intro');
const closeInstallDialog = () => { if (installDialog?.open) installDialog.close(); };

function getInstallPlatform() {
  const ua = navigator.userAgent || '';
  const isTouchIPad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || isTouchIPad) return 'ios';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
  return 'other';
}
function openInstallHelp() {
  const platform = getInstallPlatform();
  installNote.textContent = '';
  if (platform === 'ios') {
    installIntro.textContent = 'Auf iPhone und iPad wird LernKompass über das Teilen-Menü zum Home-Bildschirm hinzugefügt.';
    installInstructions.innerHTML = '<ol><li>Öffne diese veröffentlichte HTTPS-Adresse in <strong>Safari</strong>.</li><li>Tippe auf <strong>Teilen</strong>.</li><li>Wähle <strong>Zum Home-Bildschirm</strong>.</li><li>Aktiviere <strong>Als Web-App öffnen</strong>, falls diese Option angezeigt wird.</li><li>Tippe auf <strong>Hinzufügen</strong>.</li></ol>';
  } else if (platform === 'mac') {
    installIntro.textContent = 'Auf dem Mac kannst du LernKompass direkt aus Safari zum Dock hinzufügen.';
    installInstructions.innerHTML = '<ol><li>Öffne die veröffentlichte HTTPS-Adresse in <strong>Safari</strong>.</li><li>Wähle in der Menüleiste <strong>Ablage → Zum Dock hinzufügen</strong> oder nutze das Teilen-Menü.</li><li>Bestätige mit <strong>Hinzufügen</strong>.</li></ol>';
  } else {
    installIntro.textContent = 'Dein Browser kann LernKompass möglicherweise als App installieren.';
    installInstructions.innerHTML = '<ol><li>Öffne das Browser-Menü oder das Installationssymbol in der Adressleiste.</li><li>Wähle <strong>LernKompass installieren</strong> oder <strong>Zum Startbildschirm hinzufügen</strong>.</li><li>Bestätige die Installation.</li></ol>';
  }
  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    installNote.textContent = 'Wichtig: Für die Installation auf iPhone und iPad muss LernKompass zuerst unter einer HTTPS-Adresse veröffentlicht sein.';
  } else if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    installNote.textContent = 'Du verwendest gerade die lokale Vorschau. Für iPhone und iPad brauchst du anschließend eine veröffentlichte HTTPS-Adresse.';
  }
  if (installDialog && typeof installDialog.showModal === 'function') installDialog.showModal();
  else showToast('Öffne die Installationshilfe über die Browser-Einstellungen.');
}
if (installButton) {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (standalone) installButton.hidden = true;
  else installButton.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') showToast('LernKompass wird installiert.');
    } else openInstallHelp();
  });
}
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  if (installButton) installButton.querySelector('.install-label').textContent = 'Jetzt installieren';
});
window.addEventListener('appinstalled', () => {
  if (installButton) installButton.hidden = true;
  showToast('LernKompass wurde installiert.');
});
document.getElementById('close-install-dialog')?.addEventListener('click', closeInstallDialog);
document.getElementById('install-dialog-done')?.addEventListener('click', closeInstallDialog);
installDialog?.addEventListener('click', event => { if (event.target === installDialog) closeInstallDialog(); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
window.addEventListener('pagehide', saveState);
