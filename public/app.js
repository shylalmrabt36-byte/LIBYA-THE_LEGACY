const $ = selector => document.querySelector(selector);
const openModal = selector => $(selector).classList.add("open");
const closeModals = () => document.querySelectorAll(".modal").forEach(modal => modal.classList.remove("open"));

document.querySelectorAll("[data-close]").forEach(element => element.addEventListener("click", closeModals));
document.addEventListener("keydown", event => { if (event.key === "Escape") closeModals(); });

function showDetail(tag, title, img, body, meta = "") {
  $("#detailTag").textContent = tag;
  $("#detailTitle").textContent = title;
  $("#detailImg").src = img;
  $("#detailImg").alt = title;
  $("#detailBody").textContent = body;
  $("#detailMeta").textContent = meta;
  $("#detailMeta").hidden = !meta;
  openModal("#detailModal");
}

function cardTemplate(item, type, index) {
  const description = type === "city" ? item.summary : type === "ruler" ? item.reign : item.role;
  const tag = type === "city" ? item.region : type === "ruler" ? item.title : item.dates;
  return `<article class="card">
    <img src="${item.img}" alt="${item.name}" loading="lazy" onerror="this.style.display='none'">
    <div class="card-body">
      <span class="card-tag">${tag}</span>
      <h3>${item.name}</h3>
      <p>${description}</p>
      <button class="card-btn" data-type="${type}" data-index="${index}">اقرأ المزيد ←</button>
    </div>
  </article>`;
}

function renderCities(query = "") {
  const normalized = query.trim().toLocaleLowerCase();
  const cities = window.LIBYA_DATA.cities.filter(city =>
    !normalized || `${city.name} ${city.region}`.toLocaleLowerCase().includes(normalized)
  );
  $("#citiesGrid").innerHTML = cities.length
    ? cities.map(city => cardTemplate(city, "city", window.LIBYA_DATA.cities.indexOf(city))).join("")
    : '<p class="muted">لا توجد نتائج مطابقة.</p>';
}
function renderRulers() {
  $("#rulersGrid").innerHTML = window.LIBYA_DATA.rulers.map((item, index) => cardTemplate(item, "ruler", index)).join("");
}
function renderFigures() {
  $("#figuresGrid").innerHTML = window.LIBYA_DATA.figures.map((item, index) => cardTemplate(item, "figure", index)).join("");
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-type]");
  if (!button) return;
  const index = Number(button.dataset.index);
  const type = button.dataset.type;
  const item = type === "city" ? window.LIBYA_DATA.cities[index]
    : type === "ruler" ? window.LIBYA_DATA.rulers[index]
    : window.LIBYA_DATA.figures[index];
  if (!item) return;
  const meta = type === "city" ? `الحقبة: ${item.era}`
    : type === "ruler" ? `الميلاد: ${item.birth} | الوفاة: ${item.death} | الحكم: ${item.reign}`
    : `الفترة: ${item.dates}`;
  showDetail(type === "city" ? item.region : type === "ruler" ? item.title : item.role,
    item.name, item.img, type === "city" ? item.details : item.bio, meta);
});

$("#citySearch").addEventListener("input", event => renderCities(event.target.value));
renderCities();
renderRulers();
renderFigures();

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "حدث خطأ غير متوقع");
  return data;
}

let currentUser = null;
let isRegisterMode = false;

async function checkMe() {
  try {
    const result = await api("/api/me");
    currentUser = result.user;
    $("#loginOpen").textContent = currentUser
      ? (currentUser.role === "admin" ? "لوحة المدير ↗" : "حسابي / خروج")
      : "دخول الأعضاء ↗";
  } catch {
    currentUser = null;
  }
}

$("#loginOpen").addEventListener("click", async () => {
  if (currentUser?.role === "admin") {
    openModal("#adminModal");
    await loadMessages();
  } else if (currentUser) {
    if (confirm("تسجيل الخروج؟")) {
      await api("/api/logout", { method: "POST" });
      await checkMe();
    }
  } else {
    $("#authStatus").textContent = "";
    openModal("#authModal");
  }
});

$("#switchAuth").addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  $("#authTitle").textContent = isRegisterMode ? "إنشاء حساب جديد" : "تسجيل الدخول";
  $("#authSubmit").textContent = isRegisterMode ? "إنشاء الحساب" : "دخول";
  $("#authStatus").textContent = "";
});

$("#authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form).entries());
  $("#authStatus").textContent = "جارٍ التنفيذ...";
  try {
    const result = await api(isRegisterMode ? "/api/register" : "/api/login", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    currentUser = result.user;
    closeModals();
    form.reset();
    await checkMe();
    if (currentUser?.role === "admin") {
      openModal("#adminModal");
      await loadMessages();
    }
  } catch (error) {
    $("#authStatus").textContent = error.message;
  }
});

$("#logoutBtn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    currentUser = null;
    closeModals();
    await checkMe();
  } catch (error) {
    $("#adminStatus").textContent = error.message;
  }
});

async function loadMessages() {
  $("#adminMessages").textContent = "جارٍ تحميل الرسائل...";
  try {
    const result = await api("/api/admin/messages");
    if (!result.messages.length) {
      $("#adminMessages").textContent = "لا توجد رسائل حالياً.";
      return;
    }
    $("#adminMessages").innerHTML = result.messages.map(message => `
      <article class="msg-item">
        <b>${escapeHtml(message.name)}</b> (${escapeHtml(message.email)})
        <small class="muted">${escapeHtml(message.created_at)}</small>
        <button data-delete="${message.id}" class="card-btn">حذف</button>
        <p>${escapeHtml(message.message)}</p>
      </article>`).join("");
  } catch (error) {
    $("#adminMessages").textContent = error.message;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

$("#adminMessages").addEventListener("click", async event => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  if (!confirm("هل تريد حذف هذه الرسالة؟")) return;
  try {
    await api(`/api/admin/messages/${encodeURIComponent(button.dataset.delete)}`, { method: "DELETE" });
    await loadMessages();
  } catch (error) {
    $("#adminStatus").textContent = error.message;
  }
});

$("#contactForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form).entries());
  $("#contactStatus").textContent = "جارٍ إرسال الرسالة...";
  try {
    await api("/api/contact", { method: "POST", body: JSON.stringify(payload) });
    $("#contactStatus").textContent = "تم إرسال رسالتك بنجاح.";
    form.reset();
  } catch (error) {
    $("#contactStatus").textContent = error.message;
  }
});

checkMe();
