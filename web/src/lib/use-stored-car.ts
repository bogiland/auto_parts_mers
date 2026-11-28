// Выбранная машина из куки — для клиентских форм. Читается через useSyncExternalStore:
// на сервере и при гидратации пусто, сразу после неё — значение из куки, без setState в эффекте.
import { useSyncExternalStore } from "react";

import { storedCarLabel } from "@/lib/selected-car-shared";

const subscribe = () => () => {};

export function useStoredCarLabel(): string {
  return useSyncExternalStore(subscribe, storedCarLabel, () => "");
}
