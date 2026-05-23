/**
 * Auth Pages — Login & Register
 */
const Auth = {
  renderLogin(container) {
    container.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--bg-base);padding:var(--space-4)">
        <div style="width:100%;max-width:400px">
          <div style="text-align:center;margin-bottom:var(--space-8)">
            <div style="display:inline-flex;align-items:center;gap:var(--space-2);font-size:var(--text-2xl);font-weight:var(--font-extrabold);letter-spacing:-0.03em">
              <div style="width:36px;height:36px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:20px;">⚡</div>
              Taskflow
            </div>
            <p style="color:var(--text-muted);margin-top:var(--space-2);font-size:var(--text-sm)">Sign in to your workspace</p>
          </div>
          <div class="card" style="border-color:var(--border-default);padding:var(--space-8)">
            <form id="login-form">
              <div class="input-group" style="margin-bottom:var(--space-4)">
                <label class="input-label" for="login-email">Email</label>
                <input class="input" type="email" id="login-email" name="email" autocomplete="email" required placeholder="you@company.com">
              </div>
              <div class="input-group" style="margin-bottom:var(--space-6)">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                  <label class="input-label" for="login-password">Password</label>
                  <a href="/reset-password" style="font-size:var(--text-xs);color:var(--color-primary)">Forgot password?</a>
                </div>
                <input class="input" type="password" id="login-password" name="password" autocomplete="current-password" required placeholder="••••••••">
              </div>
              <div style="display:flex;align-items:center;gap:var(--space-2);margin-bottom:var(--space-4)">
                <input type="checkbox" id="remember-me" style="accent-color:var(--color-primary);width:16px;height:16px">
                <label for="remember-me" style="font-size:var(--text-sm);color:var(--text-secondary)">Remember me for 30 days</label>
              </div>
              <button class="btn btn-primary w-full btn-lg" type="submit" id="login-btn">Sign In</button>
              <div id="login-error" class="error-text" style="margin-top:var(--space-2)"></div>
            </form>
          </div>
          <p style="text-align:center;margin-top:var(--space-4);font-size:var(--text-sm);color:var(--text-muted)">
            Don't have an account?
            <a href="/register" onclick="Router.navigate('/register');return false;" style="color:var(--color-primary)">Create one</a>
          </p>
        </div>
      </div>
    `;

    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('login-btn');
      const err = document.getElementById('login-error');
      btn.disabled = true;
      btn.innerHTML = '<div class="spinner spinner-sm"></div>';
      err.textContent = '';
      try {
        const data = await Api.auth.login({
          email: document.getElementById('login-email').value,
          password: document.getElementById('login-password').value,
          remember_me: document.getElementById('remember-me').checked,
        });
        localStorage.setItem('tf_access_token', data.tokens.access);
        localStorage.setItem('tf_refresh_token', data.tokens.refresh);
        State.set('user', data.user);
        Toast.success('Welcome back, ' + data.user.full_name + '!');
        Router.navigate('/');
      } catch (ex) {
        err.textContent = ex?.data?.message || 'Login failed.';
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });
  },

  renderRegister(container) {
    container.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--bg-base);padding:var(--space-4)">
        <div style="width:100%;max-width:440px">
          <div style="text-align:center;margin-bottom:var(--space-8)">
            <div style="display:inline-flex;align-items:center;gap:var(--space-2);font-size:var(--text-2xl);font-weight:var(--font-extrabold);letter-spacing:-0.03em">
              <div style="width:36px;height:36px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:20px;">⚡</div>
              Taskflow
            </div>
            <p style="color:var(--text-muted);margin-top:var(--space-2);font-size:var(--text-sm)">Create your account</p>
          </div>
          <div class="card" style="border-color:var(--border-default);padding:var(--space-8)">
            <form id="register-form">
              <div class="input-group" style="margin-bottom:var(--space-4)">
                <label class="input-label" for="reg-name">Full Name</label>
                <input class="input" type="text" id="reg-name" required placeholder="Maya Chen">
              </div>
              <div class="input-group" style="margin-bottom:var(--space-4)">
                <label class="input-label" for="reg-email">Email</label>
                <input class="input" type="email" id="reg-email" required placeholder="maya@company.com">
                <div id="email-check" style="font-size:var(--text-xs);margin-top:4px"></div>
              </div>
              <div class="input-group" style="margin-bottom:var(--space-4)">
                <label class="input-label" for="reg-password">Password</label>
                <input class="input" type="password" id="reg-password" required placeholder="Min 8 chars, 1 uppercase, 1 number">
              </div>
              <div class="input-group" style="margin-bottom:var(--space-6)">
                <label class="input-label" for="reg-confirm">Confirm Password</label>
                <input class="input" type="password" id="reg-confirm" required placeholder="••••••••">
              </div>
              <button class="btn btn-primary w-full btn-lg" type="submit" id="reg-btn">Create Account</button>
              <div id="reg-error" class="error-text" style="margin-top:var(--space-2)"></div>
            </form>
          </div>
          <p style="text-align:center;margin-top:var(--space-4);font-size:var(--text-sm);color:var(--text-muted)">
            Already have an account?
            <a href="/login" onclick="Router.navigate('/login');return false;" style="color:var(--color-primary)">Sign in</a>
          </p>
        </div>
      </div>
    `;

    // Email availability check (debounced)
    let emailTimer;
    document.getElementById('reg-email').addEventListener('blur', async () => {
      const email = document.getElementById('reg-email').value;
      const el = document.getElementById('email-check');
      if (!email) return;
      try {
        const data = await Api.auth.checkEmail(email);
        el.textContent = data.available ? '✓ Email is available' : '✗ Email is already taken';
        el.style.color = data.available ? 'var(--color-success)' : 'var(--color-danger)';
      } catch (e) {}
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('reg-btn');
      const err = document.getElementById('reg-error');
      btn.disabled = true;
      btn.innerHTML = '<div class="spinner spinner-sm"></div>';
      err.textContent = '';
      try {
        const data = await Api.auth.register({
          full_name: document.getElementById('reg-name').value,
          email: document.getElementById('reg-email').value,
          password: document.getElementById('reg-password').value,
          confirm_password: document.getElementById('reg-confirm').value,
        });
        localStorage.setItem('tf_access_token', data.tokens.access);
        localStorage.setItem('tf_refresh_token', data.tokens.refresh);
        State.set('user', data.user);
        Toast.success('Account created! Welcome to Taskflow.');
        Router.navigate('/');
      } catch (ex) {
        const errors = ex?.data?.errors || {};
        const msg = Object.values(errors).flat().join(' ') || ex?.data?.message || 'Registration failed.';
        err.textContent = msg;
        btn.disabled = false;
        btn.textContent = 'Create Account';
      }
    });
  },
};
