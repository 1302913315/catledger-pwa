const STORAGE_KEY = "cat-ledger-pwa-state-v1";

const defaultState = {
  categories: [
    { id: "food", name: "餐饮", type: "expense", emoji: "🍰" },
    { id: "traffic", name: "交通", type: "expense", emoji: "🚕" },
    { id: "shopping", name: "购物", type: "expense", emoji: "🛍️" },
    { id: "home", name: "住房", type: "expense", emoji: "🏠" },
    { id: "fun", name: "娱乐", type: "expense", emoji: "🎮" },
    { id: "health", name: "医疗", type: "expense", emoji: "💊" },
    { id: "study", name: "学习", type: "expense", emoji: "📚" },
    { id: "salary", name: "工资", type: "income", emoji: "💰" },
    { id: "side", name: "兼职", type: "income", emoji: "💼" },
    { id: "invest", name: "理财", type: "income", emoji: "📈" }
  ],
  accounts: [
    { id: "cash", name: "现金" },
    { id: "bank", name: "银行卡" },
    { id: "wechat", name: "微信" },
    { id: "alipay", name: "支付宝" },
    { id: "credit", name: "信用卡" }
  ],
  budget: 5000,
  budgetEnabled: false,
  records: []
};

let state = loadState();
let currentView = "home";
let activeFilter = "all";

const view = document.querySelector("#view");
const dialog = document.querySelector("#entryDialog");
const form = document.querySelector("#entryForm");
const csvInput = document.querySelector("#csvInput");

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? { ...structuredClone(defaultState), ...saved } : structuredClone(defaultState);
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function yuan(value) {
  return Number(value || 0).toLocaleString("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function monthKey(date = new Date()) {
  return new Date(date).toISOString().slice(0, 7);
}

function monthRecords() {
  const key = monthKey();
  return state.records.filter((record) => record.date.startsWith(key));
}

function totals(records = monthRecords()) {
  return records.reduce(
    (sum, record) => {
      if (record.type === "income") sum.income += record.amount;
      if (record.type === "expense" && !record.reimbursed) sum.expense += record.amount;
      return sum;
    },
    { income: 0, expense: 0 }
  );
}

function categoryById(id) {
  return state.categories.find((category) => category.id === id) || state.categories[0];
}

function accountById(id) {
  return state.accounts.find((account) => account.id === id) || state.accounts[0];
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function render() {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.view === currentView);
  });

  if (currentView === "home") renderHome();
  if (currentView === "records") renderRecords();
  if (currentView === "stats") renderStats();
  if (currentView === "tools") renderTools();
}

function renderHome() {
  const total = totals();
  const balance = total.income - total.expense;
  const progress = state.budgetEnabled && state.budget > 0 ? Math.min(100, (total.expense / state.budget) * 100) : 0;
  const recent = [...state.records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  view.innerHTML = `
    <section class="card hero-card">
      <div class="label">本月结余</div>
      <div class="amount ${balance >= 0 ? "positive" : "negative"}">${yuan(balance)}</div>
      <p class="muted">收入 ${yuan(total.income)} · 支出 ${yuan(total.expense)}</p>
    </section>

    <section class="grid" style="margin-top:12px">
      <div class="card">
        <div class="label">本月收入</div>
        <div class="amount positive">${yuan(total.income)}</div>
      </div>
      <div class="card">
        <div class="label">本月支出</div>
        <div class="amount negative">${yuan(total.expense)}</div>
      </div>
    </section>

    <section class="card" style="margin-top:12px">
      <div class="row" style="justify-content:space-between">
        <div>
          <h3>预算进度</h3>
          <p class="muted">${state.budgetEnabled ? `${yuan(total.expense)} / ${yuan(state.budget)}` : "预算暂未开启"}</p>
        </div>
        <button class="ghost" id="budgetBtn" type="button">设置</button>
      </div>
      <div class="progress" style="margin-top:14px"><span style="--value:${progress}%"></span></div>
    </section>

    <div class="section-head">
      <h2>最近明细</h2>
      <button class="primary" id="addBtn" type="button">记一笔</button>
    </div>

    <section class="stack">
      ${recent.length ? recent.map(recordTemplate).join("") : emptyTemplate("还没有账单", "先记录第一笔吧。")}
    </section>
  `;

  document.querySelector("#addBtn").addEventListener("click", openEntryDialog);
  document.querySelector("#budgetBtn").addEventListener("click", setBudget);
}

function renderRecords() {
  const records = [...state.records]
    .filter((record) => activeFilter === "all" || record.type === activeFilter)
    .sort((a, b) => b.date.localeCompare(a.date));

  view.innerHTML = `
    <div class="chips">
      ${[
        ["all", "全部"],
        ["expense", "支出"],
        ["income", "收入"],
        ["transfer", "转账"]
      ]
        .map(([value, label]) => `<button class="pill ${activeFilter === value ? "active" : ""}" data-filter="${value}" type="button">${label}</button>`)
        .join("")}
    </div>

    <div class="section-head">
      <h2>账单明细</h2>
      <button class="primary" id="addBtn" type="button">记一笔</button>
    </div>

    <section class="stack">
      ${records.length ? records.map(recordTemplate).join("") : emptyTemplate("没有账单", "换个筛选或添加一笔。")}
    </section>
  `;

  document.querySelector("#addBtn").addEventListener("click", openEntryDialog);
  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      render();
    });
  });
  document.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => deleteRecord(button.dataset.delete));
  });
}

