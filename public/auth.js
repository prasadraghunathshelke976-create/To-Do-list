const params = new URLSearchParams(window.location.search);
let mode = params.get('mode') === 'register' ? 'register' : 'login';
const form = document.getElementById('auth-form');
const nameField = document.getElementById('name-field');
const nameInput = document.getElementById('auth-name');
const passwordInput = document.getElementById('auth-password');
const errorBox = document.getElementById('auth-error');
const submit = document.getElementById('auth-submit');

function renderMode() {
  const registering = mode === 'register';
  nameField.hidden = !registering;
  nameInput.required = registering;
  passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
  document.getElementById('auth-heading').innerHTML = registering ? 'A fresh start<span>.</span>' : 'Welcome back<span>.</span>';
  document.getElementById('auth-intro').textContent = registering ? 'Create an account to make your own space.' : 'Sign in to pick up where you left off.';
  submit.innerHTML = registering ? 'Create account <span>→</span>' : 'Sign in <span>→</span>';
  document.getElementById('auth-switch').innerHTML = registering
    ? 'Already have an account? <a href="/auth.html">Sign in</a>'
    : 'New to Daymark? <a href="/auth.html?mode=register">Create an account</a>';
}

renderMode();

fetch('/api/auth').then((response) => response.json()).then((data) => {
  if (data.user) window.location.replace('/');
}).catch(() => {});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  const payload = {
    action: mode,
    name: nameInput.value.trim(),
    email: document.getElementById('auth-email').value.trim(),
    password: passwordInput.value
  };
  submit.disabled = true;
  submit.textContent = mode === 'register' ? 'Creating account…' : 'Signing in…';
  try {
    const response = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Please try again.');
    window.location.replace('/');
  } catch (error) {
    errorBox.textContent = error.message || 'Authentication is temporarily unavailable.';
    errorBox.hidden = false;
  } finally {
    submit.disabled = false;
    renderMode();
  }
});
