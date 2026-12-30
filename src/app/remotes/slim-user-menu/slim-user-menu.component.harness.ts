import { ComponentHarness } from '@angular/cdk/testing'
import { SlimMenuItemHarness } from 'src/app/shared/components/slim-menu-item/slim-menu-item.component.harness'

export class OneCXSlimUserMenuHarness extends ComponentHarness {
  static readonly hostSelector = 'app-slim-user-menu'

  getWrapper = this.locatorForOptional('.ocx-user-menu-wrapper-slim')
  getHeader = this.locatorForOptional('.ocx-user-menu-header-slim')
  getHeaderPlus = this.locatorForOptional('.ocx-user-menu-header-slim-plus')
  getHeaderIcon = this.locatorForOptional('.ocx-user-menu-header-slim-icon')
  getItems = this.locatorForAll(SlimMenuItemHarness)

  async isHidden(): Promise<boolean> {
    const wrapperElement = await this.getWrapper()
    if (!wrapperElement) {
      return false
    }

    return (await wrapperElement.getAttribute('hidden')) !== null
  }

  async open() {
    const headerElement = await this.getHeader()
    if (headerElement) {
      await headerElement.click()
    }
  }

  async getHeaderText(): Promise<string | null> {
    const headerElement = await this.getHeader()
    if (!headerElement) {
      return null
    }

    return headerElement.text()
  }

  async openPlus() {
    const headerElement = await this.getHeaderPlus()
    if (headerElement) {
      await headerElement.click()
    }
  }

  async getHeaderPlusText(): Promise<string | null> {
    const headerElement = await this.getHeaderPlus()
    if (!headerElement) {
      return null
    }

    return headerElement.text()
  }
}
