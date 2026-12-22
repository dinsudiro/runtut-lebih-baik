const apiPath = "/api/runtut";
const profilePath = apiPath + "?view=profile";
const organizationPath = apiPath + "?view=organization";
const superadminPath = apiPath + "?view=superadmin";
let organizationsEnabled = false;
let activeOrganization = null;
let isSuperadmin = false;
let adminOnly = false;
const targetListPath = apiPath + "?view=targets";
const minChangesSavings = 8_192;
let showingTargetSummary = false;
let fullWorkspaceRequest;
let workspaceNeedsFullSave = false;
let targetListHash = "#target";
const workspaceCollections = ["targets", "roots", "projects", "sources", "problems", "priorities"];

function isTargetListRoute() {
  return ["#", "", "#target", "#workspace", "#target/active", "#target/achieved", "#target/archived"].includes(location.hash);
}

async function requestWorkspace(method = "GET", body, path = apiPath) {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(activeOrganization ? { "X-Runtut-Organization": activeOrganization.id } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(payload.error || "Ruang kerja tidak dapat dibuka."), {
      status: response.status, loginMethod: payload.loginMethod, organizations: payload.organizations,
    });
  }
  return payload;
}

function resetWorkspace() {
  activeOrganization = null;
  isSuperadmin = false;
  adminOnly = false;
  if (dialog.open) dialog.close();
  access = null;
  revision = 0;
  showingTargetSummary = false;
  workspaceNeedsFullSave = false;
  state = emptyWorkspace();
  document.getElementById("nav").replaceChildren();
  document.getElementById("crumbs").replaceChildren();
  document.title = "Runtut Lebih Baik";
}

let loginMethod = "otp";

function showLanding() {
  resetWorkspace();
  main.dataset.login = "";
  main.innerHTML = `
    <div class="landing">
      <header class="landing-nav">
        <div class="login-brand"><span class="brandmark" aria-hidden="true">◫</span>Runtut Lebih Baik</div>
        <nav aria-label="Navigasi halaman">
          <a href="#cara-kerja">Cara kerja</a>
        </nav>
      </header>
      <section class="landing-hero" aria-labelledby="landing-title">
        <div class="landing-hero-copy">
          <p class="landing-category">Ruang kerja PDCA</p>
          <h1 id="landing-title">Target meleset.<br><span>Mulai benahinya dari sini.</span></h1>
          <p>Temukan penyebabnya, uji satu perbaikan, dan lihat hasilnya. Target, PIC, dan bukti ada di satu tempat.</p>
          <button type="button" class="btn landing-primary" data-auth="login">Mulai Perjalanan <span aria-hidden="true">↗</span></button>
        </div>
        <div class="landing-hero-art" aria-hidden="true">
          <img src="landing-ribbon.webp" alt="" width="1200" height="555" fetchpriority="high">
        </div>
      </section>
      <section class="landing-section" aria-labelledby="masalah-title">
        <h2 id="masalah-title">Sering ketemu yang begini?</h2>
        <div class="landing-cards">
          <article><span class="landing-icon" aria-hidden="true">↗</span><h3>Angka meleset, penyebabnya belum jelas</h3><p>Bandingkan capaian dengan target. Pakai 5 Why atau Fishbone untuk mengurai penyebab dan menilai mana yang perlu ditangani dulu.</p></article>
          <article><span class="landing-icon" aria-hidden="true">✓</span><h3>Banyak ide, tindak lanjutnya tercecer</h3><p>Catat setiap ide uji beserta PIC, tenggat, dan ukuran keberhasilan. Ambil bukti dari daftar Lampiran saat dibutuhkan.</p></article>
          <article><span class="landing-icon" aria-hidden="true">↻</span><h3>Sudah dicoba, hasilnya susah dilacak</h3><p>Catat hasil di Study dan putuskan langkah berikutnya di Act. Buka lagi riwayat siklus kapan pun tim perlu melihatnya.</p></article>
        </div>
      </section>
      <section class="landing-section landing-steps" id="cara-kerja" aria-labelledby="langkah-title">
        <div class="landing-steps-copy">
          <h2 id="langkah-title">Satu alur, dari masalah sampai tindak lanjut</h2>
          <ol>
            <li><strong>Target</strong><p>Catat angka yang ingin dicapai dan selisihnya.</p></li>
            <li><strong>Analisis</strong><p>Petakan dan pilih penyebab yang perlu diuji.</p></li>
            <li><strong>PDCA</strong><p>Uji perbaikan, cek hasilnya, lalu tentukan langkah selanjutnya.</p></li>
          </ol>
        </div>
        <div class="landing-preview" aria-label="Contoh tampilan pemantauan target">
          <div class="preview-top"><span>Contoh target</span><span>Study</span></div>
          <div class="preview-name">Kunjungan poliklinik</div>
          <div class="preview-value">84 <span>/ 100 kunjungan</span></div>
          <div class="preview-progress" role="progressbar" aria-label="Contoh capaian target" aria-valuenow="84"><span></span></div>
          <div class="preview-details"><span>PIC · Koordinator Poli</span><span>Periode · November</span></div>
        </div>
      </section>
      <section id="landing-access" class="landing-access">
        <div class="landing-access-prompt">
          <h2>Siap mulai dari satu target?</h2>
          <div class="landing-access-actions">
            <button type="button" class="btn landing-primary" data-auth="login">Mulai Perjalanan</button>
            ${loginMethod === "password" ? '<button type="button" class="btn secondary" data-auth="signup">Daftar</button>' : ""}
          </div>
        </div>
        <div id="landing-auth" class="login-panel" hidden></div>
      </section>
      <footer class="landing-footer">Runtut Lebih Baik</footer>
    </div>`;
  main.querySelectorAll("[data-auth]").forEach(button => {
    button.onclick = () => {
      if (button.dataset.auth === "signup") showPasswordLogin("", "signup");
      else showLoginForm();
    };
  });
  main.querySelector('a[href="#cara-kerja"]').onclick = event => {
    event.preventDefault();
    document.getElementById("cara-kerja").scrollIntoView();
  };
}

