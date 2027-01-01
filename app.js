const STORAGE_KEY = "dompet_adit_elin_v3_clean";

const WALLETS = ["Tunai", "SeaBank", "BRI", "E-Wallet"];

const QUOTES = [
  "“Setiap langkah kecil yang kita jaga hari ini adalah bekal tenang untuk masa depan bersama.”",
  "“Pelan-pelan tapi terarah—dari wisuda, berkarya, sampai semua impian jadi nyata.”",
  "“Nggak harus langsung sempurna; disiplin mencatat sudah menang setengah jalan.”",
  "“Saling menguatkan di setiap fase, merapikan rezeki dengan penuh syukur.”"
];

let state = loadState();
let currentType = "expense";
let pendingExpense = null;

function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);
  return {
    initialBalances: { Tunai: 0, SeaBank: 0, BRI: 0, "E-Wallet": 0 },
    categories: [],
    transactions: [],
    goals: [],
    bills: []
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    alert("Memori perangkat hampir penuh! Hapus beberapa foto bukti lama atau download backup JSON.");
  }
}

function formatRp(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

function getWalletBalance(name) {
  let bal = Number(state.initialBalances[name] || 0);
  state.transactions.forEach((tx) => {
    const amt = Number(tx.amount);
    if (tx.type === "income" && tx.source === name) bal += amt;
    if (tx.type === "expense" && tx.source === name) bal -= amt;
    if (tx.type === "transfer") {
      if (tx.from === name) bal -= amt;
      if (tx.to === name) bal += amt;
    }
  });
  return bal;
}

function getCatSpent(catId) {
  return state.transactions
    .filter((tx) => tx.type === "expense" && tx.catId === catId)
    .reduce((sum, tx) => sum + Number(tx.amount), 0);
}

function compressImage(file) {
  return new Promise((resolve) => {
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_W = 720;
        const scale = img.width > MAX_W ? MAX_W / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.65));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function render() {
  document.getElementById("currentMonthLabel").textContent =
    new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  document.getElementById("dailyQuote").textContent =
    QUOTES[new Date().getDate() % QUOTES.length];

  const totalRealBalance = WALLETS.reduce((s, w) => s + getWalletBalance(w), 0);
  const incTx = state.transactions.filter((t) => t.type === "income");
  const expTx = state.transactions.filter((t) => t.type === "expense");
  const totalIncome = incTx.reduce((s, t) => s + Number(t.amount), 0);
  const totalSpent = expTx.reduce((s, t) => s + Number(t.amount), 0);
  const totalAllocated = state.categories.reduce((s, c) => s + Number(c.budget), 0);

  document.getElementById("sumRealBalance").textContent = formatRp(totalRealBalance);
  document.getElementById("sumIncome").textContent = formatRp(totalIncome);
  document.getElementById("sumIncomeCount").textContent = `${incTx.length} transaksi`;
  document.getElementById("sumSpent").textContent = formatRp(totalSpent);
  document.getElementById("sumSpentCount").textContent = `${expTx.length} transaksi`;
  document.getElementById("sumUnallocated").textContent = formatRp(totalIncome - totalAllocated);

  // Wallets quick & edit
  const wQuick = document.getElementById("walletGridQuick");
  const wEdit = document.getElementById("walletGridEdit");
  wQuick.innerHTML = "";
  wEdit.innerHTML = "";

  WALLETS.forEach((w) => {
    const bal = getWalletBalance(w);
    const qc = document.createElement("div");
    qc.className = "wallet-card";
    qc.innerHTML = `<div class="wallet-name">${w}</div><div class="wallet-bal">${formatRp(bal)}</div>`;
    wQuick.appendChild(qc);

    const ec = document.createElement("div");
    ec.className = "wallet-card";
    ec.innerHTML = `
      <div class="wallet-name">${w}</div>
      <div class="wallet-bal" style="margin-bottom:8px;">${formatRp(bal)}</div>
      <button class="btn-slate btn-sm" onclick="editInitialBalance('${w}')">Atur Saldo Awal</button>
    `;
    wEdit.appendChild(ec);
  });

  // Categories dropdown & list
  const txCat = document.getElementById("txCat");
  const filterCat = document.getElementById("filterCat");
  const prevFilterCat = filterCat.value;

  txCat.innerHTML = `<option value="">-- Otomatis deteksi keterangan --</option>`;
  filterCat.innerHTML = `<option value="ALL">Semua Pos</option>`;

  const quickPosList = document.getElementById("quickPosList");
  const fullPosList = document.getElementById("fullPosList");
  quickPosList.innerHTML = "";
  fullPosList.innerHTML = "";

  state.categories.forEach((cat) => {
    const spent = getCatSpent(cat.id);
    const rem = cat.budget - spent;
    const pct = cat.budget > 0 ? Math.min(100, Math.round((spent / cat.budget) * 100)) : 100;
    const barCls = rem < 0 ? "over" : pct >= 80 ? "warn" : "";

    const o1 = document.createElement("option");
    o1.value = cat.id;
    o1.textContent = `${cat.name} (Sisa ${formatRp(rem)})`;
    txCat.appendChild(o1);

    const o2 = document.createElement("option");
    o2.value = cat.id;
    o2.textContent = cat.name;
    filterCat.appendChild(o2);

    const inner = `
      <div class="pos-header">
        <span class="pos-title">${cat.name}</span>
        <strong style="font-size:13px;color:${rem < 0 ? "var(--danger)" : "var(--sage)"}">Sisa ${formatRp(rem)}</strong>
      </div>
      <div class="bar-wrap"><div class="bar ${barCls}" style="width:${pct}%"></div></div>
      <div class="pos-meta">
        <span>Terpakai: ${formatRp(spent)} (${pct}%)</span>
        <span>Jatah: ${formatRp(cat.budget)}</span>
      </div>
    `;

    const qd = document.createElement("div");
    qd.className = "pos-item";
    qd.innerHTML = inner;
    quickPosList.appendChild(qd);

    const fd = document.createElement("div");
    fd.className = "pos-item";
    fd.innerHTML = `
      ${inner}
      <div style="display:flex;gap:6px;margin-top:8px;">
        <button class="btn-slate btn-sm" onclick="editCategory('${cat.id}')">Edit Jatah</button>
        <button class="btn-danger btn-sm" onclick="deleteCategory('${cat.id}')">Hapus</button>
      </div>
    `;
    fullPosList.appendChild(fd);
  });

  filterCat.value = prevFilterCat || "ALL";
  renderGoals();
  renderBills();
  renderTransactions();
}

function renderGoals() {
  const wrap = document.getElementById("goalList");
  wrap.innerHTML = "";
  if (state.goals.length === 0) {
    wrap.innerHTML = `<p style="font-size:13px;color:var(--muted);">Belum ada target impian.</p>`;
    return;
  }
  state.goals.forEach((g) => {
    const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
    const div = document.createElement("div");
    div.className = "pos-item";
    div.innerHTML = `
      <div class="pos-header">
        <span class="pos-title">${g.name}</span>
        <strong style="font-size:13px;color:var(--rose-deep);">${pct}%</strong>
      </div>
      <div class="bar-wrap"><div class="bar" style="width:${pct}%;background:var(--rose);"></div></div>
      <div class="pos-meta">
        <span>Terkumpul: ${formatRp(g.saved)}</span>
        <span>Target: ${formatRp(g.target)}</span>
      </div>
      <div style="display:flex;gap:6px;margin-top:8px;">
        <button class="btn-primary btn-sm" onclick="addGoalSaving('${g.id}')">+ Tambah Tabungan</button>
        <button class="btn-danger btn-sm" onclick="deleteGoal('${g.id}')">Hapus</button>
      </div>
    `;
    wrap.appendChild(div);
  });
}

function renderBills() {
  const wrap = document.getElementById("billList");
  wrap.innerHTML = "";
  if (state.bills.length === 0) {
    wrap.innerHTML = `<p style="font-size:13px;color:var(--muted);">Belum ada tagihan rutin.</p>`;
    return;
  }
  state.bills.forEach((b) => {
    const div = document.createElement("div");
    div.className = "tx-item";
    div.innerHTML = `
      <div>
        <div style="font-weight:700;font-size:14px;">${b.name}</div>
        <div style="font-size:12px;color:var(--muted);">Jatuh tempo: ${b.due} &bull; ${formatRp(b.amount)}</div>
      </div>
      <button class="btn-danger btn-sm" onclick="deleteBill('${b.id}')">Hapus</button>
    `;
    wrap.appendChild(div);
  });
}

function renderTransactions() {
  const typeF = document.getElementById("filterType").value;
  const sourceF = document.getElementById("filterSource").value;
  const catF = document.getElementById("filterCat").value;
  const kw = document.getElementById("filterSearch").value.trim().toLowerCase();

  const wrap = document.getElementById("txList");
  wrap.innerHTML = "";

  const filtered = state.transactions
    .slice()
    .reverse()
    .filter((tx) => {
      if (typeF !== "ALL" && tx.type !== typeF) return false;
      if (sourceF !== "ALL") {
        if (tx.type === "transfer" && tx.from !== sourceF && tx.to !== sourceF) return false;
        if (tx.type !== "transfer" && tx.source !== sourceF) return false;
      }
      if (catF !== "ALL" && tx.catId !== catF) return false;
      if (kw && !tx.desc.toLowerCase().includes(kw)) return false;
      return true;
    });

  if (filtered.length === 0) {
    wrap.innerHTML = `<p style="font-size:13px;color:var(--muted);">Belum ada transaksi yang sesuai filter.</p>`;
    return;
  }

  filtered.forEach((tx) => {
    const badgeCls =
      tx.type === "transfer" ? "transfer" :
      tx.type === "income" ? "income" :
      tx.source === "SeaBank" ? "seabank" :
      tx.source === "BRI" ? "bri" : "";

    const sourceLabel = tx.type === "transfer" ? `${tx.from} → ${tx.to}` : tx.source;
    const sign = tx.type === "income" ? "+" : tx.type === "expense" ? "-" : "⇄";
    const amtColor = tx.type === "income" ? "var(--sage)" : tx.type === "expense" ? "var(--danger)" : "var(--slate)";
    const catInfo = tx.type === "expense" ? ` &bull; Pos: <strong>${tx.catName || "Lainnya"}</strong>` : "";

    const div = document.createElement("div");
    div.className = "tx-item";
    div.innerHTML = `
      <div style="flex:1;">
        <div style="font-weight:700;font-size:14px;">${tx.desc}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:2px;">
          ${tx.date} &bull; <span class="badge ${badgeCls}">${sourceLabel}</span>${catInfo}
        </div>
        <div style="font-weight:800;color:${amtColor};margin-top:4px;font-size:14px;">
          ${sign} ${formatRp(tx.amount)}
        </div>
      </div>
      ${tx.photo ? `<img src="${tx.photo}" class="thumb" alt="Bukti" onclick="openPhoto('${tx.id}')" />` : ""}
      <button class="btn-danger btn-sm" onclick="deleteTx('${tx.id}')">Hapus</button>
    `;
    wrap.appendChild(div);
  });
}

// Switch type (Expense / Income / Transfer)
document.querySelectorAll(".type-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".type-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentType = btn.dataset.type;

    const stdRow = document.getElementById("standardSourceRow");
    const trfRow = document.getElementById("transferRow");
    const catWrap = document.getElementById("catFieldWrap");
    const srcLabel = document.getElementById("sourceLabel");

    if (currentType === "transfer") {
      stdRow.classList.add("hidden");
      trfRow.classList.remove("hidden");
    } else {
      stdRow.classList.remove("hidden");
      trfRow.classList.add("hidden");
      if (currentType === "income") {
        catWrap.classList.add("hidden");
        srcLabel.textContent = "Masuk ke Rekening";
      } else {
        catWrap.classList.remove("hidden");
        srcLabel.textContent = "Sumber Dana / Rekening";
      }
    }
  });
});

