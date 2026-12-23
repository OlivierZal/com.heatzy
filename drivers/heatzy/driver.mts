import type PairSession from 'homey/lib/PairSession'
import {
  type LoginCredentials,
  AuthenticationError,
  Mode,
  Product,
  RegistrySyncError,
} from '@olivierzal/heatzy-api'

import type { CapabilitiesOptionsValues } from '../../types/bases.mts'
import type {
  CapabilitiesOptions,
  SetCapabilities,
} from '../../types/capabilities.mts'
import { Driver } from '../../lib/homey.mts'
import type HeatzyDevice from './device.mts'

// Capabilities Homey can write back to the wire — the
// capability-listener write surface.
export const SETTABLE_CAPABILITIES: readonly (keyof SetCapabilities)[] = [
  'derog_time',
  'heater_operation_mode',
  'locked',
  'onoff',
  'onoff.timer',
  'onoff.window_detection',
  'target_temperature',
  'target_temperature.eco',
  'thermostat_mode',
]

// A flow card's argument is named after the capability's root: the id
// before the first dot (`onoff.timer` → `onoff`).
const getArg = (capability: string): string => capability.replace(/\..*/v, '')

/**
 * Runtime capability options per generation: the mode vocabularies
 * differ (comfort −1/−2 exist from V4 up, presence is Pro-only), so
 * pairing details and device init both derive them from the product.
 * @param product - Product generation of the device.
 * @returns The complete option objects, keyed by capability.
 */
export const getCapabilitiesOptions = (
  product: Product,
): CapabilitiesOptions => {
  const values: CapabilitiesOptionsValues<Mode>[] = [
    { id: Mode.comfort, title: { en: 'Comfort', fr: 'Confort' } },
    ...(product >= Product.v4
      ? [
          {
            id: Mode.comfortMinus1,
            title: { en: 'Comfort -1°C', fr: 'Confort -1°C' },
          },
          {
            id: Mode.comfortMinus2,
            title: { en: 'Comfort -2°C', fr: 'Confort -2°C' },
          },
        ]
      : []),
    { id: Mode.eco, title: { en: 'Eco', fr: 'Éco' } },
    {
      id: Mode.frostProtection,
      title: { en: 'Frost protection', fr: 'Hors-gel' },
    },
    { id: Mode.stop, title: { en: 'Off', fr: 'Désactivé' } },
  ]
  const derogationValues: CapabilitiesOptionsValues<
    CapabilitiesOptions['heater_operation_mode']['values'][number]['id']
  >[] = [
    ...(product >= Product.pro
      ? ([
          {
            id: 'presence',
            title: { en: 'Presence detection', fr: 'Détection de présence' },
          },
        ] as const)
      : []),
    { id: 'boost', title: 'Boost' },
    { id: 'vacation', title: { en: 'Vacation', fr: 'Vacances' } },
    { id: 'off', title: { en: 'Off', fr: 'Désactivé' } },
  ]
  return {
    heater_operation_mode: { values: derogationValues },
    operational_state: { values },
    thermostat_mode: { values },
  }
}

/**
 * The capability set a device of the given generation must carry:
 * V1 exposes the mode only, V2/V4 add derogations, timer and lock,
 * Glow adds temperatures, Pro adds its measures and detections.
 * @param product - Product generation of the device.
 * @returns The required capability ids.
 */
export const getRequiredCapabilities = (product: Product): string[] => [
  'onoff',
  'thermostat_mode',
  ...(product >= Product.v2
    ? [
        'locked',
        'onoff.timer',
        'heater_operation_mode',
        'derog_end',
        'derog_time',
      ]
    : []),
  ...(product >= Product.glow
    ? ['measure_temperature', 'target_temperature', 'target_temperature.eco']
    : []),
  ...(product >= Product.pro
    ? [
        'alarm_presence',
        'measure_humidity',
        'onoff.window_detection',
        'operational_state',
      ]
    : []),
]

export default class HeatzyDriver extends Driver {
  declare public readonly getDevices: () => HeatzyDevice[]

  public override async onInit(): Promise<void> {
    this.#registerFlowListeners()
    await Promise.resolve()
  }