function renderLogin(title, description, fields) {
  if (!document.getElementById("landing-auth")) showLanding();
  const panel = document.getElementById("landing-auth");
  panel.hidden = false;
  panel.innerHTML = `
    <h2 id="login-title">${title}</h2>
    <p id="login-description">${description}</p>
    <form id="workspace-login" aria-labelledby="login-title">${fields}
      <p id="workspace-login-status" role="status" aria-atomic="true"></p>
    </form>`;
  const form = document.getElementById("workspace-login");
  form.elements.email.focus({ preventScroll: true });
  panel.scrollIntoView({ block: "start" });
  return form;
}

function showLogin(message = "", method = loginMethod) {
  loginMethod = method;
  showLanding();
  if (message) showLoginForm(message);
}

function showLoginForm(message = "") {
  if (loginMethod === "password") {
    showPasswordLogin(message);
    return;
  }
  const form = renderLogin("Masuk ke Runtut", "Masukkan email yang terdaftar untuk menerima kode masuk.", `
          <label id="workspace-email-field">Email
            <input type="email" name="email" autocomplete="email" placeholder="nama@domain.com" maxlength="254" required>
          </label>
          <div id="workspace-code-field" hidden>
            <div class="login-recipient"><span></span><button type="button" class="login-text-button" id="workspace-edit-email">Ubah email</button></div>
            <label>Kode dari email
              <input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" placeholder="6 angka" maxlength="6" disabled>
            </label>
          </div>
          <button type="submit" class="btn login-submit">Kirim kode</button>
          <button type="button" class="login-text-button" id="workspace-resend" hidden>Kirim ulang kode</button>`);
  const info = document.getElementById("workspace-login-status");
  const button = form.querySelector('[type="submit"]');
  const resend = document.getElementById("workspace-resend");
  const editEmail = document.getElementById("workspace-edit-email");
  const emailField = document.getElementById("workspace-email-field");
  const codeField = document.getElementById("workspace-code-field");
  const recipient = codeField.querySelector("span");
  const title = document.getElementById("login-title");
  const description = document.getElementById("login-description");
  const emailInput = form.elements.email;
  const code = form.elements.code;
  info.textContent = message;
  info.dataset.tone = message ? "error" : "";

  function setCodeStep(active) {
    emailInput.readOnly = active;
    emailField.hidden = active;
    codeField.hidden = resend.hidden = !active;
    code.disabled = !active;
    code.required = active;
    code.value = "";
    recipient.textContent = active ? emailInput.value : "";
    title.textContent = active ? "Cek email kamu" : "Masuk ke Runtut";
    description.textContent = active
      ? "Masukkan kode enam angka dari kotak masuk. Cek folder spam bila perlu."
      : "Masukkan email yang terdaftar untuk menerima kode masuk.";
    button.textContent = active ? "Masuk" : "Kirim kode";
  }

  async function submit(sendCode) {
    if (button.disabled || (!sendCode && !form.reportValidity())) return;
    const isFirstStep = code.disabled;
    const sending = sendCode || isFirstStep;
    const email = emailInput.value.trim();
    info.dataset.tone = "";
    info.textContent = "";
    button.disabled = resend.disabled = editEmail.disabled = true;
    button.textContent = sending ? "Mengirim kode…" : "Memeriksa kode…";
    try {
      await requestWorkspace("POST", { action: sending ? "send-code" : "verify-code", email, code: code.value });
      if (!sending) {
        await openWorkspace();
        return;
      }
      setCodeStep(true);
      if (sendCode) info.textContent = "Permintaan kode baru dikirim.";
      code.focus();
    } catch (error) {
      info.dataset.tone = "error";
      info.textContent = error.status ? error.message : "Koneksi terputus. Coba lagi.";
    } finally {
      button.disabled = resend.disabled = editEmail.disabled = false;
      button.textContent = code.disabled ? "Kirim kode" : "Masuk";
    }
  }
  form.onsubmit = event => { event.preventDefault(); void submit(false); };
  resend.onclick = () => { void submit(true); };
  editEmail.onclick = () => {
    setCodeStep(false);
    info.textContent = "";
    emailInput.focus();
    emailInput.select();
  };
}

