const state = { tasks: [], filter: 'all', search: '', sort: 'created', editingId: null, loading: false };
const byId = (id) => document.getElementById(id);
const list = byId('task-list');

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

function setError(message) {
  const banner = byId('error-banner');
  banner.textContent = message;
  banner.hidden = !message;
}

async function api(path = '', options = {}) {
  const response = await fetch(`/api/tasks${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  let data;
  try { data = await response.json(); } catch { data = {}; }
  if (response.status === 401) { window.location.replace('/auth.html'); throw new Error('Please sign in again.'); }
  if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
  return data;
}

function visibleTasks() {
  const query = state.search.trim().toLowerCase();
  let tasks = state.tasks.filter((task) => state.filter === 'all' || (state.filter === 'completed' ? task.completed : !task.completed));
  if (query) tasks = tasks.filter((task) => `${task.title} ${task.description}`.toLowerCase().includes(query));
  if (state.sort === 'due') tasks.sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  if (state.sort === 'priority') {
    const order = { high: 0, medium: 1, low: 2 };
    tasks.sort((a, b) => order[a.priority] - order[b.priority]);
  }
  return tasks;
}

function render() {
  const total = state.tasks.length;
  const completed = state.tasks.filter((task) => task.completed).length;
  const pending = total - completed;
  byId('total-stat').textContent = total;
  byId('pending-stat').textContent = pending;
  byId('completed-stat').textContent = completed;
  byId('all-count').textContent = total;
  byId('pending-count').textContent = pending;

  const tasks = visibleTasks();
  list.innerHTML = tasks.map((task) => {
    const title = escapeHtml(task.title);
    const desc = task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : '';
    const due = task.due_date ? `<span class="task-due ${!task.completed && task.due_date < new Date().toISOString().slice(0, 10) ? 'overdue' : ''}">◷ ${formatDate(task.due_date)}</span>` : '';
    return `<article class="task-card ${task.completed ? 'is-complete' : ''}" data-id="${task.id}">
      <button class="check-button ${task.completed ? 'checked' : ''}" data-action="toggle" aria-label="Mark ${title} ${task.completed ? 'pending' : 'completed'}">${task.completed ? '✓' : ''}</button>
      <div class="task-copy"><div class="task-title-row"><h3>${title}</h3><span class="priority ${task.priority}"><i></i>${task.priority[0].toUpperCase() + task.priority.slice(1)}</span></div>${desc}<div class="task-meta">${due}</div></div>
      <div class="task-actions"><button class="subtle-button" data-action="edit" aria-label="Edit ${title}" title="Edit">✎</button><button class="subtle-button delete-button" data-action="delete" aria-label="Delete ${title}" title="Delete">×</button></div>
    </article>`;
  }).join('');
  byId('empty-state').hidden = state.loading || tasks.length > 0;
  byId('empty-title').textContent = state.search ? 'No matches yet.' : state.filter === 'completed' ? 'Nothing completed yet.' : state.filter === 'pending' ? 'All caught up.' : 'A fresh start.';
  byId('empty-message').textContent = state.search ? 'Try another search or clear the search field.' : state.filter === 'pending' ? 'You have no pending tasks. Enjoy the breathing room.' : 'Nothing on your list yet. Add a task to get the day moving.';
  byId('empty-add-button').hidden = state.filter !== 'all' || Boolean(state.search);
}

async function loadTasks() {
  state.loading = true;
  byId('loading-state').hidden = false;
  byId('empty-state').hidden = true;
  setError('');
  try { state.tasks = await api(); render(); }
  catch (error) { setError(error.message); }
  finally { state.loading = false; byId('loading-state').hidden = true; render(); }
}

function openDialog(task) {
  state.editingId = task ? task.id : null;
  byId('dialog-title').textContent = task ? 'Edit task' : 'Add a task';
  byId('task-title').value = task ? task.title : '';
  byId('task-description').value = task ? task.description : '';
  byId('task-priority').value = task ? task.priority : 'medium';
  byId('task-due-date').value = task ? task.due_date || '' : '';
  byId('dialog-error').hidden = true;
  byId('task-dialog').showModal();
  byId('task-title').focus();
}

function closeDialog() { byId('task-dialog').close(); }

document.querySelectorAll('.filter').forEach((button) => button.addEventListener('click', () => {
  state.filter = button.dataset.filter;
  document.querySelectorAll('.filter').forEach((item) => item.classList.toggle('active', item === button));
  render();
}));
byId('search-input').addEventListener('input', (event) => { state.search = event.target.value; render(); });
byId('sort-select').addEventListener('change', (event) => { state.sort = event.target.value; render(); });
byId('add-task-button').addEventListener('click', () => openDialog());
byId('empty-add-button').addEventListener('click', () => openDialog());
byId('close-dialog').addEventListener('click', closeDialog);
byId('cancel-dialog').addEventListener('click', closeDialog);
byId('task-dialog').addEventListener('click', (event) => { if (event.target === byId('task-dialog')) closeDialog(); });
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); byId('search-input').focus(); }
});

byId('task-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = byId('save-task-button');
  const errorBox = byId('dialog-error');
  const task = {
    title: byId('task-title').value.trim(),
    description: byId('task-description').value.trim(),
    priority: byId('task-priority').value,
    dueDate: byId('task-due-date').value || null
  };
  button.disabled = true;
  button.innerHTML = '<span class="spinner small"></span> Saving…';
  errorBox.hidden = true;
  try {
    const updated = await api(state.editingId ? `?id=${state.editingId}` : '', { method: state.editingId ? 'PUT' : 'POST', body: JSON.stringify(task) });
    if (state.editingId) state.tasks = state.tasks.map((item) => item.id === updated.id ? updated : item);
    else state.tasks.unshift(updated);
    closeDialog();
    setError('');
    render();
  } catch (error) {
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Save task <span>→</span>';
  }
});

list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const card = button.closest('.task-card');
  const task = state.tasks.find((item) => String(item.id) === card.dataset.id);
  if (!task) return;
  if (button.dataset.action === 'edit') { openDialog(task); return; }
  button.disabled = true;
  try {
    if (button.dataset.action === 'toggle') {
      const updated = await api(`?id=${task.id}`, { method: 'PUT', body: JSON.stringify({ completed: !task.completed }) });
      state.tasks = state.tasks.map((item) => item.id === updated.id ? updated : item);
    } else if (button.dataset.action === 'delete') {
      await api(`?id=${task.id}`, { method: 'DELETE' });
      state.tasks = state.tasks.filter((item) => item.id !== task.id);
    }
    setError('');
    render();
  } catch (error) { setError(error.message); button.disabled = false; }
});

const now = new Date();
byId('today-label').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
byId('date-card-day').textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(now);
byId('date-card-month').textContent = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).format(now);
async function startApp() {
  try {
    const response = await fetch('/api/auth');
    const data = await response.json();
    if (!data.user) { window.location.replace('/auth.html'); return; }
    byId('user-name').textContent = data.user.name;
    byId('user-email').textContent = data.user.email;
    byId('user-avatar').textContent = data.user.name.trim().charAt(0).toUpperCase();
    await loadTasks();
  } catch {
    setError('Could not verify your session. Please try again.');
  }
}

document.querySelectorAll('[data-logout]').forEach((button) => button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) });
  } finally { window.location.replace('/auth.html'); }
}));

startApp();
