import type { LoginCredentials } from '@olivierzal/heatzy-api'
import type { DriverSetting } from '@olivierzal/homey-kit/manifest'
import type HomeySettings from 'homey/lib/HomeySettings'
import { getErrorMessage } from '@olivierzal/homey-kit'
import {
  type HTMLValueElement,
  booleanOptions,
  createInput,
  createLabel,
  createSelect,
  getButton,
  getDetails,
  getDiv,
  getFieldset,
  parseFormValue,
} from '@olivierzal/homey-kit/dom'
import {
  homeyApiDelete,
  homeyApiGet,
  homeyApiPost,
  homeyApiPut,
  homeyCallback,
  homeyConfirm,
  watchSettingsFreshness,
} from '@olivierzal/homey-kit/settings'
import {
  type DirtyGate,
  createDirtyGate,
  fireAndForget,
  runWebview,
  trySetDocumentLanguage,
} from '@olivierzal/homey-kit/webview'

import type { AuthenticationResult } from '../types/api.mts'
import type { DeviceSettings, Settings } from '../types/device-settings.mts'

// Runtime floor: esbuild lowers syntax to es2020, but runtime APIs must
// stay ≤ es2023 — no iterator helpers, no Object.groupBy: the Homey
// mobile app requires iOS 16.4 or later (App Store, 2026-08-11) and
// this page only ever gets that system WebKit.

const commonElementTypes = new Set(['checkbox', 'dropdown'])

interface PageContext {
  readonly credentialsGate: DirtyGate
  readonly elements: PageElements
  readonly gate: DirtyGate
  readonly homey: HomeySettings
  readonly state: PageState
}

interface PageElements {
  readonly applySettings: HTMLButtonElement
  readonly authenticate: HTMLButtonElement
  readonly authentication: HTMLDetailsElement
  readonly devices: HTMLFieldSetElement
  readonly emptyAccount: HTMLDivElement
  readonly login: HTMLFieldSetElement
  readonly pairingPending: HTMLDivElement
  readonly refreshSettings: HTMLButtonElement
  readonly resetCredentials: HTMLButtonElement
  readonly settingsCommon: HTMLDivElement
}

interface PageState {
  deviceSettings: DeviceSettings
  flatDeviceSettings: Record<string, unknown>
  passwordElement: HTMLInputElement | null
  usernameElement: HTMLInputElement | null
}

interface StoredCredentials {
  password?: string | null
  username?: string | null
}

// Mobile keyboards mangle the email username: iOS autocapitalizes and
// autocorrects it, and autocomplete appends a trailing space. The hints
// disable that, and the login path trims what slips through.
const applyCredentialHints = (
  input: HTMLInputElement,
  credentialKey: keyof LoginCredentials,
): void => {
  if (credentialKey === 'password') {
    input.autocomplete = 'current-password'
    return
  }
  input.autocomplete = 'username'
  input.autocapitalize = 'none'
  input.spellcheck = false
}

const getPageElements = (): PageElements => ({
  applySettings: getButton('apply_settings_common'),
  authenticate: getButton('authenticate'),
  authentication: getDetails('authentication'),
  devices: getFieldset('devices'),
  emptyAccount: getDiv('empty_account'),
  login: getFieldset('login'),
  pairingPending: getDiv('pairing_pending'),
  refreshSettings: getButton('refresh_settings_common'),
  resetCredentials: getButton('reset_credentials'),
  settingsCommon: getDiv('settings_common'),
})

const alertMessage = async (
  homey: HomeySettings,
  message: unknown,
): Promise<void> => {
  try {
    await homey.alert(getErrorMessage(message))
  } catch {
    // The alert channel itself is best-effort
  }
}

const createGroupElement = (
  parentElement: HTMLElement,
  valueElement: HTMLValueElement,
  title: string,
): void => {
  const divElement = document.createElement('div')
  divElement.classList.add('homey-form-group')
  divElement.append(createLabel(valueElement, title, 'homey-form-label'))
  parentElement.append(divElement)
}