function showPasswordLogin(message = "", step = "login", email = "") {
  const login = step === "login";
  const resetting = step === "reset";
  const signingUp = step === "signup";
  const form = renderLogin(
    login ? "Masuk ke Runtut" : signingUp ? "Daftar akun" : resetting ? "Buat password baru" : "Atur password",
    login ? (organizationsEnabled ? "Masukkan email, password, dan kode organisasi kamu." : "Masuk dengan email dan password akun kamu.")
      : signingUp ? (organizationsEnabled ? "Daftar dengan email dan password. Siapkan kode organisasi untuk masuk." : "Pakai email dan password untuk daftar. Akses ke ruang kerja diberikan oleh pengelola.")
      : resetting ? "Masukkan kode enam angka dari email, lalu buat password baru."
        : "Kami akan mengirim kode untuk mengatur password pertama atau memulihkan akun.",
    `<label>Email <input type="email" name="email" autocomplete="email" maxlength="254" required></label>
     ${login && organizationsEnabled ? '<label>Kode organisasi<input name="organizationCode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 digit"></label>' : ""}
     ${resetting ? '<label>Kode dari email <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>' : ""}
     ${login || resetting || signingUp ? `<label>${resetting ? "Password baru" : "Password"}
       <input type="password" name="password" autocomplete="${login ? "current-password" : "new-password"}" ${resetting || signingUp ? 'minlength="8" aria-describedby="password-hint"' : ""} maxlength="128" required>
     </label>${resetting || signingUp ? '<small id="password-hint">Minimal 8 karakter.</small>' : ""}` : ""}
     <button type="submit" class="btn login-submit">${login ? "Masuk" : signingUp ? "Daftar" : resetting ? "Simpan password" : "Kirim kode pemulihan"}</button>
     <button type="button" class="login-text-button" id="password-switch">${login ? "Buat atau lupa password?" : "Kembali ke halaman masuk"}</button>
     ${login ? '<div class="login-signup-link">Belum punya akun? <button type="button" class="login-text-button" id="password-signup">Daftar</button></div>' : ""}
     ${resetting ? '<button type="button" class="login-text-button" id="password-resend">Minta kode baru</button>' : ""}`
  );
  const info = document.getElementById("workspace-login-status");
  const button = form.querySelector('[type="submit"]');
  const controls = Array.from(form.querySelectorAll("button"));
  const label = button.textContent;
  form.elements.email.value = email;
  form.elements.email.readOnly = resetting;
  info.textContent = message;
  if (resetting) form.elements.code.focus();

  document.getElementById("password-switch").onclick = () => {
    showPasswordLogin("", login ? "request" : "login", form.elements.email.value);
    document.getElementById("workspace-login").elements.email.focus();
  };
  const signup = document.getElementById("password-signup");
  if (signup) signup.onclick = () => showPasswordLogin("", "signup", form.elements.email.value);
  const resend = document.getElementById("password-resend");
  if (resend) resend.onclick = () => showPasswordLogin("", "request", form.elements.email.value);
  form.onsubmit = async event => {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const address = form.elements.email.value.trim();
    controls.forEach(control => { control.disabled = true; });
    info.textContent = "";
    info.dataset.tone = "";
    button.textContent = "Memproses…";
    try {
      const result = await requestWorkspace("POST", {
        action: login ? "password-login" : signingUp ? "sign-up" : resetting ? "reset-password" : "send-reset-code",
        email: address, password: form.elements.password?.value, code: form.elements.code?.value,
        organizationCode: form.elements.organizationCode?.value,
      });
      if (login) await openWorkspace();
      else if (signingUp) {
        if (result.verifyEmail) showSignupVerification(address);
        else showPasswordLogin(organizationsEnabled ? "Akun siap. Masuk dengan kode organisasi." : "Kamu bisa masuk sekarang. Hubungi pengelola untuk akses ruang kerja.", "login", address);
      }
      else if (resetting) {
        showPasswordLogin("Password tersimpan. Masuk dengan password baru.", "login", address);
        document.getElementById("workspace-login").elements.password.focus();
      } else showPasswordLogin("Kalau email terdaftar, cek kotak masuk atau folder spam.", "reset", address);
    } catch (error) {
      info.dataset.tone = "error";
      info.textContent = error.status ? error.message : "Koneksi terputus. Coba lagi.";
    } finally {
      controls.forEach(control => { control.disabled = false; });
      button.textContent = label;
    }
  };
}