  public override async onPair(session: PairSession): Promise<void> {
    session.setHandler('showView', async (view) => {
      if (view !== 'loading') {
        return
      }
      if (this.homey.app.api.isAuthenticated()) {
        await session.showView('list_devices')
        return
      }
      await session.showView('login')
    })
    this.#registerLoginHandler(session)
    session.setHandler('list_devices', async () => this.#discoverDevices())
    await Promise.resolve()
  }

  public override async onRepair(session: PairSession): Promise<void> {
    this.#registerLoginHandler(session)
    await Promise.resolve()
  }

  async #discoverDevices(): Promise<
    {
      capabilities: string[]
      capabilitiesOptions: CapabilitiesOptions
      data: { id: string }
      name: string
    }[]
  > {
    await Promise.resolve()
    return this.homey.app.api.registry
      .getDevices()
      .map(({ id, name, product }) => ({
        capabilities: getRequiredCapabilities(product),
        capabilitiesOptions: getCapabilitiesOptions(product),
        data: { id },
        name,
      }))
  }

  #registerActionListener(capability: string): void {
    this.homey.flow
      .getActionCard(`${capability}_action`)
      .registerRunListener(
        async (
          args: Record<string, unknown> & {
            device: {
              triggerCapabilityListener: (
                key: string,
                value: unknown,
              ) => Promise<void>
            }
          },
        ) => {
          await args.device.triggerCapabilityListener(
            capability,
            args[getArg(capability)],
          )
        },
      )
  }

  #registerConditionListener(capability: string): void {
    this.homey.flow
      .getConditionCard(`${capability}_condition`)
      .registerRunListener(
        (
          args: Record<string, unknown> & {
            device: { getCapabilityValue: (key: string) => unknown }
          },
        ) => {
          const value = args.device.getCapabilityValue(capability)
          return typeof value === 'string' || typeof value === 'number'
            ? value === args[getArg(capability)]
            : value
        },
      )
  }

  // Run listeners are wired for exactly the cards the app manifest
  // declares, so a missing card is a contract break, never a swallowed
  // throw.
  #registerFlowListeners(): void {
    const { actions = [], conditions = [] } = this.homey.manifest.flow ?? {}
    const conditionIds = new Set(conditions.map(({ id }) => id))
    const actionIds = new Set(actions.map(({ id }) => id))
    for (const capability of this.manifest.capabilities) {
      if (conditionIds.has(`${capability}_condition`)) {
        this.#registerConditionListener(capability)
      }
      if (actionIds.has(`${capability}_action`)) {
        this.#registerActionListener(capability)
      }
    }
  }

  #registerLoginHandler(session: PairSession): void {
    session.setHandler('login', async (data: LoginCredentials) => {
      // The settings page's own guard, held here for the wizard: mobile
      // autocomplete appends a space after the email address, and Heatzy
      // answers an empty field as a malformed form, which is no refusal
      // of the credentials and would read below as Heatzy not answering.
      const credentials = { ...data, username: data.username.trim() }
      if (credentials.username === '' || credentials.password === '') {
        return false
      }
      try {
        await this.homey.app.api.authenticate(credentials)
        return true
      } catch (error) {
        return this.#toLoginVerdict(error)
      }
    })
  }

  // What the wizard answers to a sign-in that failed: `false` for
  // refused credentials, `true` for an accepted one, and anything else
  // thrown in the user's language.
  #toLoginVerdict(error: unknown): boolean {
    if (error instanceof AuthenticationError) {
      return false
    }
    // The library enforces a registry sync AFTER the server accepted
    // the sign-in and wraps that failure as its own TYPE: a
    // `RegistrySyncError` means the account IS signed in, so pairing
    // continues to the device list instead of failing the wizard.
    // Anything else is a login failure — consulting the session here
    // read "signed in" on a transport failure over a pre-existing live
    // session.
    if (error instanceof RegistrySyncError) {
      return true
    }
    // Homey words `false` as wrong credentials, which nobody said here.
    throw new Error(this.homey.__('settings.authenticate.unanswered'), {
      cause: error,
    })
  }
}