// The grouped view collapses across devices: a setting equal on every
// device shows its value, a divergent one shows blank.
const flattenDeviceSettings = (
  deviceSettings: DeviceSettings,
): Record<string, unknown> => {
  const grouped = new Map<string, Set<unknown>>()
  for (const settings of Object.values(deviceSettings)) {
    for (const [id, value] of Object.entries(settings)) {
      const values = grouped.get(id) ?? new Set()
      values.add(value)
      grouped.set(id, values)
    }
  }
  const flat: Record<string, unknown> = {}
  for (const [id, values] of grouped) {
    flat[id] = values.size === 1 ? [...values][0] : null
  }
  return flat
}

// Identity rides `dataset`, never an encoded id: splitting an id on a
// separator breaks the day a setting id contains it (com.melcloud form).
const settingIdOf = (element: HTMLSelectElement): string | undefined =>
  element.dataset.settingId

const refreshCommonSetting = (
  element: HTMLSelectElement,
  flatDeviceSettings: Record<string, unknown>,
): void => {
  const id = settingIdOf(element)
  if (id === undefined) {
    return
  }
  const value = flatDeviceSettings[id]
  element.value =
    typeof value === 'boolean' || typeof value === 'string' ? String(value) : ''
}

const commonSettingElements = (elements: PageElements): HTMLSelectElement[] => [
  ...elements.settingsCommon.querySelectorAll('select'),
]

const fetchDeviceSettings = async (
  homey: HomeySettings,
): Promise<DeviceSettings> =>
  homeyApiGet<DeviceSettings>(homey, '/settings/devices')

const storeDeviceSettings = (
  state: PageState,
  deviceSettings: DeviceSettings,
): void => {
  state.deviceSettings = deviceSettings
  state.flatDeviceSettings = flattenDeviceSettings(deviceSettings)
}

// A divergent baseline (`null`) is never equal to a chosen value, so the
// one comparison covers both the untouched and the divergent select.
// The reader coerces a finite numeric string to a number, and every
// control here is a select whose values are the manifest's dropdown ids
// (strings on the wire): those ids stay words, held by
// tests/unit/device-settings-contract.test.ts.
const buildSettingsBody = ({
  elements,
  state,
}: Pick<PageContext, 'elements' | 'state'>): Settings => {
  const settings: Record<string, unknown> = {}
  for (const element of commonSettingElements(elements)) {
    const id = settingIdOf(element)
    const value = parseFormValue(element)
    if (
      id !== undefined &&
      value !== null &&
      value !== state.flatDeviceSettings[id]
    ) {
      settings[id] = value
    }
  }
  return settings
}

// Shows the stored settings, the choices in `pending` apart.
const refreshCommonSettings = (
  { elements, gate, state }: PageContext,
  pending: Settings = {},
): void => {
  const shown = { ...state.flatDeviceSettings, ...pending }
  for (const element of commonSettingElements(elements)) {
    refreshCommonSetting(element, shown)
  }
  // Repopulating realigns the form with the stored settings — re-evaluate
  // so Apply reflects what is left to send.
  gate.markSaved()
}

const updateDeviceSettings = (state: PageState, body: Settings): void => {
  for (const [id, value] of Object.entries(body)) {
    for (const driverSettings of Object.values(state.deviceSettings)) {
      driverSettings[id] = value
    }
    state.flatDeviceSettings[id] = value
  }
}

const pushDeviceSettings = async (
  context: PageContext,
  body: Settings,
): Promise<void> => {
  const { homey, state } = context
  try {
    await homeyApiPut(homey, '/settings/devices', body)
  } catch (error) {
    await alertMessage(homey, error)
    return
  }
  updateDeviceSettings(state, body)
  // The form shows what was saved, whatever the updates read while the
  // request was out: two of them can answer in the wrong order, and an
  // older value left standing would read as a choice of the user's.
  refreshCommonSettings(context)
  await alertMessage(homey, homey.__('settings.success'))
}

const applyDeviceSettings = async (context: PageContext): Promise<void> => {
  // The gate's `isActionable` arms Apply only on a non-empty body —
  // never re-derive that invariant here.
  const body = buildSettingsBody(context)
  await context.gate.runBusy(async () => pushDeviceSettings(context, body))
}

