import type { TimelineEvent } from '../types';
import { formatDateTime } from '../utils/format';
import { ROLE_LABEL, STATUS_LABEL } from '../utils/status';

/** History of everything that happened on the case, oldest first. Entries are never edited. */
export default function AuditTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <section className="card p-3 print:hidden">
      <h3 className="mb-2">History ({events.length} entries)</h3>
      <table>
        <thead>
          <tr>
            <th>Date &amp; Time</th>
            <th>Step</th>
            <th>Done By</th>
            <th>Details</th>
            <th>Status After</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id}>
              <td className="whitespace-nowrap">{formatDateTime(event.timestamp)}</td>
              <td>{event.stageTitle}</td>
              <td>
                {event.actorName} ({ROLE_LABEL[event.actorRole] ?? event.actorRole})
              </td>
              <td>{event.description}</td>
              <td>{STATUS_LABEL[event.statusSnapshot] ?? event.statusSnapshot}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
