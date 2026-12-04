import { createContext, getOwner, install, useContext } from "@barqjs/core";

import type { ConfirmHostProps } from "./confirm.tsx";
import type { ModalHostProps } from "./modals.tsx";

/** The `classes` of the hosts `confirm()` and `openModal()` mount, as `<ArcProvider>` set them. */
export interface ArcHostSettings {
  confirm?: ConfirmHostProps;
  modals?: ModalHostProps;
}

const HostSettingsContext = createContext<ArcHostSettings>({}, "ArcHostSettings");

export function provideArcHostSettings(settings: () => ArcHostSettings): void {
  const owner = getOwner();
  if (owner !== null) install(owner, HostSettingsContext, settings);
}

export function useArcHostSettings(): () => ArcHostSettings {
  return useContext(HostSettingsContext);
}