const generateCredential = (
  { elements }: PageContext,
  driverSettings: Partial<Record<string, DriverSetting[]>>,
  credential: { key: keyof LoginCredentials; value: string | null | undefined },
): HTMLInputElement | null => {
  const loginSetting = driverSettings.login?.find(
    ({ id: settingId }) => settingId === credential.key,
  )
  if (loginSetting === undefined) {
    return null
  }
  const { id, placeholder, title, type } = loginSetting
  const valueElement = createInput({
    className: 'homey-form-input',
    id,
    placeholder,
    type,
    value: credential.value ?? null,
  })
  applyCredentialHints(valueElement, credential.key)
  createGroupElement(elements.login, valueElement, title)
  return valueElement
}

const generateCommonSettings = (
  context: PageContext,
  driverSettings: Partial<Record<string, DriverSetting[]>>,
): void => {
  const { elements, homey, state } = context
  const optionSettings = driverSettings.options ?? []
  for (const { id, title, type, values } of optionSettings) {
    if (!commonElementTypes.has(type)) {
      continue
    }

    // The DOM id (label linkage) stays suffixed to avoid colliding
    // with the page's own ids; the setting identity rides `dataset`.
    const valueElement = createSelect(
      `${id}__settings`,
      values ?? booleanOptions((key) => homey.__(key)),
      'homey-form-select',
    )
    valueElement.dataset.settingId = id
    // Every control feeds the dirty check that gates Apply.
    context.gate.wire([valueElement])
    createGroupElement(elements.settingsCommon, valueElement, title)
    refreshCommonSetting(valueElement, state.flatDeviceSettings)
  }
}

// The credentials section folds once signed in; the device settings
// stay hidden until then, so a signed-out page shows only the
// expanded credentials.
// A settings page has a user in front of it, so a rejection becomes an
// alert rather than the dev-tools surface a widget would use.
const alertRejection =
  (homey: HomeySettings) =>
  (error: unknown): void => {
    fireAndForget(alertMessage(homey, error))
  }

const setAuthenticatedState = (
  elements: PageElements,
  isAuthenticated: boolean,
): void => {
  elements.authentication.open = !isAuthenticated
  elements.devices.hidden = !isAuthenticated
}

// Answers the route's verdict, or `null` once the failure has been
// alerted — keeping the try around the request alone, so nothing the
// caller does afterwards can be mistaken for a transport failure.
const postSession = async (
  homey: HomeySettings,
  credentials: LoginCredentials,
): Promise<AuthenticationResult | null> => {
  try {
    return await homeyApiPost<AuthenticationResult>(
      homey,
      '/sessions',
      credentials,
    )
  } catch (error) {
    await alertMessage(homey, error)
    return null
  }
}

// The two account hints under the device settings legend, each the
// explanation of blank device settings for its own condition: an account
// listing no radiator the app can read, or one listing radiators none of
// which is in Homey yet.
const applyAccountHints = (
  elements: PageElements,
  {
    isAccountEmpty,
    isPairingPending,
  }: Pick<AuthenticationResult, 'isAccountEmpty' | 'isPairingPending'>,
): void => {
  elements.emptyAccount.hidden = !isAccountEmpty
  elements.pairingPending.hidden = !isPairingPending
}

// What the user hears after an accepted sign-in, the most explanatory
// first. Degrading is not going silent: the server accepted the sign-in,
// so the account stays signed in and the page opens — but a device list
// the library should have refreshed and that never arrived is said
// here, the only place the user hears about it, and it explains any
// empty or pending list better than the hints would. An account that
// lists nothing is told so, where a pairing wizard could offer nothing;
// one that lists radiators none of which is in Homey yet is sent to
// that wizard, where the blank device settings would leave it guessing.
const postLoginMessage = (
  homey: HomeySettings,
  { isAccountEmpty, isDeviceListStale, isPairingPending }: AuthenticationResult,
): string | null => {
  if (isDeviceListStale) {
    return homey.__('settings.authenticate.staleDevices')
  }
  if (isAccountEmpty) {
    return homey.__('settings.authenticate.emptyAccount')
  }
  if (isPairingPending) {
    return homey.__('settings.devices.none')
  }
  return null
}

const pushCredentials = async (
  context: PageContext,
  credentials: LoginCredentials,
): Promise<void> => {
  const { elements, homey } = context
  const result = await postSession(homey, credentials)
  if (result === null) {
    return
  }
  setAuthenticatedState(elements, true)
  applyAccountHints(elements, result)
  const message = postLoginMessage(homey, result)
  if (message !== null) {
    await alertMessage(homey, message)
  }
}