function showSignupVerification(email) {
  const form = renderLogin("Verifikasi email", "Masukkan kode enam angka dari email. Kalau belum masuk, cek folder spam.", `
    <label>Email <input type="email" name="email" readonly></label>
    <label>Kode dari email <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
    <button type="submit" class="btn login-submit">Verifikasi email</button>
    <button type="button" class="login-text-button" id="signup-resend">Kirim ulang kode</button>
    <button type="button" class="login-text-button" id="signup-login">Kembali ke halaman masuk</button>`);
  const info = document.getElementById("workspace-login-status");
  const buttons = [...form.querySelectorAll("button")];
  form.elements.email.value = email;
  form.elements.code.focus({ preventScroll: true });
  document.getElementById("signup-login").onclick = () => showPasswordLogin("", "login", email);
  document.getElementById("signup-resend").onclick = () => submit(true);
  form.onsubmit = event => { event.preventDefault(); void submit(false); };

  async function submit(resend) {
    if (buttons[0].disabled || (!resend && !form.reportValidity())) return;
    buttons.forEach(button => { button.disabled = true; });
    info.dataset.tone = "";
    info.textContent = resend ? "Mengirim kode…" : "Memeriksa kode…";
    try {
      await requestWorkspace("POST", { action: resend ? "resend-signup-code" : "verify-signup-code", email, code: form.elements.code.value });
      if (resend) {
        info.textContent = "Kalau email masih perlu diverifikasi, kode baru akan dikirim.";
        form.elements.code.focus();
      } else showPasswordLogin(organizationsEnabled ? "Email terverifikasi. Masuk dengan kode organisasi." : "Email sudah terverifikasi. Hubungi pengelola untuk akses ruang kerja.", "login", email);
    } catch (error) {
      info.dataset.tone = "error";
      info.textContent = error.message;
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }
}

async function openWorkspace() {
  try {
    const payload = await requestWorkspace("GET", undefined, isTargetListRoute() ? targetListPath : apiPath);
    loadWorkspace(payload);
    loginMethod = payload.loginMethod ?? loginMethod;
    delete main.dataset.login;
    await renderWorkspaceRoute();
  } catch (error) {
    organizationsEnabled = error.organizations ?? organizationsEnabled;
    showLogin(error.status === 401 ? "" : (error.status ? error.message : "Koneksi terputus. Coba lagi."), error.loginMethod);
  }
}

function loadWorkspace(payload) {
  organizationsEnabled = payload.organizations ?? organizationsEnabled;
  activeOrganization = payload.organization ?? null;
  isSuperadmin = payload.superadmin === true;
  adminOnly = payload.adminOnly === true;
  showingTargetSummary = payload.summary === true;
  const stored = showingTargetSummary ? null : JSON.stringify(payload.data);
  applyWorkspace(payload);
  workspaceNeedsFullSave = stored !== null && stored !== JSON.stringify(state);
}

async function ensureFullWorkspace() {
  if (!showingTargetSummary) return true;
  if (!fullWorkspaceRequest) {
    fullWorkspaceRequest = requestWorkspace().then(payload => {
      if (!access) return false;
      loadWorkspace(payload);
      return true;
    }).catch(error => {
      if (error.status === 401 || error.status === 403) showLogin(error.message, error.loginMethod);
      else flash("Detail belum dapat dimuat. Coba buka lagi.");
      return false;
    }).finally(() => { fullWorkspaceRequest = undefined; });
  }
  return fullWorkspaceRequest;
}

async function renderWorkspaceRoute() {
  if (isTargetListRoute()) targetListHash = location.hash || "#target";
  else if (showingTargetSummary) {
    flash("Memuat detail…");
    if (!(await ensureFullWorkspace())) {
      if (showingTargetSummary) history.replaceState(null, "", targetListHash);
      return;
    }
    if (working) return;
    const toast = document.getElementById("toast");
    if (toast.textContent === "Memuat detail…") toast.hidden = true;
  }
  render();
}

function workspaceChanges(before, after) {
  const changes = {};
  if (after.next !== before.next) changes.next = after.next;
  for (const key of workspaceCollections) {
    const records = after[key];
    const previous = before[key];
    const items = records.flatMap((item, index) =>
      JSON.stringify(item) === JSON.stringify(previous[index]) ? [] : [[index, item]]);
    if (items.length || records.length !== previous.length) changes[key] = { length: records.length, items };
  }
  return changes;
}

function waitForSaveRetry(form, submit) {
  return new Promise(resolve => {
    const listener = new AbortController();
    const finish = retry => {
      listener.abort();
      resolve(retry);
    };
    dialog.addEventListener("close", () => finish(false), { signal: listener.signal });
    form.addEventListener("submit", event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      finish(true);
    }, { capture: true, signal: listener.signal });
    submit.textContent = "Coba lagi";
    submit.disabled = false;
    form.querySelector(".form-error").textContent = "Penyimpanan belum terkonfirmasi. Coba lagi dengan isian yang sama.";
    submit.focus();
  });
}

