import { Capacitor } from '@capacitor/core'
import { WidgetBridgePlugin } from 'capacitor-widget-bridge'
import { liveQuery } from 'dexie'
import { buildWidgetState } from '../core/widget'
import { storage } from './storage'

const available = Capacitor.getPlatform() === 'android'
const reportError = (error: unknown) => console.warn('Drop widget:', error)
const readWidgetState = async () => {
  const inputs = await Promise.all([storage.getSettings(), storage.listGoals(), storage.listDrops(), storage.listSessions()])
  return buildWidgetState(Date.now(), ...inputs)
}

let registration: Promise<void> | undefined
function register() {
  // The plugin keeps this list in memory. The persisted flag only records success.
  registration ??= WidgetBridgePlugin.setRegisteredWidgets({ widgets: ['com.vinzy0.tower.DropWidget'] })
    .then(async ({ results }) => {
      if (!results) throw new Error('Widget registration failed')
      await storage.markWidgetRegistered().catch(reportError)
    })
    .catch((error) => {
      registration = undefined
      throw error
    })
  return registration
}

let writing = Promise.resolve()
function publish(state: ReturnType<typeof buildWidgetState>) {
  writing = writing.then(async () => {
    await register()
    const { results } = await WidgetBridgePlugin.setItem({ key: 'state', group: 'TowerWidget', value: JSON.stringify(state) })
    if (!results) throw new Error('Widget state write failed')
    await WidgetBridgePlugin.reloadAllTimelines()
  }).catch(reportError)
}

let started = false
export const widget = {
  available,
  init() {
    if (!available || started) return
    started = true
    register().catch(reportError)
    // Observe startup, settings and mode changes, workouts, and synced or deleted history.
    liveQuery(readWidgetState).subscribe({ next: publish, error: reportError })
  },
  async requestWidget() {
    if (!available) return false
    try {
      await register()
      await writing
      return (await WidgetBridgePlugin.requestWidget()).results
    } catch (error) {
      reportError(error)
      return false
    }
  },
}
