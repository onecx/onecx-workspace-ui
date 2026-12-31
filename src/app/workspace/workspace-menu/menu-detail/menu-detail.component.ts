import { ChangeDetectionStrategy, Component, EventEmitter, inject, OnChanges, Output, input } from '@angular/core'
import { Location } from '@angular/common'
import {
  DefaultValueAccessor,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators
} from '@angular/forms'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { firstValueFrom, catchError, map, of, Subject, takeUntil } from 'rxjs'

import { AutoCompleteModule } from 'primeng/autocomplete'
import { ButtonModule } from 'primeng/button'
import { CheckboxModule } from 'primeng/checkbox'
import { DialogModule } from 'primeng/dialog'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { SelectButtonModule } from 'primeng/selectbutton'
import { SelectItem } from 'primeng/api'
import { SelectModule } from 'primeng/select'
import { TabsModule } from 'primeng/tabs'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'

import {
  CreateMenuItem,
  MenuItem,
  WorkspaceMenuItem,
  MenuItemAPIService,
  UpdateMenuItemRequest,
  Microfrontend,
  WorkspaceProductAPIService,
  Target
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'

import { ChangeMode } from '../menu.component'
import { IconService } from '../services/iconservice'
import { MenuInternComponent } from '../menu-intern/menu-intern.component'

type I18N = { [key: string]: string }
type LanguageItem = SelectItem & { data: string }
export type MenuURL = Microfrontend & { mfePath?: string; product?: string; isSpecial?: boolean }
interface AutoCompleteCompleteEvent {
  originalEvent: Event
  query: string
}
// trim the value (string!) of a form control before passes to the control
const original = DefaultValueAccessor.prototype.registerOnChange
DefaultValueAccessor.prototype.registerOnChange = function (fn) {
  return original.call(this, (value) => {
    const trimmed = value.trim()
    return fn(trimmed)
  })
}

@Component({
  selector: 'app-menu-detail',
  standalone: true,
  imports: [
    AutoCompleteModule,
    ButtonModule,
    CheckboxModule,
    DialogModule,
    FloatLabelModule,
    FormsModule,
    InputTextModule,
    ReactiveFormsModule,
    SelectButtonModule,
    SelectModule,
    TabsModule,
    TooltipModule,
    TranslateModule,
    // components
    MenuInternComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu-detail.component.html',
  styleUrls: ['./menu-detail.component.scss']
})
export class MenuDetailComponent implements OnChanges {
  private readonly user = inject(UserService)
  private readonly icon = inject(IconService)
  private readonly menuApi = inject(MenuItemAPIService)
  private readonly wProductApi = inject(WorkspaceProductAPIService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)

  public readonly workspaceId = input<string>()
  public readonly menuItemOrg = input<WorkspaceMenuItem>()
  public readonly menuItems = input<WorkspaceMenuItem[]>()
  public readonly parentItems = input<SelectItem[]>([])
  readonly changeMode = input<ChangeMode>('VIEW')
  readonly displayDetailDialog = input(false)
  readonly displayDeleteDialog = input(false)
  @Output() displayDetailDialogChange: EventEmitter<boolean> = new EventEmitter()
  @Output() displayDeleteDialogChange: EventEmitter<boolean> = new EventEmitter()
  @Output() dataChanged: EventEmitter<boolean> = new EventEmitter()

  private readonly destroy$ = new Subject()
  public menuItemForm: FormGroup
  public dateFormat = 'short'
  public selectedTabIndex = '0'
  public menuItem: MenuItem | undefined
  public iconItems: SelectItem[] = [] // default value is empty
  public scopeItems: SelectItem[]
  private readonly posPattern = '[0-9]{1,9}'
  public mfeMap: Map<string, MenuURL> = new Map()
  public mfeItems!: MenuURL[]
  public filteredMfes: MenuURL[] = []
  // language settings and preview
  public languagesAvailable: LanguageItem[] = []
  public languagesDisplayed: LanguageItem[] = []
  public languagesUsed = new Array<string>()
  public languageNames: I18N = {
    de: 'Deutsch',
    en: 'English',
    es: 'Español',
    fr: 'Français',
    it: 'Italiano',
    pl: 'Polski',
    sk: 'Slovak'
  }

  constructor() {
    this.dateFormat = this.user.lang$.getValue() === 'de' ? 'dd.MM.yyyy HH:mm:ss' : 'M/d/yy, hh:mm:ss a'
    this.iconItems.push(...this.icon.icons.map((i) => ({ label: i, value: i })))
    this.iconItems.sort(Utils.dropDownSortItemsByLabel)
    this.scopeItems = [
      { label: 'APP', value: 'APP' },
      { label: 'PAGE', value: 'PAGE' },
      { label: 'WORKSPACE', value: 'WORKSPACE' }
    ]
    this.menuItemForm = new FormGroup({
      parentItemId: new FormControl(null),
      key: new FormControl(null, [Validators.required, Validators.minLength(2), Validators.maxLength(100)]),
      name: new FormControl(null, [Validators.required, Validators.minLength(2), Validators.maxLength(100)]),
      badge: new FormControl(null),
      scope: new FormControl(null),
      position: new FormControl(null, [
        Validators.required,
        Validators.maxLength(9),
        Validators.pattern(this.posPattern)
      ]),
      disabled: new FormControl<boolean>(false),
      external: new FormControl<boolean>(false),
      target: new FormControl(null),
      url: new FormControl(null, [Validators.maxLength(255)]),
      description: new FormControl(null, [Validators.maxLength(255)])
    })
  }

  public ngOnChanges(): void {
    if (this.displayDetailDialog()) {
      this.selectedTabIndex = '0'
      this.languagesDisplayed = []
      this.menuItemForm.reset()
      this.cleanupMfeUrls() // remove special entries
      this.loadMfeUrls() // load first time only
      const changeMode = this.changeMode()
      if (changeMode === 'VIEW') this.menuItemForm.disable()
      if (changeMode === 'CREATE') {
        const menuItemOrg = this.menuItemOrg()
        this.menuItem = {
          parentItemId: menuItemOrg?.id,
          position: menuItemOrg ? this.getMaxChildrenPosition(menuItemOrg) : 0,
          disabled: false,
          external: false,
          target: Target.Self
        } as MenuItem
        this.fillForm(this.menuItem)
      } else this.getMenuItem().catch((err) => console.error(err)) // edit
    }
  }

  public getMaxChildrenPosition(item: WorkspaceMenuItem): number {
    if (!item.children || item.children?.length === 0) return 0
    else return (item.children.at(-1)?.position ?? 0) + 1
  }

  private async getMenuItem() {
    const menuItemOrg = this.menuItemOrg()
    if (menuItemOrg?.id) {
      const menuItem$ = this.menuApi.getMenuItemById({ menuItemId: menuItemOrg.id }).pipe(
        catchError((err) => {
          this.msgService.error({ summaryKey: 'DIALOG.MENU.MENU_ITEM_NOT_FOUND' })
          console.error('getMenuItemById', err)
          return of(undefined)
        })
      )
      this.menuItem = await firstValueFrom(menuItem$)
      if (this.menuItem) this.fillForm(this.menuItem)
    }
  }

  private fillForm(item: MenuItem) {
    this.menuItemForm.reset()
    this.menuItemForm.patchValue({ ...item, url: this.prepareUrlList(item.url) })
    this.adjustExternalLinkCheckbox(item.url)
  }

  /**
   * Prepare URL object to be displayed and extend the item list for specific entries:
   * 1. If URL exists then search for existing mfe with best match of base path
   *    In case the original URL was extended (with suffix) then create a new item for it
   * 2. If url is http address or unknown => add a specific item for it
   * 3. Add an empty item on top (to clean the field by selection = no url)
   */
  private prepareUrlList(url?: string): MenuURL | null {
    let item: MenuURL | null = null
    let itemCreated = false
    if (url?.match(/^(http|https)/g)) {
      item = { mfePath: url, product: 'MENU_ITEM.URL.HTTP', isSpecial: true }
      itemCreated = true
    } else if (url) {
      // search for mfe with best match of base path
      const match = this.searchMfeForBasePathMatch(url)
      item = match[0]
      itemCreated = match[1]
    }
    if (item && itemCreated) this.mfeItems.unshift(item) // add the new one on top
    return url ? item : this.mfeItems[0]
  }
  // remove special entries from list
  private cleanupMfeUrls() {
    this.mfeItems = this.mfeItems?.filter((mfe) => !mfe.isSpecial)
  }
  private searchMfeForBasePathMatch(url: string): [MenuURL, boolean] {
    let item: MenuURL | null = null
    let maxLength = 0
    let itemCreated = false
    // looking for URL match on MFEs
    for (const mfeItem of this.mfeItems) {
      const bp = mfeItem.mfePath!
      // perfect match
      if (url === bp) {
        item = mfeItem
        break
      }
      // if URL was extended then create such specific item with best match
      if (url?.toLowerCase().startsWith(bp.toLowerCase()) && maxLength < bp.length) {
        item = { ...mfeItem, isSpecial: true }
        item.mfePath = url
        maxLength = bp.length // remember length for finding the best match
        itemCreated = true
      }
    }
    // no match
    if (!item) {
      const type = url === '/' ? 'ROOT' : 'UNKNOWN'
      item = {
        mfePath: url,
        product: 'MENU_ITEM.URL.' + type + '.PRODUCT',
        isSpecial: true
      }
      itemCreated = true
    }
    return [item, itemCreated]
  }

  /***************************************************************************
   * CLOSE
   **************************************************************************/
  public onCloseDialog(): void {
    //if (this.menuItemOrg)
    this.dataChanged.emit(false)
  }

  /***************************************************************************
   * SAVE => CREATE + UPDATE
   **************************************************************************/
  public onMenuSave(): void {
    if (!this.menuItemForm.valid) {
      console.error('invalid form', this.menuItemForm)
      return
    }
    if (this.menuItem) {
      if (this.menuItemForm.controls['url'].value instanceof Object)
        this.menuItem.url = this.menuItemForm.controls['url'].value.mfePath
      else this.menuItem.url = this.menuItemForm.controls['url'].value
      this.getFormValues()
      this.getI18nValues()
    }
    const changeMode = this.changeMode()
    if (changeMode === 'CREATE') {
      this.menuApi
        .createMenuItemForWorkspace({
          createMenuItem: { ...this.menuItem, id: undefined, workspaceId: this.workspaceId() } as CreateMenuItem
        })
        .subscribe({
          next: () => {
            this.msgService.success({ summaryKey: 'ACTIONS.CREATE.MESSAGE.MENU_CREATE.OK' })
            this.dataChanged.emit(true)
          },
          error: (err) => {
            this.msgService.error({ summaryKey: 'ACTIONS.CREATE.MESSAGE.MENU_CREATE.NOK' })
            console.error('createMenuItemForWorkspace', err)
          }
        })
    }
    const menuItemOrg = this.menuItemOrg()
    if (changeMode === 'EDIT' && menuItemOrg?.id) {
      this.menuApi
        .updateMenuItem({
          menuItemId: menuItemOrg?.id,
          updateMenuItemRequest: this.menuItem as UpdateMenuItemRequest
        })
        .subscribe({
          next: () => {
            this.msgService.success({ summaryKey: 'ACTIONS.EDIT.MESSAGE.MENU.OK' })
            this.dataChanged.emit(true)
          },
          error: (err) => {
            this.msgService.error({ summaryKey: 'ACTIONS.EDIT.MESSAGE.MENU.NOK' })
            console.error('updateMenuItem', err)
          }
        })
    }
  }
  private getI18nValues() {
    if (this.menuItem && this.languagesDisplayed.length > 0) {
      const i18n: I18N = {}
      for (const l of this.languagesDisplayed) {
        if (l.data !== '') i18n[l.value] = l.data
      }
      this.menuItem.i18n = i18n
    }
  }
  private getFormValues() {
    if (this.menuItem) {
      this.menuItem.parentItemId = this.menuItemForm.controls['parentItemId'].value
      this.menuItem.key = this.menuItemForm.controls['key'].value
      this.menuItem.name = this.menuItemForm.controls['name'].value
      this.menuItem.badge = this.menuItemForm.controls['badge'].value
      this.menuItem.scope = this.menuItemForm.controls['scope'].value
      this.menuItem.position = this.menuItemForm.controls['position'].value
      this.menuItem.disabled = this.menuItemForm.controls['disabled'].value
      this.menuItem.external = this.menuItemForm.controls['external'].value
      this.menuItem.target = this.menuItemForm.controls['target'].value
      this.menuItem.description = this.menuItemForm.controls['description'].value
    }
  }

  public onTabChange(e: string | number | undefined): void {
    this.selectedTabIndex = typeof e === 'number' ? e.toString() : (e as string)
    this.prepareLanguagePanel()
  }

  /**
   * LANGUAGE
   */
  public prepareLanguagePanel(): void {
    if (this.languagesDisplayed.length > 0) return
    //
    // prepare i18n panel: load defaults
    this.languagesDisplayed = [
      { label: this.languageNames['de'], value: 'de', data: '' },
      { label: this.languageNames['en'], value: 'en', data: '' }
    ]
    this.languagesAvailable = [
      { label: this.languageNames['es'], value: 'es', data: '' },
      { label: this.languageNames['fr'], value: 'fr', data: '' },
      { label: this.languageNames['it'], value: 'it', data: '' },
      { label: this.languageNames['pl'], value: 'pl', data: '' },
      { label: this.languageNames['sk'], value: 'sk', data: '' }
    ]
    if (this.menuItem?.i18n) {
      for (const k in this.menuItem?.i18n) {
        if (this.languagesDisplayed.filter((l) => l.value === k).length === 0) this.onAddLanguage(k)
      }
      for (const l of this.languagesDisplayed) {
        if (this.menuItem?.i18n[l.value]) l.data = this.menuItem?.i18n[l.value]
      }
      this.languagesDisplayed.sort(Utils.dropDownSortItemsByLabel)
    }
  }
  public onRemoveLanguage(val: string) {
    if (this.languagesDisplayed.length === 0) return
    let lang = this.languagesDisplayed.find((l) => l.value === val)
    if (lang)
      if (['de', 'en'].includes(lang.value)) {
        lang.data = ''
      } else {
        this.languagesAvailable.push(lang)
        lang = this.languagesAvailable.find((l) => l.value === val)
        if (lang) lang.data = ''
        this.languagesAvailable.sort(Utils.dropDownSortItemsByLabel)
        this.languagesDisplayed = this.languagesDisplayed.filter((l) => l.value !== val)
      }
  }
  public onAddLanguage(val: string): void {
    const lang = this.languagesAvailable.find((l) => l.value === val)
    if (lang) this.languagesDisplayed.push(lang)
    this.languagesAvailable = this.languagesAvailable.filter((l) => l.value !== val)
  }
  public getLanguageLabel(val: any): string | undefined {
    if (this.languagesDisplayed.length > 0) {
      const lang = this.languagesDisplayed.find((l) => l.value === val)
      return lang?.label ?? undefined
    }
    return undefined
  }
  public displayLanguageField(lang: string) {
    return !this.languagesDisplayed.some((l) => l.value === lang)
  }

  /**
   * LOAD Microfrontends from registered products (if not yet done)
   **/
  private loadMfeUrls(): void {
    if (this.mfeItems?.length > 0) return
    this.mfeItems = [{ mfePath: '', product: 'MENU_ITEM.URL.EMPTY' }]
    firstValueFrom(
      this.wProductApi
        .getProductsByWorkspaceId({ id: this.workspaceId()! })
        .pipe(
          map((products) => {
            if (products?.length > 0) {
              for (const p of products) {
                if (p.microfrontends) {
                  for (const mfe of p.microfrontends) {
                    this.mfeItems.push({
                      ...mfe,
                      mfePath: Location.joinWithSlash(p.baseUrl ?? '', mfe.basePath ?? ''),
                      product: p.displayName!,
                      isSpecial: false
                    })
                  }
                }
              }
              this.mfeItems.sort(this.sortMfesByPath)
            }
          }),
          catchError((err) => {
            console.error('getProductsByWorkspaceId', err)
            return of([] as SelectItem[])
          })
        )
        .pipe(takeUntil(this.destroy$))
    )
  }
  public sortMfesByPath(a: MenuURL, b: MenuURL): number {
    return (a.mfePath ?? '').localeCompare(b.mfePath ?? '')
  }

  /**
   * EVENTS on URL field
   **/
  // on open dropdown list: show all paths
  public onDropdownClick(ev: any): void {
    this.filteredMfes = [...this.mfeItems] // trigger change event
  }
  // on select item: change the url
  public onSelect(ev: any): void {
    this.adjustExternalLinkCheckbox(ev.value?.mfePath)
  }

  // inkremental filtering: search path with current value after key up
  public onKeyUpUrl(ev: Event): void {
    if (ev.target) {
      const elem = ev.target as HTMLInputElement
      this.onFilterPaths({ query: elem.value } as AutoCompleteCompleteEvent)
    }
  }
  public onClearUrl(ev?: Event): void {
    ev?.stopPropagation()
    this.menuItemForm.controls['url'].setValue(this.mfeItems[0])
    this.adjustExternalLinkCheckbox()
  }

  // the opening of a URL in a new TAB requires the URL - manage here if not exist:
  public adjustExternalLinkCheckbox(url?: string) {
    if (url) {
      this.menuItemForm.controls['external'].enable()
      this.menuItemForm.controls['target'].enable()
    } else {
      this.menuItemForm.controls['external'].setValue(false) // reset
      this.menuItemForm.controls['external'].disable()
      this.menuItemForm.controls['target'].disable()
    }
  }
  /**
   * FILTER URL (query = field value)
   *   try to filter with best match with this exception:
   *     a) empty query => list all
   */
  public onFilterPaths(ev: AutoCompleteCompleteEvent): void {
    let query = ev?.query ?? undefined
    if (!query) {
      if (this.menuItemForm.controls['url'].value instanceof Object)
        query = this.menuItemForm.controls['url'].value.mfePath
      else query = this.menuItemForm.controls['url'].value
    }
    this.filteredMfes = this.filterUrl(query) // this split fixed a sonar complexity issue
    this.adjustExternalLinkCheckbox(query)
  }

  private filterUrl(query: string): MenuURL[] {
    let filtered: MenuURL[] = []
    if (!query || query === '') {
      filtered = this.mfeItems // exception a)
    } else {
      for (const mfeItem of this.mfeItems) {
        if (
          query.toLowerCase().startsWith(mfeItem.mfePath!.toLowerCase()) ||
          mfeItem.mfePath?.toLowerCase().startsWith(query.toLowerCase())
        ) {
          filtered.push(mfeItem)
        }
      }
    }
    return filtered
  }
}
