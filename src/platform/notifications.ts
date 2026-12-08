// Drop reminders run on Android. The PWA shows drops on Home without scheduling.
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { liveQuery } from 'dexie'
import { dropNotifications, reminderNotifications } from '../core/notifications'
import { storage } from './storage'

const available = Capacitor.getPlatform() === 'android'
const askedKey = 'dropNotificationPermissionRequested'
const reportError = (error: unknown) => console.warn('Drop notifications:', error)
// Sessions are read too, so finishing a workout re-plans the weekly and idle nudges.
const readSchedule = () => Promise.all([storage.getSettings(), storage.listGoals(), storage.listClearedDrops(), storage.listSessions()])

let scheduling = Promise.resolve()
function reschedule() {
  // Serialize cancel + schedule so a rapid settings change cannot interleave two replacements.
  scheduling = scheduling.then(async () => {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
    const [settings, goals, drops, sessions] = await readSchedule()
    if (!settings.dropSeed) return

    const pending = await LocalNotifications.getPending()
    const reminders = pending.notifications.filter(({ extra }) => typeof extra?.day === 'string')
    if (reminders.length) await LocalNotifications.cancel({ notifications: reminders.map(({ id }) => ({ id })) })

    const now = Date.now()
    const upcoming = [
      ...dropNotifications(now, settings, goals, drops).map((n) => ({ ...n, title: 'A drop landed', body: 'Your workout is ready. Expires at midnight.' })),
      ...reminderNotifications(now, settings, goals, drops, sessions),
    ]
    if (!upcoming.length) return
    await LocalNotifications.schedule({
      notifications: upcoming.map(({ id, day, at, title, body }) => ({
        id,
        title,
        body,
        extra: { day }, // every one of ours carries a day, so the next re-plan cancels it
        schedule: { at, allowWhileIdle: true },
        isExactNotification: false,
      })),
    })
  }).catch(reportError)
}

let requesting: Promise<boolean> | undefined
function requestPermission(automatic: boolean): Promise<boolean> {
  if (!available) return Promise.resolve(false)
  if (requesting) return requesting
  requesting = (async () => {
    if (automatic && await storage.getKv<boolean>(askedKey)) return false
    await storage.setKv(askedKey, true)
    const granted = (await LocalNotifications.checkPermissions()).display === 'granted' ||
      (await LocalNotifications.requestPermissions()).display === 'granted'
    if (granted) reschedule()
    return granted
  })().catch((error) => {
    reportError(error)
    return false
  }).finally(() => { requesting = undefined })
  return requesting
}

export const notifications = {
  available,
  init(openHome: () => void) {
    if (!available) return
    LocalNotifications.addListener('localNotificationActionPerformed', openHome).catch(reportError)
    // The initial emission covers startup. Dexie then observes saved settings, modes and clears.
    liveQuery(readSchedule).subscribe({ next: reschedule, error: reportError })
  },
  async isGranted() {
    if (!available) return false
    try {
      return (await LocalNotifications.checkPermissions()).display === 'granted'
    } catch (error) {
      reportError(error)
      return false
    }
  },
  requestPermission: () => requestPermission(false),
  /** Asks once, never again if declined. Home calls it so reminders work from day one. */
  askOnce: () => requestPermission(true),
}
