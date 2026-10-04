import { validateSearch, requireValid, validateRange } from '../lib/validation.js';
import { apiClient } from '../services/api/client.js';
import { locked, read, write, remove } from './storage.js';
import { applyCommand, project, translate, paginate, debts, reportFor, cents } from './ledger.js';
let initialized;
let status = {
  connected: navigator.onLine,
  syncing: false,
  pending: 0,
  needsLogin: false,
  errors: [],
  lastSync: null,
};
const emit = () => window.dispatchEvent(new Event('negosyo-sync'));
export const syncStatus = () => ({ ...status });
const account = (snapshot) => `${snapshot.businessId}:${snapshot.ownerId}`;
async function activeDoc() {
  const meta = await read('active');
  if (!meta?.key || meta.signedOut)
    throw Object.assign(new Error('Sign in online once to prepare this device for offline use.'), {
      status: 401,
    });
  return { key: meta.key, doc: await read(meta.key) };
}
function updateStatus(doc, extra = {}) {
  status = {
    ...status,
    pending: doc?.queue.length || 0,
    lastSync: doc?.lastSync,
    errors: (doc?.queue || [])
      .filter((op) => op.error)
      .map((op) => ({ key: op.key, kind: op.kind, message: op.error, data: op.data })),
    ...extra,
  };
}
async function boot() {
  try {
    const { doc } = await activeDoc();
    if (doc) {
      updateStatus(doc);
      return;
    }
  } catch {
    /* An online login can initialize a new workspace. */
  }
  const meta = await read('active');
  if (meta?.signedOut || !navigator.onLine)
    throw Object.assign(new Error('An internet connection is required for the first login.'), {
      status: 401,
    });
  const snapshot = (await apiClient.get('/offline/snapshot')).data;
  const key = account(snapshot);
  const doc = (await read(key)) || { snapshot, queue: [], aliases: {}, nextId: -1 };
  doc.snapshot = snapshot;
  doc.lastSync = new Date().toISOString();
  await write(key, doc);
  await write('active', { key });
  updateStatus(doc);
  navigator.storage?.persist?.().catch(() => {});
}
export async function localState() {
  if (!initialized)
    initialized = locked(boot).catch((error) => {
      initialized = null;
      throw error;
    });
  await initialized;
  const { doc } = await activeDoc();
  updateStatus(doc);
  return project(doc);
}
export async function resumeAfterLogin() {
  const snapshot = (await apiClient.get('/offline/snapshot')).data;
  const key = account(snapshot);
  await locked(async () => {
    const meta = await read('active');
    const previous = meta?.key ? await read(meta.key) : null;
    if (meta?.key !== key && previous?.queue.length)
      throw new Error(
        'Sign in to the account that owns the pending changes before switching accounts.',
      );
    const doc = (await read(key)) || { snapshot, queue: [], aliases: {}, nextId: -1 };
    doc.snapshot = snapshot;
    doc.lastSync = new Date().toISOString();
    await write(key, doc);
    await write('active', { key });
  });
  initialized = null;
  await localState();
  await synchronize();
}
export async function queueChange(kind, data, entityId, submissionKey) {
  await localState();
  return locked(async () => {
    const { key, doc } = await activeDoc();
    if (submissionKey && doc.queue.some((op) => op.key === submissionKey)) return {};
    const state = project(doc);
    const op = {
      key: submissionKey || crypto.randomUUID(),
      kind,
      data: structuredClone(data),
      entityId,
      at: new Date().toISOString(),
      expected: null,
    };
    if (kind === 'customer-create') op.localCustomerId = doc.nextId--;
    else if (kind === 'customer-update')
      op.expected = structuredClone(
        state.customers.find((c) => c.id === (doc.aliases[entityId] ?? entityId)),
      );
    else if (kind === 'transaction-create') {
      op.localEntryIds = {};
      const roles =
        data.kind === 'Sale'
          ? [
              'Sale',
              ...(data.paidNow > 0 ? ['Payment'] : []),
              ...(data.paidNow < data.amount ? ['Debt'] : []),
            ]
          : [data.kind];
      roles.forEach((role) => {
        op.localEntryIds[role] = doc.nextId--;
      });
    } else
      op.expected = structuredClone(
        state.entries.find((e) => e.id === (doc.aliases[entityId] ?? entityId)),
      );
    applyCommand(structuredClone(state), translate(op, doc.aliases)); // Validate before persisting or reporting success.
    doc.queue.push(op);
    await write(key, doc);
    updateStatus(doc);
    emit();
    return { id: op.localCustomerId };
  });
}
export async function synchronize() {
  if (!navigator.onLine || status.syncing) return;
  try {
    await localState();
  } catch {
    return;
  }
  return locked(async () => {
    const { key, doc } = await activeDoc();
    updateStatus(doc, { syncing: true });
    emit();
    try {
      const fetchSnapshot = async (completedKey) => {
        const snapshot = (await apiClient.get('/offline/snapshot')).data;
        if (account(snapshot) !== key)
          throw Object.assign(
            new Error('Sign in to the account that owns this device workspace.'),
            { status: 401 },
          );
        doc.snapshot = snapshot;
        if (completedKey && doc.queue[0]?.key === completedKey) doc.queue.shift();
        doc.lastSync = new Date().toISOString();
        await write(key, doc);
      };
      await fetchSnapshot();
      while (doc.queue.length) {
        const op = doc.queue[0];
        if (!op.wire) {
          const mapped = translate(op, doc.aliases);
          if (
            [mapped.entityId, mapped.data.customerId, mapped.data.debtId].some(
              (id) => id != null && id < 0,
            )
          )
            throw Object.assign(
              new Error('A related pending record must sync first. Review or cancel this change.'),
              { status: 409 },
            );
          op.wire = {
            key: op.key,
            businessId: doc.snapshot.businessId,
            kind: op.kind,
            entityId: mapped.entityId ?? null,
            data: mapped.data,
            expected: mapped.expected ?? null,
          };
          await write(key, doc);
        }
        try {
          const reply = (await apiClient.post('/offline/sync', op.wire)).data;
          if (op.localCustomerId) doc.aliases[op.localCustomerId] = reply.customerId;
          for (const [role, id] of Object.entries(op.localEntryIds || {}))
            doc.aliases[id] = reply.entryIds[role];
          op.received = true;
          // Persist the receipt before fetching another snapshot. Retries use the same wire payload.
          await write(key, doc);
          await fetchSnapshot(op.key);
        } catch (error) {
          if (error.status && ![401, 403, 429, 503].includes(error.status))
            op.error = error.message;
          throw error;
        }
      }
      updateStatus(doc, { connected: true, needsLogin: false, message: '' });
    } catch (error) {
      if (error.status === 409 && doc.queue[0]) doc.queue[0].error = error.message;
      await write(key, doc);
      updateStatus(doc, {
        connected: !!error.status,
        needsLogin: [401, 403].includes(error.status),
        message: error.message,
      });
    } finally {
      updateStatus(doc, { syncing: false });
      emit();
    }
  });
}
export async function cancelPending(keyToRemove) {
  return locked(async () => {
    const { key, doc } = await activeDoc();
    doc.queue = doc.queue.filter((op) => op.key !== keyToRemove);
    await write(key, doc);
    updateStatus(doc);
    emit();
  });
}
export async function signOutLocal() {
  return locked(async () => {
    const meta = await read('active');
    const doc = meta?.key ? await read(meta.key) : null;
    if (doc?.queue.length)
      throw new Error(
        'Sync or resolve pending changes before signing out. They are only saved on this device.',
      );
    if (meta?.key) await remove(meta.key);
    await write('active', { signedOut: true });
    initialized = null;
    updateStatus(null);
    emit();
  });
}
export async function transactionPage(page, size, filters = {}) {
  const state = await localState();
  let rows = state.entries.filter(
    (e) =>
      (!filters.kind || e.kind === filters.kind) &&
      (!filters.customerId || e.customerId === filters.customerId) &&
      (!filters.excludeDebt || e.kind !== 'Debt') &&
      (!filters.date || e.date === filters.date) &&
      (filters.status === 'Voided'
        ? !!e.voidedAt
        : filters.status === 'Active'
          ? !e.voidedAt
          : true),
  );
  requireValid(validateSearch(filters.keyword));
  const q = filters.keyword?.trim().toLowerCase();
  if (q)
    rows = rows.filter(
      (e) =>
        `${e.notes} ${e.category} ${state.customers.find((c) => c.id === e.customerId)?.name || ''}`
          .toLowerCase()
          .includes(q) || Number(q.replaceAll(',', '')) === e.amount,
    );
  return paginate(rows, page, size);
}
export async function customerPage(page, size, filters = {}) {
  const state = await localState();
  requireValid(validateSearch(filters.keyword));
  const q = filters.keyword?.trim().toLowerCase();
  const rows = state.customers
    .filter(
      (c) =>
        (!q || `${c.name} ${c.email} ${c.phone} ${c.notes}`.toLowerCase().includes(q)) &&
        (filters.status === 'Archived' ? c.archived : !c.archived) &&
        (filters.status === 'Unpaid'
          ? c.outstanding > 0
          : filters.status === 'Paid'
            ? c.outstanding === 0
            : filters.status === 'Overdue'
              ? c.overdue > 0
              : true),
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  return paginate(rows, page, size, rows.reduce((s, c) => s + cents(c.outstanding), 0) / 100);
}
export async function debtPage(id, page, size, filters = {}) {
  const state = await localState();
  const rows = debts(state, id, filters.date || state.today, filters.debtId).filter(
    (d) => filters.status !== 'Unpaid' || d.outstanding > 0,
  );
  return paginate(rows, page, size, rows.reduce((s, d) => s + cents(d.outstanding), 0) / 100);
}
export async function transactionDetails(id) {
  const entry = (await localState()).entries.find((e) => e.id === id);
  if (!entry) throw new Error('Record unavailable on this device. Sync and try again.');
  return entry;
}
export const localReport = async (from, to) => {
  const state = await localState();
  requireValid(validateRange(from, to, state.today));
  return reportFor(state, from, to);
};
export const localAudits = async (page, size) =>
  paginate((await localState()).audits, page, size, 0);
export async function exportLocal(from, to) {
  const state = await localState();
  requireValid(validateRange(from, to, state.today));
  const cell = (value) =>
    '"' +
    String(value ?? '')
      .replace(/^(\s*[=+@-])/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const rows = state.entries.filter((e) => e.kind !== 'Debt' && e.date >= from && e.date <= to);
  const csv = [
    'Id,Date,Type,Customer,Amount,Method,Category,Notes,Status,Void reason',
    ...rows.map((e) =>
      [
        e.id,
        e.date,
        e.kind,
        state.customers.find((c) => c.id === e.customerId)?.name || '',
        e.amount,
        e.method,
        e.category,
        e.notes,
        e.voidedAt ? 'Voided' : e.id < 0 ? 'Pending sync' : 'Active',
        e.voidReason,
      ]
        .map(cell)
        .join(','),
    ),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `negosyo-${from}-${to}.csv`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
