/**
 * All World League — Standalone Unified Multi-Gateway Digital Wallet & First-Party Payment Ledger
 * Vanilla JS + Firebase v11 Modular SDK
 *
 * Features:
 * - Mandatory Pre-Payment Capture (Sender Name, Contact, Country, Purpose) logged immediately to
 *   Firestore `payment_logs/{AWL-2026-XXXX}` with status "Initiated" + IP/Device audit BEFORE any gateway redirect.
 * - Post-Payment Confirmation & Reference/TID Capture (+ auto-capture of gateway return URL query params)
 *   updating status to "Submitted by Sender" immediately, independent of bank delays.
 * - Admin Master Payment Ledger showing ALL payment_logs (Initiated, Submitted by Sender, Verified, Rejected)
 *   with 1-click atomic "Verify & Credit Wallet" and Printable Official "Bank Proof Invoice" Certificate.
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  increment,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';

const FIREBASE_CONFIG = {
  projectId: 'gen-lang-client-0657637047',
  appId: '1:576035402107:web:4d9edde0e17f348a074dde',
  apiKey: 'AIzaSyBg5HBOe-R31Mh_VKNtFdBt5vvwKe5eQUo',
  authDomain: 'gen-lang-client-0657637047.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-allworldleagueof-d1ad17ac-0cd9-4794-822d-ccd82664f14b',
  storageBucket: 'gen-lang-client-0657637047.firebasestorage.app',
  messagingSenderId: '576035402107',
};

const PRIMARY_ADMIN_EMAIL = 'mnadeemking@icloud.com';

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// ----------------- APPLICATION STATE ----------------- //
const state = {
  user: null,
  isAdmin: false,
  lang: 'en',
  currency: 'USD',
  wallet: null,
  allPaymentLogs: [],
  logFilter: 'ALL',
  logSearch: '',
  config: {
    usdToPkrRate: 278.5,
    lemonSqueezyCheckoutUrl: '',
    safepayCheckoutUrl: '',
    payoneerEmail: 'mnadeemking@icloud.com',
    ublAccountTitle: 'Muhammad Nadeem Faisal',
    ublIban: 'PK00UNIL0109000000000000',
    jazzcashNumber: '0333-3629484',
    easypaisaNumber: '0333-3629484',
    sadapayNumber: '0333-3629484',
    nayapayNumber: '0333-3629484',
    upaisaNumber: '0333-3629484',
    usdtTrc20Address: '',
  },
  unsubscribers: [],
};

// ----------------- I18N ----------------- //
const I18N = {
  en: {
    brandTitle: 'ALL WORLD LEAGUE — UNIFIED WALLET & TREASURY',
    brandSub: 'Multi-Gateway Payments & Independent First-Party Bank Proof Ledger',
    signIn: 'Sign in with Google',
    signOut: 'Sign Out',
    myWalletTab: 'My Wallet & Deposit',
    adminMasterTab: 'Admin Master Ledger & Bank Proof',
    availableBalance: 'Available Wallet Balance',
    addFundsBtn: '+ Add Funds / Support',
    withdrawFundsBtn: 'Withdraw / Payout',
    step1Title: 'Step 1 (Mandatory): Sender Identification — Logged Before Gateway Redirect',
  },
  ur: {
    brandTitle: 'آل ورلڈ لیگ — یونیفائیڈ والٹ و ٹریژری',
    brandSub: 'ملٹی گیٹ وے پیمنٹس اور فرسٹ پارٹی بینک پروف لیجر',
    signIn: 'گوگل سے لاگ اِن کریں',
    signOut: 'لاگ آؤٹ',
    myWalletTab: 'میرا والٹ اور ادائیگی',
    adminMasterTab: 'ایڈمن ماسٹر لیجر و بینک پروف',
    availableBalance: 'دستیاب والٹ بیلنس',
    addFundsBtn: '+ رقم جمع / سپورٹ کریں',
    withdrawFundsBtn: 'رقم نکالیں (Withdraw)',
    step1Title: 'مرحلہ 1 (لازمی): بھیجنے والے کی تفصیل — ادائیگی سے پہلے ریکارڈ',
  },
};

const $ = (id) => document.getElementById(id);

function showToast(message, type = 'success') {
  const el = $('toast-banner');
  el.textContent = message;
  el.className = `toast ${type}`;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 6000);
}

function formatMoney(amountUsd) {
  const num = Number(amountUsd || 0);
  if (state.currency === 'PKR') {
    return `Rs. ${Math.round(num * state.config.usdToPkrRate).toLocaleString('en-PK')}`;
  }
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAltMoney(amountUsd) {
  const num = Number(amountUsd || 0);
  if (state.currency === 'PKR') {
    return `≈ $${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
  }
  return `≈ Rs. ${Math.round(num * state.config.usdToPkrRate).toLocaleString('en-PK')} PKR`;
}

function formatDate(ts) {
  if (!ts) return 'Just now';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
    return d.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

function isSafeHttpsUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function generateOfficialInvoiceId() {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `AWL-${year}-${code}${String(Date.now()).slice(-3)}`;
}

function getLogBadgeClass(status) {
  if (status === 'Verified') return 'badge-verified';
  if (status === 'Submitted by Sender') return 'badge-submitted';
  if (status === 'Rejected') return 'badge-rejected';
  return 'badge-initiated';
}

function applyTranslations() {
  const dict = I18N[state.lang] || I18N.en;
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ur' ? 'rtl' : 'ltr';
  $('btn-lang-toggle').textContent = state.lang === 'ur' ? 'English' : 'اردو';
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (dict[key]) node.textContent = dict[key];
  });
  renderBalance();
}

function renderBalance() {
  const w = state.wallet || {
    walletBalanceUsd: 0,
    pendingWithdrawalUsd: 0,
    totalDepositedUsd: 0,
    totalWithdrawnUsd: 0,
  };
  $('display-balance').textContent = formatMoney(w.walletBalanceUsd);
  $('display-balance-alt').textContent = formatAltMoney(w.walletBalanceUsd);
  $('stat-pending').textContent = formatMoney(w.pendingWithdrawalUsd);
  $('stat-deposited').textContent = formatMoney(w.totalDepositedUsd);
  $('stat-withdrawn').textContent = formatMoney(w.totalWithdrawnUsd);
  $('stat-rate').textContent = `1 USD = ${state.config.usdToPkrRate} PKR`;
}

// ----------------- BANK PROOF PRINTABLE CERTIFICATE ----------------- //
function openBankProofModal(log) {
  $('bp-modal-title').textContent = `Official Bank Proof Invoice · ${log.invoiceId}`;
  $('bp-invoice-id').textContent = log.invoiceId;
  $('bp-status').textContent = `Ledger Status: ${log.status}`;
  $('bp-f-invoice').textContent = log.invoiceId;
  $('bp-f-name').textContent = log.senderName || '-';
  $('bp-f-contact').textContent = log.senderContact || '-';
  $('bp-f-country').textContent = log.senderCountry || '-';
  $('bp-f-purpose').textContent = log.purposeNote || '-';
  $('bp-f-beneficiary').textContent = `All World League — ${state.config.ublAccountTitle} (UBL: ${state.config.ublIban} | Payoneer: ${state.config.payoneerEmail})`;
  $('bp-f-method').textContent = `${log.method} (${log.category})`;
  $('bp-f-amount').textContent = `$${Number(log.amountUsd || 0).toFixed(2)} USD / Rs. ${Math.round(Number(log.amountPkr || 0)).toLocaleString('en-PK')} PKR (Rate: ${log.exchangeRate || state.config.usdToPkrRate})`;
  $('bp-f-ref').textContent = log.senderReference || 'Pending Gateway / Bank Reference';
  $('bp-f-created').textContent = formatDate(log.createdAt);
  $('bp-f-submitted').textContent = log.submittedAt ? formatDate(log.submittedAt) : 'Not yet submitted by sender';
  $('bp-f-audit').textContent = `IP: ${log.clientIp || 'N/A'} · Device: ${log.deviceInfo || 'N/A'} · UID: ${log.userId}`;
  $('bp-generated-at').textContent = `Generated: ${new Date().toUTCString()}`;
  $('bank-proof-modal').classList.remove('hidden');
}

// ----------------- FIRST-PARTY PRE-PAYMENT CAPTURE ----------------- //
function validatePrePaymentSender() {
  const name = $('sender-name').value.trim();
  const contact = $('sender-contact').value.trim();
  const country = $('sender-country').value.trim();
  const purpose = $('sender-purpose').value.trim();
  if (name.length < 2) {
    showToast('Please enter Sender Full Name in Step 1 first.', 'error');
    return null;
  }
  if (contact.length < 4) {
    showToast('Please enter Sender Email or Phone in Step 1 first.', 'error');
    return null;
  }
  if (country.length < 2) {
    showToast('Please select Country in Step 1 first.', 'error');
    return null;
  }
  if (purpose.length < 2) {
    showToast('Please enter Purpose / Note in Step 1 first.', 'error');
    return null;
  }
  return { name, contact, country, purpose };
}

async function fetchClientMeta() {
  try {
    const res = await fetch('/api/wallet/client-meta');
    if (res.ok) {
      const data = await res.json();
      return {
        clientIp: String(data.clientIp || 'unknown').slice(0, 64),
        deviceInfo: String(data.deviceInfo || navigator.userAgent || 'Browser').slice(0, 240),
      };
    }
  } catch {}
  return {
    clientIp: 'captured-client-side',
    deviceInfo: String(navigator.userAgent || 'Browser').slice(0, 240),
  };
}

async function createPrePaymentLog({ category, method, amountUsd, amountPkr, currency }) {
  if (!state.user) throw new Error('Please sign in first.');
  const sender = validatePrePaymentSender();
  if (!sender) throw new Error('Sender details required in Step 1.');

  const invoiceId = generateOfficialInvoiceId();
  const meta = await fetchClientMeta();

  await setDoc(doc(db, 'payment_logs', invoiceId), {
    invoiceId,
    userId: state.user.uid,
    senderName: sender.name.slice(0, 120),
    senderContact: sender.contact.slice(0, 140),
    senderCountry: sender.country.slice(0, 80),
    purposeNote: sender.purpose.slice(0, 500),
    category,
    method: method.slice(0, 60),
    amountUsd: Number(amountUsd.toFixed(2)),
    amountPkr: Number(amountPkr.toFixed(2)),
    exchangeRate: state.config.usdToPkrRate,
    currency,
    status: 'Initiated',
    clientIp: meta.clientIp,
    deviceInfo: meta.deviceInfo,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  $('confirm-invoice-id').value = invoiceId;
  return invoiceId;
}

// ----------------- RENDERERS (SAFE DOM ONLY) ----------------- //
function renderLocalAccounts() {
  const grid = $('local-accounts-grid');
  grid.textContent = '';

  const accounts = [
    { label: 'UBL Bank / Raast IBAN', title: state.config.ublAccountTitle, num: state.config.ublIban },
    { label: 'JazzCash', title: state.config.ublAccountTitle, num: state.config.jazzcashNumber },
    { label: 'EasyPaisa', title: state.config.ublAccountTitle, num: state.config.easypaisaNumber },
    { label: 'SadaPay', title: state.config.ublAccountTitle, num: state.config.sadapayNumber },
    { label: 'NayaPay', title: state.config.ublAccountTitle, num: state.config.nayapayNumber },
    { label: 'UPaisa', title: state.config.ublAccountTitle, num: state.config.upaisaNumber },
  ].filter((a) => a.num && a.num.trim().length > 0);

  accounts.forEach((acc) => {
    const tile = document.createElement('div');
    tile.className = 'account-tile';

    const strong = document.createElement('strong');
    strong.textContent = acc.label;

    const titleSpan = document.createElement('div');
    titleSpan.className = 'helper-text';
    titleSpan.textContent = acc.title || 'Muhammad Nadeem Faisal';

    const numEl = document.createElement('div');
    numEl.className = 'acct-num';
    numEl.textContent = acc.num;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-outline btn-sm';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(acc.num);
      showToast(`${acc.label} copied to clipboard!`);
    });

    tile.append(strong, titleSpan, numEl, copyBtn);
    grid.appendChild(tile);
  });
}

function renderUserInvoices(rows) {
  const tbody = $('user-invoices-body');
  tbody.textContent = '';

  const chipsWrap = $('open-invoices-chips');
  chipsWrap.textContent = '';
  const openLogs = rows.filter((r) => r.status === 'Initiated');
  openLogs.forEach((inv) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip-amount';
    chip.textContent = `${inv.invoiceId} (${formatMoney(inv.amountUsd)})`;
    chip.addEventListener('click', () => {
      $('confirm-invoice-id').value = inv.invoiceId;
    });
    chipsWrap.appendChild(chip);
  });

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'empty-cell';
    td.textContent = 'No official payment invoices logged yet.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  rows.forEach((log) => {
    const tr = document.createElement('tr');

    const tdInv = document.createElement('td');
    const invCode = document.createElement('code');
    invCode.textContent = log.invoiceId;
    tdInv.appendChild(invCode);

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(log.createdAt);

    const tdMethod = document.createElement('td');
    tdMethod.textContent = log.method;

    const tdRef = document.createElement('td');
    tdRef.textContent = log.senderReference || '—';

    const tdAmt = document.createElement('td');
    tdAmt.textContent = formatMoney(log.amountUsd);
    tdAmt.style.fontWeight = '700';

    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge ${getLogBadgeClass(log.status)}`;
    badge.textContent = log.status;
    tdStatus.appendChild(badge);

    const tdBtn = document.createElement('td');
    const proofBtn = document.createElement('button');
    proofBtn.type = 'button';
    proofBtn.className = 'btn btn-outline btn-sm';
    proofBtn.textContent = 'Bank Proof';
    proofBtn.addEventListener('click', () => openBankProofModal(log));
    tdBtn.appendChild(proofBtn);

    tr.append(tdInv, tdDate, tdMethod, tdRef, tdAmt, tdStatus, tdBtn);
    tbody.appendChild(tr);
  });
}

function renderUserLedger(rows) {
  const tbody = $('user-ledger-body');
  tbody.textContent = '';

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'empty-cell';
    td.textContent = 'No settled balance transactions yet.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  rows.forEach((tx) => {
    const tr = document.createElement('tr');
    const tdDate = document.createElement('td');
    tdDate.textContent = formatDate(tx.createdAt);
    const tdMethod = document.createElement('td');
    tdMethod.textContent = tx.method;
    const tdRef = document.createElement('td');
    const code = document.createElement('code');
    code.textContent = tx.referenceId || '-';
    tdRef.appendChild(code);
    const tdAmt = document.createElement('td');
    tdAmt.textContent = `${tx.type === 'withdrawal' ? '-' : '+'}${formatMoney(tx.amountUsd)}`;
    tdAmt.style.fontWeight = '700';
    const tdStatus = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `badge badge-${tx.status || 'pending'}`;
    badge.textContent = tx.status || 'pending';
    tdStatus.appendChild(badge);
    tr.append(tdDate, tdMethod, tdRef, tdAmt, tdStatus);
    tbody.appendChild(tr);
  });
}

function renderAdminRevenue(allTx) {
  let total = 0;
  let intl = 0;
  let cryptoRev = 0;
  let localRev = 0;
  allTx.forEach((tx) => {
    if (tx.type === 'deposit' && tx.status === 'completed') {
      const amt = Number(tx.amountUsd || 0);
      total += amt;
      if (tx.category === 'international') intl += amt;
      else if (tx.category === 'crypto') cryptoRev += amt;
      else if (tx.category === 'local_pakistan') localRev += amt;
    }
  });
  $('adm-rev-total').textContent = formatMoney(total);
  $('adm-rev-intl').textContent = formatMoney(intl);
  $('adm-rev-crypto').textContent = formatMoney(cryptoRev);
  $('adm-rev-local').textContent = formatMoney(localRev);
}

function renderAdminMasterLogs() {
  const container = $('admin-master-logs');
  container.textContent = '';

  const q = state.logSearch.trim().toLowerCase();
  const rows = state.allPaymentLogs.filter((log) => {
    const matchStatus = state.logFilter === 'ALL' || log.status === state.logFilter;
    if (!q) return matchStatus;
    return (
      matchStatus &&
      (String(log.invoiceId || '').toLowerCase().includes(q) ||
        String(log.senderName || '').toLowerCase().includes(q) ||
        String(log.senderContact || '').toLowerCase().includes(q) ||
        String(log.senderCountry || '').toLowerCase().includes(q) ||
        String(log.senderReference || '').toLowerCase().includes(q) ||
        String(log.purposeNote || '').toLowerCase().includes(q))
    );
  });

  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'empty-cell';
    p.textContent = 'No payment logs match this filter yet.';
    container.appendChild(p);
    return;
  }

  rows.forEach((log) => {
    const item = document.createElement('div');
    item.className = 'queue-item';

    const meta = document.createElement('div');
    meta.className = 'queue-meta';

    const line1 = document.createElement('div');
    const code = document.createElement('strong');
    code.textContent = `${log.invoiceId} · `;
    const badge = document.createElement('span');
    badge.className = `badge ${getLogBadgeClass(log.status)}`;
    badge.textContent = log.status;
    const amtSpan = document.createElement('strong');
    amtSpan.textContent = ` · $${Number(log.amountUsd).toFixed(2)} (Rs. ${Math.round(Number(log.amountPkr || 0)).toLocaleString()})`;
    line1.append(code, badge, amtSpan);

    const line2 = document.createElement('div');
    line2.textContent = `${log.senderName} · ${log.senderContact} · ${log.senderCountry}`;

    const line3 = document.createElement('div');
    line3.className = 'helper-text';
    line3.textContent = `Method: ${log.method} · Purpose: ${log.purposeNote} · Ref/TID: ${log.senderReference || 'Not submitted'} · IP: ${log.clientIp || 'N/A'} · ${formatDate(log.createdAt)}`;

    meta.append(line1, line2, line3);

    const actions = document.createElement('div');
    actions.className = 'queue-actions';

    const proofBtn = document.createElement('button');
    proofBtn.type = 'button';
    proofBtn.className = 'btn btn-primary btn-sm';
    proofBtn.textContent = 'Generate Bank Proof Invoice';
    proofBtn.addEventListener('click', () => openBankProofModal(log));
    actions.appendChild(proofBtn);

    if (log.proofUrl && isSafeHttpsUrl(log.proofUrl)) {
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn btn-outline btn-sm';
      viewBtn.textContent = 'Screenshot';
      viewBtn.addEventListener('click', () => {
        $('proof-modal-img').src = log.proofUrl;
        $('proof-modal').classList.remove('hidden');
      });
      actions.appendChild(viewBtn);
    }

    if (log.status === 'Initiated' || log.status === 'Submitted by Sender') {
      const verBtn = document.createElement('button');
      verBtn.type = 'button';
      verBtn.className = 'btn btn-success btn-sm';
      verBtn.textContent = 'Verify & Credit Wallet';
      verBtn.addEventListener('click', () => adminDecidePaymentLog(log, 'Verified', verBtn));

      const rejBtn = document.createElement('button');
      rejBtn.type = 'button';
      rejBtn.className = 'btn btn-danger btn-sm';
      rejBtn.textContent = 'Reject';
      rejBtn.addEventListener('click', () => adminDecidePaymentLog(log, 'Rejected', rejBtn));

      actions.append(verBtn, rejBtn);
    }

    item.append(meta, actions);
    container.appendChild(item);
  });
}

async function adminDecidePaymentLog(log, decision, btn) {
  btn.disabled = true;
  try {
    await runTransaction(db, async (txn) => {
      const logRef = doc(db, 'payment_logs', log.invoiceId);
      const snap = await txn.get(logRef);
      if (!snap.exists()) throw new Error('Payment log not found.');
      const cur = snap.data();
      if (cur.status === 'Verified' || cur.status === 'Rejected') {
        throw new Error(`Already ${cur.status}.`);
      }

      if (decision === 'Verified') {
        txn.update(doc(db, 'wallets', log.userId), {
          walletBalanceUsd: increment(Number(log.amountUsd)),
          totalDepositedUsd: increment(Number(log.amountUsd)),
          updatedAt: serverTimestamp(),
        });
        const txPayload = {
          userId: log.userId,
          userEmail: String(log.senderContact || '').includes('@')
            ? String(log.senderContact).slice(0, 120)
            : 'sender@allworldleague.org',
          userName: String(log.senderName || 'Sender').slice(0, 120),
          type: 'deposit',
          category: log.category,
          method: log.method,
          amountUsd: Number(log.amountUsd),
          amountPkr: Number(log.amountPkr),
          exchangeRate: Number(log.exchangeRate || state.config.usdToPkrRate),
          currency: log.currency,
          referenceId: String(log.senderReference || log.invoiceId).slice(0, 120),
          gatewayOrderId: log.invoiceId,
          notes: `${log.purposeNote} (${log.senderCountry})`.slice(0, 500),
          status: 'completed',
          reviewedBy: state.user.email,
          reviewNote: `Verified from Master Payment Ledger (${log.invoiceId})`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (log.proofUrl && isSafeHttpsUrl(log.proofUrl)) txPayload.proofUrl = log.proofUrl;
        txn.set(doc(db, 'transactions', `tx_${log.invoiceId}`), txPayload);

        txn.update(logRef, {
          status: 'Verified',
          reviewedBy: state.user.email,
          reviewNote: 'Verified & credited by Admin',
          updatedAt: serverTimestamp(),
        });
      } else {
        txn.update(logRef, {
          status: 'Rejected',
          reviewedBy: state.user.email,
          reviewNote: 'Rejected by Admin',
          updatedAt: serverTimestamp(),
        });
      }
    });
    showToast(
      decision === 'Verified'
        ? `Verified ${log.invoiceId} & credited $${Number(log.amountUsd).toFixed(2)}!`
        : `Rejected ${log.invoiceId}.`
    );
  } catch (err) {
    showToast(err.message || 'Verification failed', 'error');
    btn.disabled = false;
  }
}

function renderAdminWithdrawals(allWd) {
  const container = $('admin-withdrawals-list');
  container.textContent = '';

  if (!allWd.length) {
    const p = document.createElement('p');
    p.className = 'empty-cell';
    p.textContent = 'No withdrawal requests yet.';
    container.appendChild(p);
    return;
  }

  allWd.forEach((wd) => {
    const item = document.createElement('div');
    item.className = 'queue-item';
    const meta = document.createElement('div');
    meta.className = 'queue-meta';
    const strong = document.createElement('strong');
    strong.textContent = `${wd.userName} · $${Number(wd.amountUsd).toFixed(2)} (Rs. ${Number(wd.amountPkr || 0).toLocaleString()})`;
    const line2 = document.createElement('div');
    line2.textContent = `${wd.payoutMethod} · ${wd.accountTitle} · ${wd.accountIdentifier}`;
    const badge = document.createElement('span');
    badge.className = `badge badge-${wd.status}`;
    badge.textContent = wd.status;
    meta.append(strong, line2, badge);

    const actions = document.createElement('div');
    actions.className = 'queue-actions';
    if (wd.status === 'pending' || wd.status === 'processing') {
      const payBtn = document.createElement('button');
      payBtn.type = 'button';
      payBtn.className = 'btn btn-success btn-sm';
      payBtn.textContent = 'Mark Paid';
      payBtn.addEventListener('click', () => adminProcessWithdrawal(wd, 'paid', payBtn));

      const rejBtn = document.createElement('button');
      rejBtn.type = 'button';
      rejBtn.className = 'btn btn-danger btn-sm';
      rejBtn.textContent = 'Reject & Refund';
      rejBtn.addEventListener('click', () => adminProcessWithdrawal(wd, 'rejected', rejBtn));

      actions.append(payBtn, rejBtn);
    }
    item.append(meta, actions);
    container.appendChild(item);
  });
}

async function adminProcessWithdrawal(wd, decision, btn) {
  btn.disabled = true;
  try {
    await runTransaction(db, async (txn) => {
      const wdRef = doc(db, 'withdrawals', wd.id);
      const wdSnap = await txn.get(wdRef);
      if (!wdSnap.exists()) throw new Error('Withdrawal not found');
      const cur = wdSnap.data();
      if (cur.status === 'paid' || cur.status === 'rejected') throw new Error('Already finalized.');

      const walletRef = doc(db, 'wallets', wd.userId);
      const amt = Number(wd.amountUsd);
      if (decision === 'paid') {
        txn.update(walletRef, cur.balanceReserved
          ? { pendingWithdrawalUsd: increment(-amt), totalWithdrawnUsd: increment(amt), updatedAt: serverTimestamp() }
          : { walletBalanceUsd: increment(-amt), totalWithdrawnUsd: increment(amt), updatedAt: serverTimestamp() }
        );
        txn.update(wdRef, {
          status: 'paid',
          balanceReserved: false,
          payoutReference: `PAY-${Date.now()}`,
          reviewNote: 'Payout completed by Admin',
          updatedAt: serverTimestamp(),
        });
      } else {
        if (cur.balanceReserved) {
          txn.update(walletRef, {
            walletBalanceUsd: increment(amt),
            pendingWithdrawalUsd: increment(-amt),
            updatedAt: serverTimestamp(),
          });
        }
        txn.update(wdRef, {
          status: 'rejected',
          balanceReserved: false,
          reviewNote: 'Rejected by Admin — balance refunded',
          updatedAt: serverTimestamp(),
        });
      }
    });
    showToast(decision === 'paid' ? 'Withdrawal marked as PAID.' : 'Withdrawal rejected & refunded.');
  } catch (err) {
    showToast(err.message || 'Could not update withdrawal', 'error');
    btn.disabled = false;
  }
}

// ----------------- WALLET INIT & LISTENERS ----------------- //
async function ensureUserWallet(user) {
  const walletRef = doc(db, 'wallets', user.uid);
  const snap = await getDoc(walletRef);
  if (!snap.exists()) {
    await setDoc(walletRef, {
      userId: user.uid,
      displayName: (user.displayName || 'Wallet User').slice(0, 120),
      email: (user.email || 'user@allworldleague.org').slice(0, 120),
      walletBalanceUsd: 0,
      pendingWithdrawalUsd: 0,
      totalDepositedUsd: 0,
      totalWithdrawnUsd: 0,
      currencyPreference: 'USD',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

async function loadPublicConfig() {
  try {
    const snap = await getDoc(doc(db, 'wallet_config', 'default'));
    if (snap.exists()) Object.assign(state.config, snap.data());
  } catch {}
  renderLocalAccounts();
  renderBalance();
  fillAdminConfigForm();
}

function fillAdminConfigForm() {
  if (!$('cfg-rate')) return;
  $('cfg-rate').value = state.config.usdToPkrRate || 278.5;
  $('cfg-ls-url').value = state.config.lemonSqueezyCheckoutUrl || '';
  $('cfg-safepay-url').value = state.config.safepayCheckoutUrl || '';
  $('cfg-payoneer').value = state.config.payoneerEmail || '';
  $('cfg-ubl-title').value = state.config.ublAccountTitle || '';
  $('cfg-ubl-iban').value = state.config.ublIban || '';
  $('cfg-jazzcash').value = state.config.jazzcashNumber || '';
  $('cfg-easypaisa').value = state.config.easypaisaNumber || '';
  $('cfg-sadapay').value = state.config.sadapayNumber || '';
  $('cfg-nayapay').value = state.config.nayapayNumber || '';
  $('cfg-upaisa').value = state.config.upaisaNumber || '';
  $('cfg-usdt').value = state.config.usdtTrc20Address || '';
}

function clearListeners() {
  state.unsubscribers.forEach((u) => { try { u(); } catch {} });
  state.unsubscribers = [];
}

function startListeners(user, isAdmin) {
  clearListeners();

  state.unsubscribers.push(
    onSnapshot(doc(db, 'wallets', user.uid), (snap) => {
      if (snap.exists()) {
        state.wallet = snap.data();
        renderBalance();
      }
    })
  );

  state.unsubscribers.push(
    onSnapshot(query(collection(db, 'payment_logs'), where('userId', '==', user.uid)), (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      renderUserInvoices(rows);
    })
  );

  state.unsubscribers.push(
    onSnapshot(query(collection(db, 'transactions'), where('userId', '==', user.uid)), (snap) => {
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      renderUserLedger(rows);
    })
  );

  if (isAdmin) {
    state.unsubscribers.push(
      onSnapshot(collection(db, 'payment_logs'), (snap) => {
        state.allPaymentLogs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        renderAdminMasterLogs();
      })
    );

    state.unsubscribers.push(
      onSnapshot(collection(db, 'transactions'), (snap) => {
        const allTx = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderAdminRevenue(allTx);
      })
    );

    state.unsubscribers.push(
      onSnapshot(collection(db, 'withdrawals'), (snap) => {
        const allWd = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        renderAdminWithdrawals(allWd);
      })
    );
  }
}

// ----------------- URL RETURN AUTO-CAPTURE ----------------- //
(function captureReturnUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const inv = params.get('invoice') || params.get('invoice_id') || '';
  const ref =
    params.get('ref') ||
    params.get('tid') ||
    params.get('tx') ||
    params.get('transaction_id') ||
    params.get('order_id') ||
    params.get('payment_id') ||
    '';
  if (inv) {
    $('confirm-invoice-id').value = inv.trim();
    if (ref) $('confirm-reference').value = ref.trim();
    const banner = $('return-url-banner');
    banner.textContent = ref
      ? `Gateway return captured for Invoice ${inv} (Ref: ${ref}). Click Confirm Payment Sent below to immediately update status.`
      : `Returned for Invoice ${inv}. Enter your Transaction Reference / TID below to notify Admin immediately.`;
    banner.classList.remove('hidden');
  }
})();

// ----------------- EVENT LISTENERS ----------------- //
async function handleSignIn() {
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    showToast(err.message || 'Sign in cancelled.', 'error');
  }
}

$('btn-signin').addEventListener('click', handleSignIn);
$('btn-signin-hero').addEventListener('click', handleSignIn);
$('btn-signout').addEventListener('click', async () => {
  clearListeners();
  await signOut(auth);
});

$('btn-lang-toggle').addEventListener('click', () => {
  state.lang = state.lang === 'en' ? 'ur' : 'en';
  applyTranslations();
});

document.querySelectorAll('[data-currency]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.currency = btn.getAttribute('data-currency');
    document.querySelectorAll('[data-currency]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderBalance();
  });
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-tab');
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`panel-${target}`).classList.add('active');
  });
});

document.querySelectorAll('.chip-amount[data-target]').forEach((chip) => {
  chip.addEventListener('click', () => {
    $(chip.getAttribute('data-target')).value = chip.getAttribute('data-val');
  });
});

document.querySelectorAll('[data-log-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.logFilter = btn.getAttribute('data-log-filter');
    document.querySelectorAll('[data-log-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderAdminMasterLogs();
  });
});

$('admin-ledger-search').addEventListener('input', (e) => {
  state.logSearch = e.target.value;
  renderAdminMasterLogs();
});

$('btn-view-user').addEventListener('click', () => {
  $('btn-view-user').classList.add('active');
  $('btn-view-admin').classList.remove('active');
  $('user-view').classList.remove('hidden');
  $('admin-view').classList.add('hidden');
});

$('btn-view-admin').addEventListener('click', () => {
  $('btn-view-admin').classList.add('active');
  $('btn-view-user').classList.remove('active');
  $('admin-view').classList.remove('hidden');
  $('user-view').classList.add('hidden');
});

$('btn-scroll-deposit').addEventListener('click', () => $('deposit-section').scrollIntoView({ behavior: 'smooth' }));
$('btn-open-withdraw').addEventListener('click', () => {
  $('withdraw-section').classList.remove('hidden');
  $('withdraw-section').scrollIntoView({ behavior: 'smooth' });
});
$('btn-close-withdraw').addEventListener('click', () => $('withdraw-section').classList.add('hidden'));
$('btn-close-proof').addEventListener('click', () => $('proof-modal').classList.add('hidden'));
$('btn-close-bank-proof').addEventListener('click', () => $('bank-proof-modal').classList.add('hidden'));
$('btn-print-bank-proof').addEventListener('click', () => window.print());

$('local-amount-pkr').addEventListener('input', (e) => {
  const pkr = Number(e.target.value || 0);
  $('local-usd-preview').textContent = `≈ $${(pkr / state.config.usdToPkrRate).toFixed(2)} USD`;
});

$('wd-amount-usd').addEventListener('input', (e) => {
  const usd = Number(e.target.value || 0);
  $('wd-pkr-preview').textContent = `≈ Rs. ${Math.round(usd * state.config.usdToPkrRate).toLocaleString()} PKR`;
});

// TAB 1 SUBMIT: International Checkout (Logs payment_logs FIRST!)
$('form-intl-deposit').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const amount = Number($('intl-amount').value || 0);
  const provider = $('intl-provider').value;
  if (amount < 5) {
    showToast('Minimum international deposit is $5 USD.', 'error');
    return;
  }

  const btn = $('btn-intl-proceed');
  btn.disabled = true;
  try {
    const invoiceId = await createPrePaymentLog({
      category: 'international',
      method: provider,
      amountUsd: amount,
      amountPkr: amount * state.config.usdToPkrRate,
      currency: 'USD',
    });

    const baseUrl = state.config.lemonSqueezyCheckoutUrl;
    if (!baseUrl || !isSafeHttpsUrl(baseUrl)) {
      showToast(`Invoice ${invoiceId} logged as "Initiated" in Admin Master Ledger! Configure checkout URL in Admin settings for automatic redirect.`);
      return;
    }

    const checkoutUrl = new URL(baseUrl);
    const returnUrl = `${window.location.origin}/wallet.html?invoice=${encodeURIComponent(invoiceId)}`;
    if (provider === 'lemon_squeezy') {
      checkoutUrl.searchParams.set('checkout[custom][user_id]', state.user.uid);
      checkoutUrl.searchParams.set('checkout[custom][invoice_id]', invoiceId);
      checkoutUrl.searchParams.set('checkout[email]', state.user.email || '');
      checkoutUrl.searchParams.set('checkout[custom][deposit_usd]', String(amount));
      checkoutUrl.searchParams.set('checkout[redirect_url]', returnUrl);
    } else {
      checkoutUrl.searchParams.set('userId', state.user.uid);
      checkoutUrl.searchParams.set('invoice_id', invoiceId);
      checkoutUrl.searchParams.set('amount', String(amount));
      checkoutUrl.searchParams.set('return_url', returnUrl);
    }
    window.location.href = checkoutUrl.toString();
  } catch (err) {
    showToast(err.message || 'Could not log invoice.', 'error');
  } finally {
    btn.disabled = false;
  }
});

// TAB 2 SUBMIT: Global Crypto (Logs payment_logs FIRST!)
$('form-crypto-deposit').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const amountUsd = Number($('crypto-amount').value || 0);
  const payCurrency = $('crypto-coin').value;
  const btn = $('btn-generate-crypto');
  btn.disabled = true;

  try {
    const invoiceId = await createPrePaymentLog({
      category: 'crypto',
      method: `nowpayments_${payCurrency}`,
      amountUsd,
      amountPkr: amountUsd * state.config.usdToPkrRate,
      currency: 'USD',
    });

    const idToken = await state.user.getIdToken();
    const res = await fetch('/api/wallet/create-crypto-invoice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ amountUsd, payCurrency, userId: state.user.uid, invoiceId }),
    });
    const data = await res.json();

    if (res.ok && data.success && data.invoice?.payAddress) {
      const inv = data.invoice;
      $('crypto-invoice-status').textContent = `Invoice: ${invoiceId} · Initiated`;
      $('crypto-invoice-amount').textContent = `Send ${inv.payAmount} ${String(inv.payCurrency).toUpperCase()} ($${amountUsd} USD)`;
      $('crypto-address-code').textContent = inv.payAddress;
      $('crypto-qr-img').src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(inv.payAddress)}`;
      $('crypto-invoice-meta').textContent = `Order ID: ${inv.orderId} · Log TX Hash in Step 2 after sending.`;
      $('crypto-invoice-box').classList.remove('hidden');
      showToast(`Official Invoice ${invoiceId} logged & crypto QR ready!`);
    } else if (state.config.usdtTrc20Address && payCurrency === 'usdttrc20') {
      $('crypto-invoice-status').textContent = `Invoice: ${invoiceId} · Initiated`;
      $('crypto-invoice-amount').textContent = `Send $${amountUsd} USDT (TRC20)`;
      $('crypto-address-code').textContent = state.config.usdtTrc20Address;
      $('crypto-qr-img').src = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(state.config.usdtTrc20Address)}`;
      $('crypto-invoice-meta').textContent = 'Direct USDT TRC20 address — log your TX Hash in Step 2 below.';
      $('crypto-invoice-box').classList.remove('hidden');
      showToast(`Official Invoice ${invoiceId} logged as Initiated!`);
    } else {
      showToast(`Invoice ${invoiceId} logged in Admin Ledger. ${data.error || ''}`, 'error');
    }
  } catch (err) {
    showToast(err.message || 'Crypto invoice error', 'error');
  } finally {
    btn.disabled = false;
  }
});

$('btn-copy-crypto').addEventListener('click', () => {
  const addr = $('crypto-address-code').textContent;
  if (addr) {
    navigator.clipboard.writeText(addr);
    showToast('Crypto address copied!');
  }
});

// TAB 3: Safepay / PayFast (Logs payment_logs FIRST!)
$('btn-safepay-checkout').addEventListener('click', async () => {
  if (!state.user) return;
  const pkr = Number($('local-amount-pkr').value || 0);
  if (pkr < 100) {
    showToast('Enter PKR amount (min Rs. 100) first.', 'error');
    return;
  }
  try {
    const invoiceId = await createPrePaymentLog({
      category: 'local_pakistan',
      method: 'safepay',
      amountUsd: Number((pkr / state.config.usdToPkrRate).toFixed(2)),
      amountPkr: pkr,
      currency: 'PKR',
    });
    const url = state.config.safepayCheckoutUrl;
    if (!url || !isSafeHttpsUrl(url)) {
      showToast(`Invoice ${invoiceId} logged as "Initiated"! Configure Safepay URL in Admin settings, or transfer directly below.`);
      return;
    }
    const target = new URL(url);
    target.searchParams.set('order_id', invoiceId);
    target.searchParams.set('return_url', `${window.location.origin}/wallet.html?invoice=${encodeURIComponent(invoiceId)}`);
    window.location.href = target.toString();
  } catch (err) {
    showToast(err.message || 'Could not initiate payment.', 'error');
  }
});

// TAB 3: Local Direct Transfer — Option 1: Register Invoice Before Transfer
$('btn-local-initiate-only').addEventListener('click', async () => {
  if (!state.user) return;
  const pkr = Number($('local-amount-pkr').value || 0);
  if (pkr < 100) {
    showToast('Minimum local amount is Rs. 100 PKR.', 'error');
    return;
  }
  try {
    const invoiceId = await createPrePaymentLog({
      category: 'local_pakistan',
      method: $('local-method').value,
      amountUsd: Number((pkr / state.config.usdToPkrRate).toFixed(2)),
      amountPkr: pkr,
      currency: 'PKR',
    });
    showToast(`Official Invoice ${invoiceId} registered ("Initiated")! Transfer now and log your TID in Step 2 below.`);
    $('post-payment-section').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    showToast(err.message || 'Failed to register invoice.', 'error');
  }
});

// TAB 3: Local Direct Transfer — Option 2: Submit Completed Transfer + TID
$('form-local-deposit').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const btn = $('btn-submit-local');
  btn.disabled = true;

  try {
    const method = $('local-method').value;
    const amountPkr = Number($('local-amount-pkr').value || 0);
    const tid = $('local-tid').value.trim();
    const file = $('local-proof-file').files?.[0];
    if (amountPkr < 100 || !tid) {
      throw new Error('Please enter PKR amount (min Rs. 100) and Transaction ID (TID).');
    }
    if (file && file.size > 5 * 1024 * 1024) {
      throw new Error('Screenshot must be 5 MB or smaller.');
    }

    let proofUrl = '';
    if (file) {
      const safeExt = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'jpg';
      const fileRef = storageRef(storage, `payment_proofs/${state.user.uid}/proof_${Date.now()}.${safeExt}`);
      await uploadBytes(fileRef, file, { contentType: file.type || 'image/jpeg' });
      proofUrl = await getDownloadURL(fileRef);
    }

    const invoiceId = await createPrePaymentLog({
      category: 'local_pakistan',
      method,
      amountUsd: Number((amountPkr / state.config.usdToPkrRate).toFixed(2)),
      amountPkr,
      currency: 'PKR',
    });

    const updateData = {
      status: 'Submitted by Sender',
      senderReference: tid.slice(0, 140),
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (proofUrl) updateData.proofUrl = proofUrl;
    await updateDoc(doc(db, 'payment_logs', invoiceId), updateData);

    $('local-tid').value = '';
    $('local-proof-file').value = '';
    showToast(`Official Invoice ${invoiceId} logged as "Submitted by Sender"! Admin has your full details immediately.`);
  } catch (err) {
    showToast(err.message || 'Submission failed.', 'error');
  } finally {
    btn.disabled = false;
  }
});

// STEP 2 SUBMIT: Post-Payment Reference / TID Capture
$('form-confirm-payment').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const btn = $('btn-confirm-payment');
  btn.disabled = true;

  try {
    const invoiceId = $('confirm-invoice-id').value.trim();
    const refVal = $('confirm-reference').value.trim();
    const file = $('confirm-proof-file').files?.[0];
    if (!invoiceId || refVal.length < 3) {
      throw new Error('Enter your Official Invoice ID and Transaction Reference / TID.');
    }
    if (file && file.size > 5 * 1024 * 1024) {
      throw new Error('Screenshot must be 5 MB or smaller.');
    }

    let proofUrl = '';
    if (file) {
      const safeExt = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'jpg';
      const fileRef = storageRef(storage, `payment_proofs/${state.user.uid}/${invoiceId}_${Date.now()}.${safeExt}`);
      await uploadBytes(fileRef, file, { contentType: file.type || 'image/jpeg' });
      proofUrl = await getDownloadURL(fileRef);
    }

    const payload = {
      status: 'Submitted by Sender',
      senderReference: refVal.slice(0, 140),
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (proofUrl) payload.proofUrl = proofUrl;

    await updateDoc(doc(db, 'payment_logs', invoiceId), payload);
    $('confirm-reference').value = '';
    $('confirm-proof-file').value = '';
    $('return-url-banner').classList.add('hidden');
    showToast(`Invoice ${invoiceId} updated to "Submitted by Sender"! Admin sees your proof immediately.`);
  } catch (err) {
    showToast(err.message || 'Could not update invoice.', 'error');
  } finally {
    btn.disabled = false;
  }
});

// WITHDRAWAL SUBMIT
$('form-withdrawal').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.user) return;
  const btn = $('btn-submit-wd');
  btn.disabled = true;

  try {
    const amountUsd = Number($('wd-amount-usd').value || 0);
    const available = Number(state.wallet?.walletBalanceUsd || 0);
    if (amountUsd <= 0 || amountUsd > available) {
      throw new Error(`Insufficient wallet balance. Available: $${available.toFixed(2)} USD.`);
    }

    const wdId = `wd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'withdrawals', wdId), {
      userId: state.user.uid,
      userEmail: state.user.email || 'user@allworldleague.org',
      userName: (state.user.displayName || 'Wallet User').slice(0, 120),
      amountUsd: Number(amountUsd.toFixed(2)),
      amountPkr: Number((amountUsd * state.config.usdToPkrRate).toFixed(2)),
      payoutMethod: $('wd-method').value,
      accountTitle: $('wd-title').value.trim().slice(0, 120),
      accountIdentifier: $('wd-identifier').value.trim().slice(0, 160),
      status: 'pending',
      balanceReserved: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    $('form-withdrawal').reset();
    $('withdraw-section').classList.add('hidden');
    showToast('Withdrawal request submitted!');
  } catch (err) {
    showToast(err.message || 'Could not submit withdrawal.', 'error');
  } finally {
    btn.disabled = false;
  }
});

// ADMIN SAVE CONFIG
$('form-admin-config').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.isAdmin) return;
  try {
    const payload = {
      usdToPkrRate: Number($('cfg-rate').value || 278.5),
      lemonSqueezyCheckoutUrl: $('cfg-ls-url').value.trim(),
      safepayCheckoutUrl: $('cfg-safepay-url').value.trim(),
      payoneerEmail: $('cfg-payoneer').value.trim(),
      ublAccountTitle: $('cfg-ubl-title').value.trim(),
      ublIban: $('cfg-ubl-iban').value.trim(),
      jazzcashNumber: $('cfg-jazzcash').value.trim(),
      easypaisaNumber: $('cfg-easypaisa').value.trim(),
      sadapayNumber: $('cfg-sadapay').value.trim(),
      nayapayNumber: $('cfg-nayapay').value.trim(),
      upaisaNumber: $('cfg-upaisa').value.trim(),
      usdtTrc20Address: $('cfg-usdt').value.trim(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'wallet_config', 'default'), payload, { merge: true });
    Object.assign(state.config, payload);
    renderLocalAccounts();
    renderBalance();
    showToast('Public wallet settings saved to Firestore!');
  } catch (err) {
    showToast(err.message || 'Failed to save config', 'error');
  }
});

// ----------------- AUTH OBSERVER ----------------- //
onAuthStateChanged(auth, async (user) => {
  await loadPublicConfig();

  if (!user) {
    state.user = null;
    state.isAdmin = false;
    state.wallet = null;
    clearListeners();
    $('auth-gate').classList.remove('hidden');
    $('wallet-app').classList.add('hidden');
    $('btn-signin').classList.remove('hidden');
    $('user-chip').classList.add('hidden');
    return;
  }

  state.user = user;
  state.isAdmin = user.emailVerified === true && user.email === PRIMARY_ADMIN_EMAIL;

  if (!$('sender-name').value) $('sender-name').value = user.displayName || '';
  if (!$('sender-contact').value) $('sender-contact').value = user.email || '';

  $('auth-gate').classList.add('hidden');
  $('wallet-app').classList.remove('hidden');
  $('btn-signin').classList.add('hidden');
  $('user-chip').classList.remove('hidden');
  $('user-name-label').textContent = user.displayName || user.email;
  $('admin-badge').classList.toggle('hidden', !state.isAdmin);
  $('mode-switcher').classList.toggle('hidden', !state.isAdmin);
  $('intl-uid-note').textContent = `Authenticated Wallet UID attached to every invoice & checkout: ${user.uid}`;

  try {
    await ensureUserWallet(user);
    startListeners(user, state.isAdmin);
  } catch (err) {
    showToast(err.message || 'Could not initialize wallet.', 'error');
  }
});

applyTranslations();