// Save transaction
document.getElementById("saveTxBtn").addEventListener("click", async () => {
  const desc = document.getElementById("txDesc").value.trim();
  const amount = Number(document.getElementById("txAmount").value);
  const date = document.getElementById("txDate").value || todayISO();
  const photoFile = document.getElementById("txPhoto").files[0];

  if (!desc || amount <= 0) {
    alert("Isi keterangan dan nominal dengan benar.");
    return;
  }

  const photo = await compressImage(photoFile);

  if (currentType === "income") {
    const source = document.getElementById("txSource").value;
    state.transactions.push({ id: "tx-" + Date.now(), type: "income", desc, amount, date, source, photo });
    clearTxForm();
    saveState();
    render();
    return;
  }

  if (currentType === "transfer") {
    const from = document.getElementById("txFrom").value;
    const to = document.getElementById("txTo").value;
    if (from === to) return alert("Rekening asal dan tujuan tidak boleh sama.");
    state.transactions.push({ id: "tx-" + Date.now(), type: "transfer", desc, amount, date, from, to, photo });
    clearTxForm();
    saveState();
    render();
    return;
  }

  // Expense with auto-detect category
  const source = document.getElementById("txSource").value;
  const selectedCatId = document.getElementById("txCat").value;
  let targetCat = null;

  if (selectedCatId) {
    targetCat = state.categories.find((c) => c.id === selectedCatId);
  } else {
    const lower = desc.toLowerCase();
    targetCat = state.categories.find((c) => lower.includes(c.name.toLowerCase()));
  }

  if (!targetCat) {
    pendingExpense = { desc, amount, date, source, photo };
    openConfirmModal(desc, amount);
    return;
  }

  finalizeExpense({ desc, amount, date, source, photo }, targetCat);
});