async function saveWorkspace(body, form, submit) {
  const fields = form?.querySelector(".form-fields");
  const dismissButtons = form?.querySelectorAll("button[data-dismiss]") ?? [];
  const preventDismiss = event => event.preventDefault();
  if (fields) fields.inert = true;
  try {
    do {
      if (form) {
        submit.disabled = true;
        submit.textContent = "Menyimpan…";
        form.querySelector(".form-success").textContent = "Menyimpan…";
        form.querySelector(".form-error").textContent = "";
        for (const button of dismissButtons) button.disabled = true;
        dialog.addEventListener("cancel", preventDismiss);
      }
      try {
        return await requestWorkspace("PUT", body);
      } catch (error) {
        if (!form || (error.status && error.status < 500)) throw error;
        form.querySelector(".form-success").textContent = "";
      } finally {
        for (const button of dismissButtons) button.disabled = false;
        if (form) dialog.removeEventListener("cancel", preventDismiss);
      }
    } while (await waitForSaveRetry(form, submit));
    return null;
  } finally {
    if (fields) fields.inert = false;
    if (form) form.querySelector(".form-success").textContent = "";
  }
}

async function runChange(change, { form = false } = {}) {
  if (working || !access) return;
  if (showingTargetSummary && (!(await ensureFullWorkspace()) || working)) return;
  const before = clone(state);
  const beforeHash = location.hash;
  working = true;
  pendingNotice = "";
  const submit = dialog.querySelector('[type="submit"]');
  const formElement = form ? submit?.form : null;
  const submitLabel = submit?.textContent;
  if (submit) submit.disabled = true;
  try {
    const result = change();
    if (typeof result === "string" && form) {
      dialog.querySelector(".form-error").textContent = result;
      return;
    }
    const changes = workspaceChanges(before, state);
    const changed = Object.keys(changes).length > 0;
    if (changed) {
      if (!canEdit()) throw Object.assign(new Error("Akun ini hanya bisa melihat data."), { status: 403 });
      const delta = { changes, revision };
      const full = { data: state, revision, compact: true };
      const useDelta = !workspaceNeedsFullSave &&
        JSON.stringify(full).length - JSON.stringify(delta).length >= minChangesSavings;
      const payload = await saveWorkspace(useDelta ? delta : full, formElement, submit);
      if (!payload) {
        state = before;
        location.hash = beforeHash;
        render();
        return;
      }
      revision = payload.revision;
      access = payload.role;
      workspaceNeedsFullSave = false;
    }
    const notice = pendingNotice;
    pendingNotice = null;
    if (form && typeof result !== "function" && dialog.open) dialog.close();
    if (form || changed) render();
    if (form && typeof result === "function") result();
    if (notice) flash(notice);
  } catch (error) {
    state = before;
    location.hash = beforeHash;
    pendingNotice = null;
    if (dialog.open) dialog.close();
    if ([401, 403, 409].includes(error.status)) await openWorkspace();
    render();
    flash(error.status === 409
      ? "Data terbaru dimuat. Perubahan kamu belum tersimpan. Buka ulang formulir untuk coba lagi."
      : "Perubahan belum terkonfirmasi. Muat ulang halaman sebelum mencoba lagi.");
  } finally {
    working = false;
    pendingNotice = null;
    if (submit) {
      submit.disabled = false;
      submit.textContent = submitLabel;
    }
  }
}

