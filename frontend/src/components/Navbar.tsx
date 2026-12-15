import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { adminListUsers, listCases } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { onCasesChanged } from '../utils/events';
import { nextActionLabel, ROLE_LABEL } from '../utils/status';

interface Notice {
  key: string;
  text: string;
  link: string;
  linkText: string;
}

/** Simple top bar: app name, links, a notifications list and the logged-in user. */
export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // Load what is waiting for this user: cases for most roles, sign-ups and reset requests for the admin.
  const refresh = useCallback(() => {
    if (!user || user.mustChangePassword) return;
    if (user.role === 'ADMIN') {
      adminListUsers()
        .then((users) =>
          setNotices(
            users
              .filter((u) => u.status === 'PENDING_APPROVAL' || u.passwordResetRequested)
              .map((u) => ({
                key: `user-${u.id}`,
                text: u.status === 'PENDING_APPROVAL' ? `wants to join as ${ROLE_LABEL[u.role]}` : 'asked for a password reset',
                link: '/dashboard',
                linkText: u.fullName,
              })),
          ),
        )
        .catch(() => setNotices([]));
      return;
    }
    listCases()
      .then((cases) =>
        setNotices(
          cases
            .filter((c) => c.awaitingMyAction)
            .map((c) => ({
              key: `case-${c.id}`,
              text: `${nextActionLabel(user.role, c.status, c.paymentStatus)} (${c.patientName})`,
              link: `/cases/${c.id}`,
              linkText: c.caseCode,
            })),
        ),
      )
      .catch(() => setNotices([]));
  }, [user]);

  useEffect(() => {
    refresh();
    setShowNotifications(false);
  }, [refresh, location.pathname]);

  useEffect(() => {
    const off = onCasesChanged(refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      off();
      window.clearInterval(timer);
    };
  }, [refresh]);

  if (!user) return null;

  return (
    <header className="bg-blue-800 text-white print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-2">
        <Link to="/dashboard" className="text-lg font-bold text-white no-underline">
          CareTrail
        </Link>
        <span className="text-sm text-blue-200">ABC General Hospital</span>

        <Link to="/dashboard" className="text-sm text-white">
          Dashboard
        </Link>

        <div className="relative">
          <button type="button" className="text-sm text-white underline" onClick={() => setShowNotifications((v) => !v)}>
            Notifications ({notices.length})
          </button>
          {showNotifications && (
            <div className="absolute left-0 z-50 mt-1 w-80 border border-gray-400 bg-white text-gray-900">
              {notices.length === 0 ? (
                <p className="p-2 text-sm">Nothing waiting for you.</p>
              ) : (
                <ul>
                  {notices.map((n) => (
                    <li key={n.key} className="border-b border-gray-200 p-2 text-sm">
                      <Link to={n.link}>{n.linkText}</Link> - {n.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-3 text-sm">
          <span>
            Logged in as <b>{user.fullName}</b> ({ROLE_LABEL[user.role]}
            {user.specialty ? `, ${user.specialty}` : ''})
          </span>
          <Link to="/change-password" className="text-white">
            Change Password
          </Link>
          <button type="button" className="btn-secondary py-0.5" onClick={logout}>
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