function finalizeExpense(data, category) {
  const remAfter = category.budget - (getCatSpent(category.id) + data.amount);
  if (remAfter < 0) {
    if (!confirm(`Saldo pos "${category.name}" akan minus ${formatRp(Math.abs(remAfter))}. Tetap lanjutkan?`)) {
      return;
    }
  }
  state.transactions.push({
    id: "tx-" + Date.now(),
    type: "expense",
    desc: data.desc,
    amount: data.amount,
    date: data.date,
    source: data.source,
    catId: category.id,
    catName: category.name,
    photo: data.photo
  });
  pendingExpense = null;
  clearTxForm();
  saveState();
  render();
}

function clearTxForm() {
  document.getElementById("txDesc").value = "";
  document.getElementById("txAmount").value = "";
  document.getElementById("txCat").value = "";
  document.getElementById("txPhoto").value = "";
}

function openConfirmModal(desc, amount) {
  document.getElementById("modalPromptText").textContent =
    `"${desc}" (${formatRp(amount)}) belum cocok dengan pos mana pun. Pilih pos yang akan dikurangi:`;
  const choices = document.getElementById("modalChoices");
  choices.innerHTML = "";
  state.categories.forEach((cat) => {
    const rem = cat.budget - getCatSpent(cat.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-btn";
    btn.innerHTML = `<strong>${cat.name}</strong> <span style="float:right;color:var(--muted);">Sisa: ${formatRp(rem)}</span>`;
    btn.onclick = () => {
      document.getElementById("confirmModal").classList.add("hidden");
      finalizeExpense(pendingExpense, cat);
    };
    choices.appendChild(btn);
  });
  document.getElementById("confirmModal").classList.remove("hidden");
}

document.getElementById("modalCreateAndUseBtn").addEventListener("click", () => {
  const name = document.getElementById("modalNewCatName").value.trim();
  const budget = Number(document.getElementById("modalNewCatBudget").value);
  if (!name || budget <= 0) return alert("Isi nama pos baru dan jatahnya.");
  const newCat = { id: "cat-" + Date.now(), name, budget };
  state.categories.push(newCat);
  document.getElementById("modalNewCatName").value = "";
  document.getElementById("modalNewCatBudget").value = "";
  document.getElementById("confirmModal").classList.add("hidden");
  finalizeExpense(pendingExpense, newCat);
});

document.getElementById("modalCancelBtn").addEventListener("click", () => {
  pendingExpense = null;
  document.getElementById("confirmModal").classList.add("hidden");
});

// Category CRUD
document.getElementById("addCatBtn").addEventListener("click", () => {
  const name = document.getElementById("newCatName").value.trim();
  const budget = Number(document.getElementById("newCatBudget").value);
  if (!name || budget <= 0) return alert("Isi nama pos dan jatah dengan benar.");
  state.categories.push({ id: "cat-" + Date.now(), name, budget });
  document.getElementById("newCatName").value = "";
  document.getElementById("newCatBudget").value = "";
  saveState();
  render();
});

window.editCategory = (id) => {
  const cat = state.categories.find((c) => c.id === id);
  if (!cat) return;
  const val = prompt(`Ubah jatah bulanan untuk "${cat.name}":`, cat.budget);
  if (val !== null && Number(val) >= 0) {
    cat.budget = Number(val);
    saveState();
    render();
  }
};

window.deleteCategory = (id) => {
  if (!confirm("Hapus pos ini?")) return;
  state.categories = state.categories.filter((c) => c.id !== id);
  saveState();
  render();
};

document.getElementById("resetMonthBtn").addEventListener("click", () => {
  if (!confirm("Reset semua transaksi bulan ini untuk memulai bulan baru? (Pos & Target Impian tetap tersimpan)")) return;
  state.transactions = [];
  saveState();
  render();
});

// Goals & Bills
document.getElementById("addGoalBtn").addEventListener("click", () => {
  const name = document.getElementById("goalName").value.trim();
  const target = Number(document.getElementById("goalTarget").value);
  const saved = Number(document.getElementById("goalSaved").value || 0);
  if (!name || target <= 0) return alert("Isi nama target dan nominal target.");
  state.goals.push({ id: "goal-" + Date.now(), name, target, saved });
  document.getElementById("goalName").value = "";
  document.getElementById("goalTarget").value = "";
  document.getElementById("goalSaved").value = "0";
  saveState();
  render();
});

window.addGoalSaving = (id) => {
  const g = state.goals.find((x) => x.id === id);
  if (!g) return;
  const val = prompt(`Tambah tabungan ke "${g.name}" (Rp):`, 100000);
  if (val !== null && Number(val) > 0) {
    g.saved += Number(val);
    saveState();
    render();
  }
};

window.deleteGoal = (id) => {
  if (!confirm("Hapus target impian ini?")) return;
  state.goals = state.goals.filter((g) => g.id !== id);
  saveState();
  render();
};

document.getElementById("addBillBtn").addEventListener("click", () => {
  const name = document.getElementById("billName").value.trim();
  const amount = Number(document.getElementById("billAmount").value);
  const due = document.getElementById("billDue").value.trim() || "-";
  if (!name || amount <= 0) return alert("Isi nama tagihan dan nominal.");
  state.bills.push({ id: "bill-" + Date.now(), name, amount, due });
  document.getElementById("billName").value = "";
  document.getElementById("billAmount").value = "";
  document.getElementById("billDue").value = "";
  saveState();
  render();
});

window.deleteBill = (id) => {
  state.bills = state.bills.filter((b) => b.id !== id);
  saveState();
  render();
};

// Wallet initial balance
window.editInitialBalance = (name) => {
  const cur = state.initialBalances[name] || 0;
  const val = prompt(`Atur saldo awal untuk ${name} (Rp):`, cur);
  if (val !== null && !isNaN(Number(val))) {
    state.initialBalances[name] = Number(val);
    saveState();
    render();
  }
};

// Delete transaction
window.deleteTx = (id) => {
  if (!confirm("Hapus transaksi ini?")) return;
  state.transactions = state.transactions.filter((t) => t.id !== id);
  saveState();
  render();
};

// Photo preview
window.openPhoto = (txId) => {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx || !tx.photo) return;
  document.getElementById("photoModalImg").src = tx.photo;
  document.getElementById("photoModalCaption").textContent = `${tx.desc} - ${formatRp(tx.amount)} (${tx.date})`;
  document.getElementById("photoModal").classList.remove("hidden");
};

