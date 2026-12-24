(() => {
  let splitCount = 1;
  let duplicateResolve = null;
  let lastAutoBillingDate = '';

  const numberFromInput = (value) => Number(String(value || '').replace(/[^0-9]/g, ''));
  const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '');
  const usageDateOf = (expense) => String(expense?.usageDate || expense?.usage_date || expense?.date || '');

  function formatAmountValue(value) {
    const digits = String(value || '').replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
    return digits ? Number(digits).toLocaleString('ja-JP') : '';
  }

  function formatAmountInput(input) {
    if (!input) return;
    const before = String(input.value || '');
    const cursor = input.selectionStart ?? before.length;
    const digitsBeforeCursor = before.slice(0, cursor).replace(/[^0-9]/g, '').length;
    const formatted = formatAmountValue(before);
    input.value = formatted;

    if (document.activeElement === input && typeof input.setSelectionRange === 'function') {
      let position = 0;
      let seenDigits = 0;
      while (position < formatted.length && seenDigits < digitsBeforeCursor) {
        if (/\d/.test(formatted[position])) seenDigits += 1;
        position += 1;
      }
      try { input.setSelectionRange(position, position); } catch {}
    }
  }

  function addMonthsClamped(value, offset) {
    const base = validDate(value) ? value : today();
    const [year, month, day] = base.split('-').map(Number);
    const first = new Date(year, month - 1 + offset, 1);
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const d = Math.min(day, lastDay);
    return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function setDefaultBillingDate() {
    const usageDate = $('usageDate')?.value || today();
    const baseDate = addMonthsClamped(usageDate, 1);
    const payee = (typeof PAYEES !== 'undefined' ? PAYEES : []).find(item => item.name === selectedPayee);
    const preferredDay = Number(payee?.payDay);
    let nextBillingDate = baseDate;
    if (Number.isInteger(preferredDay) && preferredDay >= 1 && preferredDay <= 31) {
      const parts = baseDate.split('-').map(Number);
      const lastDay = new Date(parts[0], parts[1], 0).getDate();
      nextBillingDate = `${parts[0]}-${String(parts[1]).padStart(2,'0')}-${String(Math.min(preferredDay,lastDay)).padStart(2,'0')}`;
    }
    const dateInput = $('date');
    if (!dateInput) return;
    dateInput.value = nextBillingDate;
    lastAutoBillingDate = nextBillingDate;
    if (splitCount > 1) renderDetails();
  }

  function equalParts(total, count) {
    const base = Math.floor(total / count);
    const remainder = total - base * count;
    return Array.from({ length: count }, (_, index) => base + (index === 0 ? remainder : 0));
  }

  function ensureStyle() {
    if (document.getElementById('paymo-installments-style')) return;
    const style = document.createElement('style');
    style.id = 'paymo-installments-style';
    style.textContent = `
      .split-buttons{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}
      .split-button{border:1px solid #d7d7d4;background:#fff;color:#111;border-radius:14px;padding:11px 6px;font-weight:800;}
      .split-button.selected{background:#111;color:#fff;border-color:#111;}
      .installment-details{margin-bottom:17px;}
      .installment-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
      .installment-grid.three{grid-template-columns:1fr 1fr 1fr;}
      .installment-subfield{min-width:0;}
      .installment-subfield>span{display:block;font-size:12px;font-weight:800;margin-bottom:7px;white-space:nowrap;}
      .installment-date{width:100%!important;min-width:0!important;height:48px!important;padding:0 8px!important;border:1px solid #d7d7d4!important;border-radius:15px!important;background:#fff!important;box-sizing:border-box!important;text-align:center!important;}
      .installment-amount{padding:8px 10px!important;border-radius:15px!important;}
      .installment-amount b{font-size:18px!important;}
      .installment-amount input{width:100%!important;min-width:0!important;font-size:23px!important;}
      .installment-error{display:none;margin-top:9px;font-size:12px;font-weight:800;color:#d93025;}
      .installment-error.show{display:block;}
      .installment-date::-webkit-date-and-time-value{display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;text-align:center!important;}
      .installment-date::-webkit-datetime-edit{display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;}
      .duplicate-warning-backdrop{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:24px;background:rgba(0,0,0,.52);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);}
      .duplicate-warning-backdrop[hidden]{display:none!important;}
      .duplicate-warning-card{width:min(100%,350px);background:var(--surface,#f7f7f5);color:var(--page-fg,#111);border:1px solid var(--theme-line,#d7d7d4);border-radius:24px;padding:22px;box-shadow:0 18px 55px rgba(0,0,0,.34);}
      .duplicate-warning-title{font-size:20px;font-weight:900;margin:0 0 10px;}
      .duplicate-warning-message{font-size:14px;font-weight:700;line-height:1.6;margin:0 0 20px;color:var(--page-fg,#111);}
      .duplicate-warning-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
      .duplicate-warning-button{border:0;border-radius:15px;padding:13px 10px;font-weight:900;font-size:15px;}
      .duplicate-warning-cancel{background:var(--page-bg,#e9e9e6);color:var(--page-fg,#111);border:1px solid var(--theme-line,#d7d7d4);}
      .duplicate-warning-add{background:var(--accent,#111);color:var(--accent-ink,#fff);}
    `;
    document.head.appendChild(style);
  }

  function closeDuplicateWarning(result) {
    const backdrop = document.getElementById('duplicateWarningBackdrop');
    if (backdrop) backdrop.hidden = true;
    const resolve = duplicateResolve;
    duplicateResolve = null;
    if (resolve) resolve(Boolean(result));
  }

  function ensureDuplicateUi() {
    if (document.getElementById('duplicateWarningBackdrop')) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'duplicateWarningBackdrop';
    backdrop.className = 'duplicate-warning-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <section class="duplicate-warning-card" role="dialog" aria-modal="true" aria-labelledby="duplicateWarningTitle">
        <h3 id="duplicateWarningTitle" class="duplicate-warning-title">確認</h3>
        <p class="duplicate-warning-message">同じ記録があります。追加してよろしいですか？</p>
        <div class="duplicate-warning-actions">
          <button id="duplicateWarningCancel" type="button" class="duplicate-warning-button duplicate-warning-cancel">キャンセル</button>
          <button id="duplicateWarningAdd" type="button" class="duplicate-warning-button duplicate-warning-add">追加</button>
        </div>
      </section>`;
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeDuplicateWarning(false);
    });
    document.getElementById('duplicateWarningCancel').onclick = () => closeDuplicateWarning(false);
    document.getElementById('duplicateWarningAdd').onclick = () => closeDuplicateWarning(true);
  }

  function confirmDuplicateWarning() {
    ensureDuplicateUi();
    const backdrop = document.getElementById('duplicateWarningBackdrop');
    if (!backdrop) return Promise.resolve(false);
    if (duplicateResolve) return Promise.resolve(false);
    backdrop.hidden = false;
    return new Promise((resolve) => {
      duplicateResolve = resolve;
    });
  }

  function ensureUi() {
    const amountField = $('amount')?.closest('.field');
    const billingField = $('date')?.closest('.field');
    if (!amountField || !billingField) return;

    let splitField = document.getElementById('splitCountField');
    if (!splitField) {
      splitField = document.createElement('div');
      splitField.id = 'splitCountField';
      splitField.className = 'field';
      splitField.innerHTML = `
        <span>分割回数</span>
        <div class="split-buttons">
          <button type="button" class="split-button selected" data-split="1">一括</button>
          <button type="button" class="split-button" data-split="2">2分割</button>
          <button type="button" class="split-button" data-split="3">3分割</button>
        </div>`;
      amountField.insertAdjacentElement('afterend', splitField);
      splitField.querySelectorAll('.split-button').forEach((button) => {
        button.addEventListener('click', () => setSplitCount(Number(button.dataset.split || 1)));
      });
    }

    let details = document.getElementById('installmentDetails');
    if (!details) {
      details = document.createElement('div');
      details.id = 'installmentDetails';
      details.className = 'installment-details';
      details.hidden = true;
      billingField.insertAdjacentElement('afterend', details);
    }

    ensureStyle();
    ensureDuplicateUi();
  }

  function setSelectedButton() {
    document.querySelectorAll('.split-button').forEach((button) => {
      button.classList.toggle('selected', Number(button.dataset.split) === splitCount);
    });
  }

  function renderDetails() {
    const billingField = $('date')?.closest('.field');
    const details = document.getElementById('installmentDetails');
    if (!billingField || !details) return;

    setSelectedButton();
    if (splitCount === 1) {
      billingField.hidden = false;
      details.hidden = true;
      details.innerHTML = '';
      return;
    }

    billingField.hidden = true;
    details.hidden = false;
    const baseDate = $('date').value || today();
    const total = numberFromInput($('amount').value);
    const parts = equalParts(total, splitCount);
    const gridClass = splitCount === 3 ? 'installment-grid three' : 'installment-grid';

    const dateFields = Array.from({ length: splitCount }, (_, index) => `
      <div class="installment-subfield">
        <span>${index + 1}回目の請求日</span>
        <input id="installmentDate${index + 1}" class="date-input installment-date" type="date" value="${addMonthsClamped(baseDate, index)}" />
      </div>`).join('');

    const amountFields = Array.from({ length: splitCount }, (_, index) => `
      <div class="installment-subfield">
        <span>${index + 1}回目の支払額</span>
        <div class="amount installment-amount"><b>¥</b><input id="installmentAmount${index + 1}" inputmode="numeric" value="${formatAmountValue(parts[index] || '')}" /></div>
      </div>`).join('');

    details.innerHTML = `
      <div class="field"><div class="${gridClass}">${dateFields}</div></div>
      <div class="field"><div class="${gridClass}">${amountFields}</div></div>
      <div id="installmentError" class="installment-error"></div>`;

    details.querySelectorAll('.installment-amount input').forEach((input) => {
      input.addEventListener('input', () => formatAmountInput(input));
    });
  }

  function setSplitCount(count) {
    splitCount = count === 2 || count === 3 ? count : 1;
    renderDetails();
  }

  function refreshAutoAmounts() {
    if (splitCount === 1) return;
    const total = numberFromInput($('amount').value);
    const parts = equalParts(total, splitCount);
    parts.forEach((part, index) => {
      const input = document.getElementById(`installmentAmount${index + 1}`);
      if (input) input.value = formatAmountValue(part || '');
    });
  }

  function showError(message) {
    const error = document.getElementById('installmentError');
    if (!error) return;
    error.textContent = message;
    error.classList.toggle('show', Boolean(message));
  }

  function collectInstallments(total) {
    if (splitCount === 1) {
      return [{ date: $('date').value || today(), amount: total }];
    }

    const parts = [];
    for (let index = 0; index < splitCount; index += 1) {
      const date = document.getElementById(`installmentDate${index + 1}`)?.value || '';
      const amount = numberFromInput(document.getElementById(`installmentAmount${index + 1}`)?.value);
      if (!validDate(date) || !amount) return null;
      parts.push({ date, amount });
    }
    if (parts.reduce((sum, part) => sum + part.amount, 0) !== total) return false;
    return parts;
  }

  function resetUi() {
    splitCount = 1;
    setSelectedButton();
    const billingField = $('date')?.closest('.field');
    if (billingField) billingField.hidden = false;
    const details = document.getElementById('installmentDetails');
    if (details) {
      details.hidden = true;
      details.innerHTML = '';
    }
    const warning = document.getElementById('duplicateWarningBackdrop');
    if (warning) warning.hidden = true;
    duplicateResolve = null;
  }

  function bindSave() {
    const saveButton = $('saveBtn');
    if (!saveButton) return;
    saveButton.onclick = async () => {
      const amount = numberFromInput($('amount').value);
      if (!amount) {
        $('amount').focus();
        return;
      }

      const installments = collectInstallments(amount);
      if (installments === null) {
        showError('請求日と各回の支払額を入力してください。');
        return;
      }
      if (installments === false) {
        showError('各回の支払額の合計を、上の金額と同じにしてください。');
        return;
      }
      showError('');

      const expense = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        amount,
        payee: selectedPayee,
        usageDate: $('usageDate')?.value || today(),
        date: installments[0].date,
        splitCount,
        installments
      };

      const duplicateExists = expenses.some((existing) =>
        Number(existing?.amount || 0) === amount && usageDateOf(existing) === expense.usageDate
      );
      if (duplicateExists) {
        const shouldAdd = await confirmDuplicateWarning();
        if (!shouldAdd) return;
      }

      expenses.push(expense);
      localStorage.setItem(KEY, JSON.stringify(expenses));
      closeSheet();
      resetUi();
      render();
      showToast();

      try {
        if (typeof window.paymoSyncExpenses === 'function') await window.paymoSyncExpenses([expense]);
      } catch {
        // オフライン時も端末保存を残し、次回同期する。
      }
    };
  }

  function init() {
    ensureUi();
    $('amount')?.addEventListener('input', () => {
      formatAmountInput($('amount'));
      refreshAutoAmounts();
    });
    $('addBtn')?.addEventListener('click', () => requestAnimationFrame(() => {
      resetUi();
      setDefaultBillingDate();
    }));
    document.addEventListener('click', event => {
      const payeeButton = event.target.closest('.payee[data-payee]');
      if (!payeeButton) return;
      requestAnimationFrame(() => {
        const billingDateInput = $('date');
        if (!billingDateInput || !lastAutoBillingDate || billingDateInput.value === lastAutoBillingDate) setDefaultBillingDate();
      });
    });
    const usageDateInput = $('usageDate');
    usageDateInput?.addEventListener('change', () => {
      const billingDateInput = $('date');
      if (!billingDateInput) return;
      if (!billingDateInput.value || billingDateInput.value === lastAutoBillingDate) setDefaultBillingDate();
    });
    bindSave();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
