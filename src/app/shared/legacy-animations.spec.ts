// src/app/shared/legacy-animations.spec.ts
import { ANIMATION_MODULE_TYPE } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideLegacyAnimations, provideTestNoopAnimations } from './legacy-animations'

describe('legacy-animations', () => {
  afterEach(() => {
    TestBed.resetTestingModule()
  })

  it('should provide browser animations via provideLegacyAnimations', () => {
    const providers = provideLegacyAnimations()

    expect(Array.isArray(providers)).toBe(true)
    expect(providers.length).toBeGreaterThan(0)

    TestBed.configureTestingModule({
      providers: [providers]
    })

    expect(TestBed.inject(ANIMATION_MODULE_TYPE)).toBe('BrowserAnimations')
  })

  it('should provide noop animations via provideTestNoopAnimations', () => {
    const providers = provideTestNoopAnimations()

    expect(Array.isArray(providers)).toBe(true)
    expect(providers.length).toBeGreaterThan(0)

    TestBed.configureTestingModule({
      providers: [providers]
    })

    expect(TestBed.inject(ANIMATION_MODULE_TYPE)).toBe('NoopAnimations')
  })
})
