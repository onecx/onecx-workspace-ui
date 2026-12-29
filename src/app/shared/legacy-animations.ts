import { Provider } from '@angular/core'
import { provideAnimations, provideNoopAnimations } from '@angular/platform-browser/animations'

export function provideTestNoopAnimations(): Provider[] {
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  return provideNoopAnimations()
}

export function provideLegacyAnimations(): Provider[] {
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  return provideAnimations()
}