// An empty credential can only produce the failure alert, so sign-in
// arms only when the form could actually sign in; the caller hands
// over initialized consts, so the construction-time recompute may run
// the predicate safely (fields not built yet read as empty — the
// sign-in button starts greyed).
const createCredentialsGate = (
  elements: PageElements,
  state: PageState,
): DirtyGate =>
  createDirtyGate({
    applyElement: elements.authenticate,
    fieldsetElements: [elements.login],
    refreshElements: [elements.resetCredentials],
    isActionable: (): boolean =>
      (state.usernameElement?.value ?? '').trim() !== '' &&
      (state.passwordElement?.value ?? '') !== '',
  })

const authenticate = async (context: PageContext): Promise<void> => {
  const { homey, state } = context
  // Trimmed: mobile autocomplete appends a space after the email.
  const username = (state.usernameElement?.value ?? '').trim()
  const password = state.passwordElement?.value ?? ''
  if (username === '' || password === '') {
    await alertMessage(homey, homey.__('settings.authenticate.failure'))
    return
  }
  await context.credentialsGate.runBusy(async () =>
    pushCredentials(context, { password, username } satisfies LoginCredentials),
  )
}

const pushLogOut = async (context: PageContext): Promise<void> => {
  const { elements, homey, state } = context
  try {
    await homeyApiDelete(homey, '/sessions')
  } catch (error) {
    await alertMessage(homey, error)
    return
  }
  if (state.passwordElement !== null) {
    state.passwordElement.value = ''
  }
  // A programmatic clear fires no input event — re-evaluate by hand so
  // sign-in greys on the emptied form.
  context.credentialsGate.recompute()
  setAuthenticatedState(elements, false)
}

const logOut = async (context: PageContext): Promise<void> => {
  const { homey } = context
  if (
    !(await homeyConfirm(homey, homey.__('settings.authenticate.resetConfirm')))
  ) {
    return
  }
  await context.credentialsGate.runBusy(async () => pushLogOut(context))
}

// A failed probe reads as "nothing to explain": the hints are
// explanations, never a reason for the page to fail.
const probeHint = async (request: Promise<boolean>): Promise<boolean> => {
  try {
    return await request
  } catch {
    return false
  }
}

const refreshAccountHints = async ({
  elements,
  homey,
}: PageContext): Promise<void> => {
  const [isAccountEmpty, isPairingPending] = await Promise.all([
    probeHint(homeyApiGet<boolean>(homey, '/sessions/empty')),
    probeHint(homeyApiGet<boolean>(homey, '/devices/pending')),
  ])
  applyAccountHints(elements, { isAccountEmpty, isPairingPending })
}

// What Apply would send stays the user's until they press it. Judged once
// the answer is in, so a choice made while it was read counts too.
const refreshFromDeviceUpdate = async (context: PageContext): Promise<void> => {
  const deviceSettings = await fetchDeviceSettings(context.homey)
  const pending = buildSettingsBody(context)
  storeDeviceSettings(context.state, deviceSettings)
  refreshCommonSettings(context, pending)
}

const addEventListeners = (context: PageContext): void => {
  const { elements, homey } = context
  elements.authenticate.addEventListener('click', () => {
    fireAndForget(authenticate(context), alertRejection(homey))
  })
  elements.resetCredentials.addEventListener('click', () => {
    fireAndForget(logOut(context), alertRejection(homey))
  })
  elements.applySettings.addEventListener('click', () => {
    fireAndForget(applyDeviceSettings(context), alertRejection(homey))
  })
  elements.refreshSettings.addEventListener('click', () => {
    refreshCommonSettings(context)
  })
  // Device syncs refresh the grouped values live, like the manual
  // refresh button but without the tap, and without its reset of the
  // choices not applied yet. Only a paired device emits one,
  // so the account hints are not re-judged here (the answer would be
  // known, at a probe per radiator per sync cycle).
  homey.on('deviceupdate', () => {
    fireAndForget(refreshFromDeviceUpdate(context), alertRejection(homey))
  })
  // The app pushes this whenever its account counts move — the only
  // moments the hints can change: the restored session's first sync
  // landing after the page opened, a radiator added, one leaving the
  // account.
  homey.on('accountupdate', () => {
    fireAndForget(refreshAccountHints(context), alertRejection(homey))
  })
}

