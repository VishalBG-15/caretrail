import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { adminActivate, adminApprove, adminDeactivate, adminListUsers, adminResetPassword } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AdminUser, TemporaryPassword } from '../types';
import { ACCOUNT_STATUS_LABEL, ROLE_LABEL } from '../utils/status';
import { notifyCasesChanged } from '../utils/events';
import Modal from '../components/Modal';

type Filter = 'ALL' | 'PENDING' | 'RESET' | 'STAFF' | 'PATIENTS';

const STATUS_COLOR = {
  PENDING_APPROVAL: 'text-orange-600 font-bold',
  ACTIVE: 'text-green-700',
  DISABLED: 'text-red-700',
};

/** Admin home: approve staff sign-ups, deactivate or re-activate accounts, and issue temporary passwords. */
export default function AdminPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [issued, setIssued] = useState<TemporaryPassword | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await adminListUsers());
    } catch (err) {
      setUsers([]);
      toast.error(getErrorMessage(err, 'Could not load users'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Runs one admin action on a user, then updates that row in the table.
  const run = async (target: AdminUser, action: (id: number) => Promise<AdminUser>, doneMessage: string) => {
    setBusyId(target.id);
    try {
      const updated = await action(target.id);
      setUsers((prev) => (prev ?? []).map((u) => (u.id === updated.id ? updated : u)));
      toast.success(doneMessage);
      notifyCasesChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const resetPassword = async (target: AdminUser) => {
    if (!window.confirm(`Reset the password of ${target.fullName}? Their current password will stop working.`)) return;
    setBusyId(target.id);
    try {
      const result = await adminResetPassword(target.id);
      setIssued(result);
      setUsers((prev) => (prev ?? []).map((u) => (u.id === target.id ? { ...u, passwordResetRequested: false } : u)));
      toast.success('Temporary password created.');
      notifyCasesChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const all = users ?? [];
  const pending = all.filter((u) => u.status === 'PENDING_APPROVAL');
  const resets = all.filter((u) => u.passwordResetRequested);
  const shown = all.filter((u) => {
    if (filter === 'PENDING') return u.status === 'PENDING_APPROVAL';
    if (filter === 'RESET') return u.passwordResetRequested;
    if (filter === 'STAFF') return u.role !== 'PATIENT';
    if (filter === 'PATIENTS') return u.role === 'PATIENT';
    return true;
  });

  const filters: { key: Filter; label: string }[] = [
    { key: 'ALL', label: `All (${all.length})` },
    { key: 'PENDING', label: `Waiting for approval (${pending.length})` },
    { key: 'RESET', label: `Password reset requests (${resets.length})` },
    { key: 'STAFF', label: `Staff (${all.filter((u) => u.role !== 'PATIENT').length})` },
    { key: 'PATIENTS', label: `Patients (${all.filter((u) => u.role === 'PATIENT').length})` },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1>Admin Dashboard</h1>
        <p className="text-sm text-gray-700">
          Welcome, {user?.fullName}. Approve new staff, deactivate accounts and reset forgotten passwords.
        </p>
      </div>

      <table>
        <thead>
          <tr>
            <th>Total Users</th>
            <th>Waiting for Approval</th>
            <th>Password Reset Requests</th>
            <th>Deactivated</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="text-lg font-bold">{all.length}</td>
            <td className="text-lg font-bold">{pending.length}</td>
            <td className="text-lg font-bold">{resets.length}</td>
            <td className="text-lg font-bold">{all.filter((u) => u.status === 'DISABLED').length}</td>
          </tr>
        </tbody>
      </table>

      <h2>Users</h2>
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button key={f.key} type="button" onClick={() => setFilter(f.key)} className={filter === f.key ? 'btn-primary' : 'btn-secondary'}>
            {f.label}
          </button>
        ))}
      </div>

      {users === null ? (
        <p>Loading users...</p>
      ) : shown.length === 0 ? (
        <p className="card p-4">No users in this list.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Email</th>
              <th>Organisation / Specialty</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => {
              const isMe = u.id === user?.id;
              const busy = busyId === u.id;
              return (
                <tr key={u.id} className={u.status === 'PENDING_APPROVAL' || u.passwordResetRequested ? 'bg-yellow-50' : ''}>
                  <td>
                    {u.fullName}
                    {isMe ? ' (you)' : ''}
                  </td>
                  <td>{ROLE_LABEL[u.role]}</td>
                  <td>{u.email}</td>
                  <td>
                    {u.departmentOrOrg ?? '-'}
                    {u.specialty ? ` / ${u.specialty}` : ''}
                  </td>
                  <td>
                    <span className={STATUS_COLOR[u.status]}>{ACCOUNT_STATUS_LABEL[u.status]}</span>
                    {u.passwordResetRequested && <div className="text-xs font-bold text-orange-600">Asked for a password reset</div>}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {u.status === 'PENDING_APPROVAL' && (
                        <>
                          <button type="button" className="btn-success" disabled={busy}
                                  onClick={() => run(u, adminApprove, `${u.fullName} approved. They can log in now.`)}>
                            Approve
                          </button>
                          <button type="button" className="btn-secondary text-red-700" disabled={busy}
                                  onClick={() => run(u, adminDeactivate, `${u.fullName}'s sign-up was rejected.`)}>
                            Reject
                          </button>
                        </>
                      )}
                      {u.status === 'ACTIVE' && !isMe && (
                        <button type="button" className="btn-secondary text-red-700" disabled={busy}
                                onClick={() => run(u, adminDeactivate, `${u.fullName} was deactivated.`)}>
                          Deactivate
                        </button>
                      )}
                      {u.status === 'DISABLED' && (
                        <button type="button" className="btn-secondary" disabled={busy}
                                onClick={() => run(u, adminActivate, `${u.fullName} was activated.`)}>
                          Activate
                        </button>
                      )}
                      {u.status === 'ACTIVE' && !isMe && (
                        <button type="button" className={u.passwordResetRequested ? 'btn-warning' : 'btn-secondary'} disabled={busy}
                                onClick={() => resetPassword(u)}>
                          Reset Password
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <Modal
        open={issued !== null}
        onClose={() => setIssued(null)}
        title="Temporary password"
        subtitle="This is shown only once. Give it to the user in person or by phone."
        footer={
          <button type="button" className="btn-primary" onClick={() => setIssued(null)}>
            Done
          </button>
        }
      >
        {issued && (
          <div className="space-y-2 text-sm">
            <p>
              User: <b>{issued.fullName}</b> ({issued.email})
            </p>
            <p>
              Temporary password:{' '}
              <code className="border border-gray-400 bg-gray-100 px-2 py-1 text-base font-bold">{issued.temporaryPassword}</code>
            </p>
            <p className="text-gray-700">When they log in with it, they will be asked to choose their own password.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
