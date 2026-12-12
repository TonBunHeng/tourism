import { Megaphone, Send, CalendarClock, Users } from 'lucide-react';
import { useLanguage } from '../../i18n';

export default function AnnouncementsStats({ stats = {} }) {
  const { t } = useLanguage();
  const total = Number(stats.total || 0);
  const sent = Number(stats.sent || 0);
  const scheduled = Number(stats.scheduled || 0);
  const recipients = Number(stats.recipients || 0);

  const cards = [
    {
      label: t('announcements.statTotal', 'Total Announcements'),
      value: total.toLocaleString(),
      subtext: t('announcements.subtextTotal', 'All time'),
      icon: Megaphone,
      color: 'text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]',
      bg: 'bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]',
    },
    {
      label: t('announcements.statSent', 'Sent'),
      value: sent.toLocaleString(),
      subtext: t('announcements.subtextSent', 'Delivered to inboxes'),
      icon: Send,
      color: 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]',
      bg: 'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]',
    },
    {
      label: t('announcements.statScheduled', 'Scheduled'),
      value: scheduled.toLocaleString(),
      subtext: t('announcements.subtextScheduled', 'Waiting to go out'),
      icon: CalendarClock,
      color: 'text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]',
      bg: 'bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]',
    },
    {
      label: t('announcements.statRecipients', 'Inboxes Reached'),
      value: recipients.toLocaleString(),
      subtext: t('announcements.subtextRecipients', 'Across all sent announcements'),
      icon: Users,
      color: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]',
      bg: 'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
      {cards.map((stat, index) => {
        const IconComponent = stat.icon;
        return (
          <div
            key={index}
            className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-4 shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-medium truncate">
                  {stat.label}
                </p>
                <p className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1 tracking-tight">
                  {stat.value}
                </p>
              </div>
              <div className={`p-2 rounded-md shrink-0 ${stat.bg}`}>
                <IconComponent className={`w-4 h-4 md:w-5 md:h-5 ${stat.color}`} />
              </div>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-2">
              {stat.subtext}
            </p>
          </div>
        );
      })}
    </div>
  );
}
