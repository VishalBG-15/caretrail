import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { changePassword } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';

/** Lets the logged-in user set a new password. Required after logging in with a temporary password. */
export default function ChangePasswordPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const forced = user?.mustChangePassword ?? false;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('The new password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('The two new passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await changePassword({ currentPassword, newPassword });
      await refreshUser();
      toast.success('Your password has been changed.');
      navigate('/dashboard');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <h1>Change Password</h1>
      {forced && (
        <p className="mt-2 border border-orange-400 bg-orange-50 p-2 text-sm text-orange-800">
          You logged in with a temporary password from the admin. Choose your own password to continue.
        </p>
      )}
      <form onSubmit={submit} className="card mt-4 space-y-3 p-4">
        <div>
          <label className="label" htmlFor="cp-current">{forced ? 'Temporary password' : 'Current password'}</label>
          <input id="cp-current" type="password" required className="input" value={currentPassword}
                 onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
        </div>
        <div>
          <label className="label" htmlFor="cp-new">New password (at least 8 characters)</label>
          <input id="cp-new" type="password" required minLength={8} className="input" value={newPassword}
                 onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
        </div>
        <div>
          <label className="label" htmlFor="cp-confirm">New password again</label>
          <input id="cp-confirm" type="password" required minLength={8} className="input" value={confirmPassword}
                 onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Change Password'}
          </button>
          {!forced && (
            <button type="button" className="btn-secondary" onClick={() => navigate('/dashboard')}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