// The persisted username/password (the lib's SettingManager writes them
// into homey.settings) so the credential fields show the signed-in
// account instead of empty placeholders. A failed read is alerted and
// leaves the fields empty: the page still builds.
const fetchStoredCredentials = async (
  homey: HomeySettings,
): Promise<StoredCredentials> => {
  let settings: StoredCredentials | null = null
  try {
    settings = await homeyCallback<StoredCredentials | null>((callback) => {
      homey.get(callback)
    })
  } catch (error) {
    await alertMessage(homey, error)
  }
  return settings ?? {}
}

const buildSections = async (context: PageContext): Promise<void> => {
  const { homey, state } = context
  const [driverSettings, credentials] = await Promise.all([
    homeyApiGet<Partial<Record<string, DriverSetting[]>>>(
      homey,
      '/settings/drivers',
    ),
    fetchStoredCredentials(homey),
  ])
  state.usernameElement = generateCredential(context, driverSettings, {
    key: 'username',
    value: credentials.username,
  })
  state.passwordElement = generateCredential(context, driverSettings, {
    key: 'password',
    value: credentials.password,
  })
  context.credentialsGate.wire(
    [state.usernameElement, state.passwordElement].filter(
      (element) => element !== null,
    ),
  )
  storeDeviceSettings(state, await fetchDeviceSettings(homey))
  generateCommonSettings(context, driverSettings)
  // Re-evaluate both gates once the sections are built; the credentials
  // pass also re-arms sign-in for prefilled fields.
  context.gate.markSaved()
  context.credentialsGate.markSaved()
}

// The session read decides what the page shows; a signed-in account also
// gets its account hints — toggled only, never alerted: a boot is not a
// sign-in, and a hint stands until the account's counts move.
const applySessionState = async (context: PageContext): Promise<void> => {
  const { elements, homey } = context
  const isAuthenticated = await homeyApiGet<boolean>(homey, '/sessions')
  setAuthenticatedState(elements, isAuthenticated)
  if (isAuthenticated) {
    await refreshAccountHints(context)
  }
}

const init = async (homey: HomeySettings): Promise<void> => {
  // A refetch issued by the boot check replaces this document: nothing
  // to build on the one being torn down.
  if (await watchSettingsFreshness(homey)) {
    return
  }
  const elements = getPageElements()
  const state: PageState = {
    deviceSettings: {},
    flatDeviceSettings: {},
    passwordElement: null,
    usernameElement: null,
  }
  const context: PageContext = {
    credentialsGate: createCredentialsGate(elements, state),
    elements,
    // `elements` and `state` are initialized consts here, so the
    // construction-time recompute may run the predicate safely (an
    // empty state builds an empty body — Apply starts greyed).
    gate: createDirtyGate({
      applyElement: elements.applySettings,
      fieldsetElements: [elements.devices],
      refreshElements: [elements.refreshSettings],
      // Arming through the request builder (com.melcloud widget form):
      // an unchanged or emptied field is omitted from the body, so
      // Apply arms only when pressing it would send something.
      isActionable: (): boolean =>
        Object.keys(buildSettingsBody({ elements, state })).length > 0,
    }),
    homey,
    state,
  }
  await trySetDocumentLanguage(async () =>
    homeyApiGet<string>(homey, '/language'),
  )
  await buildSections(context)
  addEventListeners(context)
  await applySessionState(context)
}

// The overlay must end whatever happens: `runWebview` bounds the work
// against a deadline that REJECTS (a hung fetch must surface, not
// resolve into a half-built page) and calls `homey.ready()` either way.
// The failure is alerted AFTER the overlay closes, so the alert is not
// competing with it.
const runPage = async (homey: HomeySettings): Promise<void> => {
  const { error, hasFailed } = await runWebview(homey, init(homey), {
    timeoutMessage: 'Timed out while loading the settings page',
  })
  if (hasFailed) {
    await alertMessage(homey, error)
  }
}

/**
 * Entry point called by the page's inline `onHomeyReady` poll once the
 * bundle global is up (the IIFE `globalName` carries it).
 * @param homey - The Homey settings webview SDK instance.
 */
export const start = (homey: HomeySettings): void => {
  fireAndForget(runPage(homey), alertRejection(homey))
}
