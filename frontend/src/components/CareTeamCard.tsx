import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getStaff } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import type { UserSummary } from '../types';
import { ROLE_LABEL } from '../utils/status';

/** Lists every active doctor, billing staff member and insurance agent, so staff can check who is registered. */
export default function CareTeamCard({ currentUserId }: { currentUserId: number }) {
  const [staff, setStaff] = useState<UserSummary[] | null>(null);

  useEffect(() => {
    getStaff()
      .then(setStaff)
      .catch((err) => {
        setStaff([]);
        toast.error(getErrorMessage(err, 'Could not load the care team'));
      });
  }, []);

  return (
    <section>
      <h2 className="mb-2">Care Team ({staff?.length ?? 0} people)</h2>
      {staff === null ? (
        <p>Loading...</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Email</th>
              <th>Organisation</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className={s.id === currentUserId ? 'bg-yellow-50' : ''}>
                <td>
                  {s.fullName}
                  {s.id === currentUserId ? ' (you)' : ''}
                </td>
                <td>{ROLE_LABEL[s.role]}</td>
                <td>{s.email}</td>
                <td>{s.departmentOrOrg ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
