import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { t, useLanguage } from '@/i18n';

// Monday morning brings last week's receipt, and the first of the month the
// last month's. Planned on the phone, only once the user has allowed
// notifications for the evening reminder; never asked for on their own.
const WEEK_ID = 'receipt-week';
const MONTH_ID = 'receipt-month';
const CHANNEL = 'streak';

async function plan() {
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  // The same identifier replaces what was planned before, so this can run on
  // every launch without piling them up.
  await Notifications.scheduleNotificationAsync({
    identifier: WEEK_ID,
    content: {
      title: t('receipt.notification.weekTitle'),
      body: t('receipt.notification.weekBody'),
      data: { kind: 'receipt', period: 'week' },
    },
    // Weekdays count from Sunday as 1, so Monday is 2.
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 2, hour: 9, minute: 30, channelId: CHANNEL },
  });
  await Notifications.scheduleNotificationAsync({
    identifier: MONTH_ID,
    content: {
      title: t('receipt.notification.monthTitle'),
      body: t('receipt.notification.monthBody'),
      data: { kind: 'receipt', period: 'month' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 1, hour: 10, minute: 0, channelId: CHANNEL },
  });
}

async function cancel() {
  await Promise.all([
    Notifications.cancelScheduledNotificationAsync(WEEK_ID),
    Notifications.cancelScheduledNotificationAsync(MONTH_ID),
  ]);
}

// Keeps the receipt notifications planned while signed in. `allowed` changes
// when the user turns the evening reminder on, which is when permission
// is usually given.
export function useReceiptReminders(signedIn: boolean, allowed: boolean) {
  // Planned notifications carry their words, so a new language plans them again.
  const language = useLanguage();
  useEffect(() => {
    (signedIn ? plan() : cancel()).catch(() => {});
  }, [signedIn, allowed, language]);
}

// A tapped receipt notification opens the period that just ended.
export function openFromReceiptNotification(data: Record<string, unknown> | undefined): boolean {
  if (data?.kind !== 'receipt') return false;
  router.push({ pathname: '/receipt', params: { period: data.period === 'month' ? 'month' : 'week', offset: '1' } });
  return true;
}