async function signOut(button) {
  if (working) return;
  working = button.disabled = true;
  try {
    await requestWorkspace("DELETE");
    showLogin("Kamu sudah keluar.");
  } catch {
    flash("Koneksi terputus. Coba keluar lagi.");
  } finally {
    working = button.disabled = false;
  }
}

async function loadProfile(form) {
  const status = form.querySelector("[role=status]");
  const fields = form.querySelector("fieldset");
  const submit = form.querySelector('[type="submit"]');
  const retry = form.querySelector('[type="button"]');
  retry.hidden = true;
  fields.disabled = true;
  status.textContent = "Memuat data kamu…";
  const fill = profile => {
    for (const input of fields.querySelectorAll("input")) input.value = profile[input.name] ?? "";
  };
  try {
    const { profile } = await requestWorkspace("GET", undefined, profilePath);
    if (!form.isConnected) return;
    fill(profile);
    fields.disabled = false;
    status.textContent = "";
  } catch {
    status.textContent = "Data kamu belum bisa dibuka.";
    retry.hidden = false;
    return;
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (working || submit.disabled || !form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    working = fields.disabled = true;
    status.textContent = "Menyimpan…";
    try {
      const { profile } = await requestWorkspace("PUT", data, profilePath);
      fill(profile);
      status.textContent = "Data kamu sudah tersimpan.";
    } catch (error) {
      status.textContent = error.status === 401 ? "Sesi habis. Masuk lagi untuk menyimpan." : "Belum tersimpan. Coba lagi.";
    } finally {
      working = fields.disabled = false;
    }
  };
}

function orgPage(isAdmin) {
  if (isAdmin) return heading("Konfirmasi Superadmin","") + card("Daftarkan organisasi",
    '<form class="account-profile" id="runtut-superadmin"><fieldset>' +
    field("Nama organisasi","org_name",'maxlength="120" required') +
    field("Nama PIC","person_name",'maxlength="100" required') +
    field("Email PIC","person_email",'type="email" maxlength="254" required') +
    '<button class="btn" type="submit">Buat workspace</button></fieldset><p class="meta" role="status"></p></form>') +
    (adminOnly ? '<button class="btn secondary" type="button" data-sign-out>Keluar</button>' : "");
  return heading("Konfirmasi Organisasi","") + '<div id="runtut-org-settings" aria-live="polite"><p>Memuat pengaturan…</p></div>';
}

function bindSuperadmin(form) {
  form.onsubmit = async event => {
    event.preventDefault();
    const status = form.querySelector("[role=status]");
    const input = Object.fromEntries(new FormData(form));
    const fieldset = form.querySelector("fieldset");
    fieldset.disabled = true;
    status.textContent = "Membuat workspace…";
    try {
      const result = await requestWorkspace("PUT", input, superadminPath);
      form.reset();
      status.textContent = "Workspace " + result.name + " dibuat. Kode organisasi " + result.code + ".";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      fieldset.disabled = false;
    }
  };
}

async function readOrganizationLogo(file) {
  if (!file?.size) return null;
  if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 130_000) {
    throw new Error("Gunakan PNG, JPG, atau WebP hingga 130 KB.");
  }
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Logo belum bisa dibaca."));
    reader.readAsDataURL(file);
  });
}