document.getElementById("heroPhoto").addEventListener("click", () => {
  document.getElementById("photoModalImg").src = "wisuda.jpg";
  document.getElementById("photoModalCaption").textContent = "Dompet Adit & Elin — Pelan-pelan, yang penting terarah.";
  document.getElementById("photoModal").classList.remove("hidden");
});

document.getElementById("closePhotoModalBtn").addEventListener("click", () => {
  document.getElementById("photoModal").classList.add("hidden");
});

// Tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.remove("hidden");
  });
});

// Filters
["filterType", "filterSource", "filterCat", "filterSearch"].forEach((id) => {
  document.getElementById(id).addEventListener("input", renderTransactions);
});

// Export CSV
document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const header = "Tanggal,Jenis,Keterangan,Nominal,Rekening/Sumber,Pos\n";
  const rows = state.transactions.map((t) => {
    const src = t.type === "transfer" ? `${t.from} -> ${t.to}` : t.source;
    return `${t.date},${t.type},"${t.desc.replace(/"/g, '""')}",${t.amount},"${src}","${t.catName || ""}"`;
  }).join("\n");
  const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `transaksi-dompet-adit-elin-${todayISO()}.csv`;
  a.click();
});

// Export & Import JSON Backup
document.getElementById("exportJsonBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `backup-dompet-adit-elin-${todayISO()}.json`;
  a.click();
});

document.getElementById("importInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (parsed.categories && parsed.transactions) {
        state = parsed;
        saveState();
        render();
        alert("Backup berhasil dipulihkan!");
      } else {
        alert("Format file backup tidak valid.");
      }
    } catch {
      alert("Gagal membaca file backup.");
    }
  };
  reader.readAsText(file);
});

// Init
document.getElementById("txDate").value = todayISO();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

render();