function renderStats() {
  const total = totals();
  const byCategory = state.categories
    .filter((category) => category.type === "expense")
    .map((category) => ({
      ...category,
      amount: monthRecords()
        .filter((record) => record.type === "expense" && record.category === category.id && !record.reimbursed)
        .reduce((sum, record) => sum + record.amount, 0)
    }))
    .filter((category) => category.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const max = Math.max(...byCategory.map((item) => item.amount), 1);

  view.innerHTML = `
    <section class="grid">
      <div class="card"><div class="label">本月收入</div><div class="amount positive">${yuan(total.income)}</div></div>
      <div class="card"><div class="label">本月支出</div><div class="amount negative">${yuan(total.expense)}</div></div>
    </section>

    <div class="section-head"><h2>分类排行</h2></div>
    <section class="card bar-chart">
      ${
        byCategory.length
          ? byCategory
              .map(
                (item) => `
                  <div class="bar-line">
                    <span>${item.emoji} ${escapeHtml(item.name)}</span>
                    <span class="bar-track"><span class="bar-fill" style="--value:${(item.amount / max) * 100}%"></span></span>
                    <strong>${yuan(item.amount)}</strong>
                  </div>
                `
              )
              .join("")
          : `<p class="muted">记录几笔支出后，这里会出现排行。</p>`
      }
    </section>

    <div class="section-head"><h2>账户</h2></div>
    <section class="stack">
      ${state.accounts
        .map((account) => {
          const balance = state.records.reduce((sum, record) => {
            if (record.account !== account.id) return sum;
            if (record.type === "income") return sum + record.amount;
            if (record.type === "expense") return sum - record.amount;
            return sum;
          }, 0);
          return `<div class="card row" style="justify-content:space-between"><strong>${escapeHtml(account.name)}</strong><span>${yuan(balance)}</span></div>`;
        })
        .join("")}
    </section>
  `;
}

function renderTools() {
  view.innerHTML = `
    <section class="card install-card">
      <h2>装到 iPhone 主屏幕</h2>
      <p class="muted" style="margin-top:8px">用 Safari 打开这个网页，点分享按钮，再点“添加到主屏幕”。以后桌面上就会出现猫猫记账图标。</p>
    </section>

    <div class="section-head"><h2>导入导出</h2></div>
    <section class="grid">
      <button class="card" id="importBtn" type="button"><strong>导入 CSV</strong><p class="muted">日期,类型,金额,分类,账户,备注,标签</p></button>
      <button class="card" id="exportBtn" type="button"><strong>导出 CSV</strong><p class="muted">保存到文件或发给自己</p></button>
      <button class="card" id="backupBtn" type="button"><strong>备份 JSON</strong><p class="muted">完整保存当前数据</p></button>
      <button class="card danger" id="resetBtn" type="button"><strong>清空数据</strong><p>谨慎使用</p></button>
    </section>

    <div class="section-head"><h2>小票附件</h2></div>
    <section class="card">
      <p class="muted">PWA 版本不依赖原生 OCR。你可以先拍照保存小票，再手动记录金额；后续若部署到支持浏览器 OCR 的环境，可以继续增强。</p>
    </section>
  `;

  document.querySelector("#importBtn").addEventListener("click", () => csvInput.click());
  document.querySelector("#exportBtn").addEventListener("click", exportCSV);
  document.querySelector("#backupBtn").addEventListener("click", exportBackup);
  document.querySelector("#resetBtn").addEventListener("click", resetData);
}

function recordTemplate(record) {
  const category = categoryById(record.category);
  const account = accountById(record.account);
  const sign = record.type === "income" ? "+" : record.type === "expense" ? "-" : "";
  const color = record.type === "income" ? "positive" : record.type === "expense" ? "negative" : "muted";

  return `
    <article class="card row record-row">
      <div class="icon-badge">${category?.emoji || "💗"}</div>
      <div class="record-main">
        <div class="record-title">${escapeHtml(record.type === "transfer" ? "转账" : category.name)}</div>
        <div class="record-sub">${record.date} · ${escapeHtml(account.name)}${record.note ? ` · ${escapeHtml(record.note)}` : ""}</div>
      </div>
      <div class="record-amount ${color}">${sign}${yuan(record.amount)}</div>
      ${currentView === "records" ? `<button class="icon-button" data-delete="${record.id}" type="button">×</button>` : ""}
    </article>
  `;
}

function emptyTemplate(title, message) {
  return `<div class="card empty"><h3>${title}</h3><p class="muted" style="margin-top:8px">${message}</p></div>`;
}

function openEntryDialog() {
  fillEntryOptions();
  form.reset();
  form.elements.date.value = today();
  form.elements.type.value = "expense";
  syncCategoryOptions();
  dialog.showModal();
}

function fillEntryOptions() {
  const account = form.elements.account;
  account.innerHTML = state.accounts.map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("");
  syncCategoryOptions();
}

function syncCategoryOptions() {
  const type = form.elements.type.value;
  const category = form.elements.category;
  const options = state.categories.filter((item) => item.type === (type === "income" ? "income" : "expense"));
  category.disabled = type === "transfer";
  category.innerHTML = options.map((item) => `<option value="${item.id}">${item.emoji} ${escapeHtml(item.name)}</option>`).join("");
}

function saveEntry() {
  const data = new FormData(form);
  const amount = Number(data.get("amount"));
  if (!amount || amount <= 0) {
    alert("请输入有效金额");
    return false;
  }

  state.records.push({
    id: crypto.randomUUID(),
    type: data.get("type"),
    amount,
    category: data.get("category") || "food",
    account: data.get("account"),
    date: data.get("date") || today(),
    note: String(data.get("note") || "").trim(),
    tags: String(data.get("tags") || "").trim(),
    reimbursed: data.get("reimbursed") === "on",
    createdAt: new Date().toISOString()
  });
  saveState();
  render();
  return true;
}

function deleteRecord(id) {
  if (!confirm("删除这笔账单？")) return;
  state.records = state.records.filter((record) => record.id !== id);
  saveState();
  render();
}

function setBudget() {
  const value = prompt("设置本月总预算，输入 0 可关闭预算", state.budgetEnabled ? state.budget : 0);
  if (value === null) return;
  const amount = Number(value);
  state.budget = Math.max(0, amount || 0);
  state.budgetEnabled = state.budget > 0;
  saveState();
  render();
}

function exportCSV() {
  const header = "日期,类型,金额,分类,账户,备注,标签";
  const rows = state.records.map((record) =>
    [
      record.date,
      record.type === "income" ? "收入" : record.type === "expense" ? "支出" : "转账",
      record.amount,
      categoryById(record.category).name,
      accountById(record.account).name,
      record.note,
      record.tags
    ]
      .map(csvCell)
      .join(",")
  );
  downloadText(`cat-ledger-${monthKey()}.csv`, [header, ...rows].join("\n"));
}

function exportBackup() {
  downloadText("cat-ledger-backup.json", JSON.stringify(state, null, 2));
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importCSVText(text) {
  const rows = text.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);
  const dataRows = rows[0]?.includes("金额") ? rows.slice(1) : rows;
  let count = 0;

  dataRows.forEach((row) => {
    const cols = row.split(",").map((item) => item.trim());
    if (cols.length < 4) return;
    const [date, typeText, amountText, categoryText, accountText = "现金", note = "", tags = ""] = cols;
    const type = typeText.includes("收") ? "income" : typeText.includes("转") ? "transfer" : "expense";
    const amount = Number(amountText.replace(/[¥￥]/g, ""));
    const category = state.categories.find((item) => item.name === categoryText && item.type === (type === "income" ? "income" : "expense"));
    const account = state.accounts.find((item) => item.name === accountText) || state.accounts[0];
    if (!amount || !account) return;
    state.records.push({
      id: crypto.randomUUID(),
      type,
      amount,
      category: category?.id || (type === "income" ? "salary" : "food"),
      account: account.id,
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today(),
      note,
      tags,
      reimbursed: false,
      createdAt: new Date().toISOString()
    });
    count += 1;
  });

  saveState();
  alert(`已导入 ${count} 条记录`);
  render();
}

function resetData() {
  if (!confirm("确定清空所有本地数据？")) return;
  state = structuredClone(defaultState);
  saveState();
  render();
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    currentView = tab.dataset.view;
    render();
  });
});

form.elements.type.addEventListener("change", syncCategoryOptions);
form.addEventListener("submit", (event) => {
  if (event.submitter?.id !== "saveEntry") return;
  event.preventDefault();
  if (saveEntry()) dialog.close();
});

csvInput.addEventListener("change", async () => {
  const file = csvInput.files?.[0];
  if (!file) return;
  importCSVText(await file.text());
  csvInput.value = "";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js");
  });
}

render();