async function loadOrganization(container, result) {
  try {
    result ??= await requestWorkspace("GET", undefined, organizationPath);
    if (!container.isConnected) return;
    const { organization: org, members } = result;
    const image = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(org.logo)
      ? '<img class="org-logo" alt="Logo organisasi" src="'+esc(org.logo)+'">' : "";
    const current = dlist([["Nama organisasi",org.name],["Kode organisasi",org.code]]);
    const settings = '<form class="account-profile" id="org-details"><fieldset>'+
      area("Alamat","address",org.address).replace("<textarea ",'<textarea maxlength="500" ')+
      field("Telepon","phone",'maxlength="50" type="tel" value="'+esc(org.phone)+'"')+
      field("Logo","logo",'type="file" accept="image/png,image/jpeg,image/webp"')+
      (org.logo?'<label><input type="checkbox" name="remove_logo"> Hapus logo saat disimpan</label>':"")+
      '<button class="btn" type="submit">Simpan pengaturan</button></fieldset><p class="meta" role="status"></p></form>';
    const rows = members.map((m,index)=>[esc(m.name||"—"),esc(m.email),esc(m.job||"—"),esc(m.department||"—"),
      m.pic?"PIC":m.role==="editor"?"Editor":"Hanya lihat",
      '<button class="btn secondary" type="button" data-edit-org-member="'+index+'">Edit</button>']);
    const member = '<form class="account-profile" id="org-member"><fieldset>'+
      field("Email anggota","email",'type="email" required maxlength="254"')+
      field("Nama anggota","display_name",'maxlength="100"')+field("Jabatan","job_title",'maxlength="100"')+
      field("Departemen","directorate",'maxlength="100"')+
      inputSelect("Akses","role",[["viewer","Hanya lihat"],["editor","Editor"]])+
      '<button class="btn" type="submit">Simpan anggota</button><button class="btn secondary" type="reset">Kosongkan</button></fieldset><p class="meta" role="status"></p></form>';
    container.innerHTML = card("Profil organisasi",'<div class="pad">'+image+current+'</div>'+settings) +
      card("Anggota",table(["Nama","Email","Jabatan","Departemen","Akses","Aksi"],rows,"Belum ada anggota.",true)+member);
    const details = container.querySelector("#org-details");
    const roster = container.querySelector("#org-member");
    function bind(form, operation, prepare) {
      form.onsubmit = async event => {
        event.preventDefault();
        const status = form.querySelector("[role=status]");
        const data = new FormData(form);
        const fieldset = form.querySelector("fieldset");
        fieldset.disabled = true;
        status.textContent = "Menyimpan…";
        try {
          const payload = await prepare(data);
          const updated = await requestWorkspace("PUT", { operation, payload }, organizationPath);
          await loadOrganization(container, updated);
          if (container.isConnected) flash("Pengaturan organisasi tersimpan");
        } catch (error) {
          status.textContent = error.message;
        } finally {
          fieldset.disabled = false;
        }
      };
    }
    bind(details, "settings", async inputs => ({
      address: inputs.get("address").trim(), phone: inputs.get("phone").trim(),
      logo: await readOrganizationLogo(inputs.get("logo")) ?? (inputs.has("remove_logo") ? "" : org.logo),
    }));
    bind(roster, "member", async inputs => Object.fromEntries(inputs));
    container.querySelectorAll("[data-edit-org-member]").forEach(button => {
      button.onclick = () => {
        const m = members[Number(button.dataset.editOrgMember)];
        roster.elements.email.value = m.email;
        roster.elements.display_name.value = m.name;
        roster.elements.job_title.value = m.job;
        roster.elements.directorate.value = m.department;
        roster.elements.role.value = m.role;
        roster.elements.display_name.focus();
      };
    });
  } catch (error) {
    if (container.isConnected) container.textContent = error.message;
  }
}
