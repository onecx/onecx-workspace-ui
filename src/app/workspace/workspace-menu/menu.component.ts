import {
  Component,
  inject,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  DestroyRef,
  ChangeDetectorRef,
  input
} from '@angular/core'
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop'
import { AsyncPipe, Location } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { RouterModule } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { catchError, combineLatest, finalize, map, Observable, Subject, of, switchMap } from 'rxjs'
import { saveAs } from 'file-saver'

import { ButtonModule } from 'primeng/button'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputGroupAddonModule } from 'primeng/inputgroupaddon'
import { InputGroupModule } from 'primeng/inputgroup'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { SelectButtonModule } from 'primeng/selectbutton'
import { SelectItem, TreeNode } from 'primeng/api'
import { TooltipModule } from 'primeng/tooltip'
import { TreeTable, TreeTableModule, TreeTableNodeExpandEvent } from 'primeng/treetable'

import { getLocation } from '@onecx/accelerator'
import { Action, AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { PortalPageComponent } from '@onecx/angular-utils'
import { PortalMessageService, UserService, WorkspaceService } from '@onecx/angular-integration-interface'

import {
  Assignment,
  AssignmentAPIService,
  CreateAssignmentRequest,
  ImagesInternalAPIService,
  MenuItemAPIService,
  RefType,
  Workspace,
  WorkspaceAPIService,
  WorkspaceMenuItem,
  WorkspaceRole,
  WorkspaceRolesAPIService
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { MenuStateService } from './services/menu-state.service'

import { MenuDeleteComponent } from './menu-delete/menu-delete.component'
import { MenuDetailComponent } from './menu-detail/menu-detail.component'
import { MenuImportComponent } from './menu-import/menu-import.component'
import { MenuPreviewComponent } from './menu-preview/menu-preview.component'

export type ChangeMode = 'VIEW' | 'CREATE' | 'EDIT' | 'COPY' | 'DELETE'
export type RoleAssignments = { [key: string]: string | undefined } // assignment id or undefined
export type MenuItemNodeData = WorkspaceMenuItem & {
  first: boolean
  last: boolean
  level: number
  prevId: string
  gotoUrl: string
  positionPath: string
  roles: RoleAssignments
  node: TreeNode
}
export type UsedLanguage = { lang: string; count: number }
export type ExtendedSelectItem = SelectItem & { tooltip: string }
type Column = { name: string; headerKey: string; tooltipKey: string; css?: string }

@Component({
  selector: 'app-menu',
  standalone: true,
  imports: [
    AsyncPipe,
    AngularAcceleratorModule,
    ButtonModule,
    FloatLabelModule,
    FormsModule,
    InputGroupAddonModule,
    InputGroupModule,
    InputTextModule,
    MessageModule,
    RouterModule,
    SelectButtonModule,
    TooltipModule,
    TranslateModule,
    TreeTableModule,
    // components
    MenuDeleteComponent,
    MenuDetailComponent,
    MenuImportComponent,
    MenuPreviewComponent,
    PortalPageComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.scss']
})
export class MenuComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef)
  private readonly location = inject(Location)
  private readonly assApi = inject(AssignmentAPIService)
  private readonly menuApi = inject(MenuItemAPIService)
  private readonly workspaceApi = inject(WorkspaceAPIService)
  private readonly wRoleApi = inject(WorkspaceRolesAPIService)
  private readonly imageApi = inject(ImagesInternalAPIService)
  private readonly workspaceService = inject(WorkspaceService)
  private readonly stateService = inject(MenuStateService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)
  private readonly user = inject(UserService)
  private readonly cdr = inject(ChangeDetectorRef)

  public readonly name = input.required<
    string // workspace name inherited from parent component (path parameter)
  >() // workspace name inherited from parent component (path parameter)
  public Object = Object
  public Utils = Utils
  private readonly destroy$ = new Subject()
  // data
  public workspace$!: Observable<Workspace | undefined>
  public workspace?: Workspace
  public workspaceName = ''
  public wRoles: WorkspaceRole[] = []
  public wRolesFiltered: WorkspaceRole[] = []
  public wAssignments: Assignment[] = []
  public menuNodes: TreeNode[] = []
  public menuItems: WorkspaceMenuItem[] | undefined
  public menuItem: WorkspaceMenuItem | undefined
  public parentItems!: SelectItem[]
  public usedLanguages: Map<string, number> = new Map()
  // dialog
  public actions$: Observable<Action[]> | undefined
  public loadingWorkspace = false
  public loadingMenu = false
  public loadingRoles = false
  public exceptionKey: string | undefined = undefined
  public changeMode: ChangeMode = 'VIEW'
  public displayDetailDialog = false
  public displayDeleteDialog = false
  public displayMenuImport = false
  public displayMenuPreview = false
  public displayRoles = false
  public myPermissions = new Array<string>() // permissions of the user
  public treeTableContentSwitchValue = 'DETAILS'
  public treeTableExpandSwitchValue = 'COLLAPSE'
  public treeFrozenColumns: Column[]
  public treeDetailColumns: Column[]
  public treeTableContentSwitchItems$: Observable<ExtendedSelectItem[]> | undefined
  public treeTableExpandSwitchItems$: Observable<ExtendedSelectItem[]> | undefined
  public treeNodeLabelSwitchItems: SelectItem[] = []
  public treeNodeLabelSwitchValue = 'NAME'
  public treeNodeLabelSwitchValueOrg = '' // prevent bug in PrimeNG SelectButton
  public treeFilteredRows = 0
  public currentLogoUrl: string | undefined = undefined
  public roleColumnFilterValue: string[] = []
  public readonly permissionEndpointExist = toSignal(
    Utils.doesEndpointExist(this.workspaceService, 'onecx-permission', 'onecx-permission-ui', 'workspace'),
    { initialValue: false }
  )
  public readonly permissionUrl = toSignal(
    toObservable(this.permissionEndpointExist).pipe(
      switchMap((exists) =>
        exists
          ? this.workspaceService.getUrl('onecx-permission', 'onecx-permission-ui', 'workspace', {
              'workspace-name': this.workspaceName
            })
          : of(undefined)
      )
    )
  )

  constructor() {
    const state = this.stateService.getState()
    this.menuItems = state.workspaceMenuItems // reestablish menu state

    // translate and collect permissions
    Promise.all([
      this.user.hasPermission('MENU#VIEW'),
      this.user.hasPermission('MENU#CREATE'),
      this.user.hasPermission('MENU#EDIT'),
      this.user.hasPermission('MENU#GRANT'),
      this.user.hasPermission('WORKSPACE_ROLE#EDIT')
    ])
      .then(([mview, mcreate, medit, mgrant, wroleedit]) => {
        if (mview) this.myPermissions.push('MENU#VIEW')
        if (mcreate) this.myPermissions.push('MENU#CREATE')
        if (medit) this.myPermissions.push('MENU#EDIT')
        if (mgrant) this.myPermissions.push('MENU#GRANT')
        if (wroleedit) this.myPermissions.push('WORKSPACE_ROLE#EDIT')
      })
      .catch((err) => console.error(err))

    this.treeFrozenColumns = [{ name: 'node label', headerKey: '', tooltipKey: '' }]
    this.treeDetailColumns = [
      { name: 'actions', headerKey: 'ACTIONS.LABEL', tooltipKey: 'ACTIONS.TOOLTIP', css: 'hidden-xs border-right-1' },
      {
        name: 'i18n',
        headerKey: 'DIALOG.MENU.TREE.I18N',
        tooltipKey: 'DIALOG.MENU.TREE.I18N.TOOLTIP',
        css: 'hidden-md'
      },
      {
        name: 'external',
        headerKey: 'DIALOG.MENU.TREE.EXTERN',
        tooltipKey: 'DIALOG.MENU.TREE.EXTERN.TOOLTIP',
        css: 'hidden-md'
      },
      {
        name: 'target',
        headerKey: 'DIALOG.MENU.TREE.TARGET',
        tooltipKey: 'DIALOG.MENU.TREE.TARGET.TOOLTIP',
        css: 'hidden-md'
      },
      {
        name: 'url',
        headerKey: 'MENU_ITEM.URL',
        tooltipKey: 'DIALOG.MENU.TREE.URL.TOOLTIP',
        css: 'text-left, hidden-sm'
      }
    ]
  }

  public ngOnInit(): void {
    this.workspaceName = this.name()
    this.prepareTreeTableSwitchItems()
    this.prepareTreeNodeLabelSwitch()
    this.prepareActionButtons()
    if (this.name()) {
      this.loadAllData()
    }
  }

  public ngOnDestroy(): void {
    this.stateService.updateState({ workspaceMenuItems: this.menuItems })
    this.destroy$.next(undefined)
    this.destroy$.complete()
  }

  /**
   * DIALOG
   */
  private prepareTreeTableSwitchItems(): void {
    // Due to use PrimeNG Tooltips: do not use the "title" property of SelectItem here
    this.treeTableExpandSwitchItems$ = this.translate
      .get([
        'ACTIONS.TREE.COLLAPSE_ALL',
        'ACTIONS.TREE.COLLAPSE_ALL.TOOLTIP',
        'ACTIONS.TREE.EXPAND_ALL',
        'ACTIONS.TREE.EXPAND_ALL.TOOLTIP'
      ])
      .pipe(
        map((data) => {
          return [
            {
              label: data['ACTIONS.TREE.COLLAPSE_ALL'],
              tooltip: data['ACTIONS.TREE.COLLAPSE_ALL.TOOLTIP'],
              value: 'COLLAPSE'
            },
            {
              label: data['ACTIONS.TREE.EXPAND_ALL'],
              tooltip: data['ACTIONS.TREE.EXPAND_ALL.TOOLTIP'],
              value: 'EXPAND'
            }
          ]
        })
      )
    this.treeTableContentSwitchItems$ = this.translate
      .get([
        'DIALOG.MENU.HEADER.DETAILS',
        'DIALOG.MENU.HEADER.DETAILS.TOOLTIP',
        'DIALOG.MENU.HEADER.ROLES',
        'DIALOG.MENU.HEADER.ROLES.TOOLTIP'
      ])
      .pipe(
        map((data) => {
          return [
            {
              label: data['DIALOG.MENU.HEADER.DETAILS'],
              tooltip: data['DIALOG.MENU.HEADER.DETAILS.TOOLTIP'],
              value: 'DETAILS'
            },
            {
              label: data['DIALOG.MENU.HEADER.ROLES'],
              tooltip: data['DIALOG.MENU.HEADER.ROLES.TOOLTIP'],
              value: 'ROLES'
            }
          ]
        })
      )
  }
  private prepareActionButtons(): void {
    this.actions$ = this.translate
      .get([
        'ACTIONS.NAVIGATION.BACK',
        'ACTIONS.NAVIGATION.BACK.TOOLTIP',
        'ACTIONS.CREATE.LABEL',
        'ACTIONS.CREATE.MENU',
        'ACTIONS.EXPORT.LABEL',
        'ACTIONS.EXPORT.MENU',
        'ACTIONS.IMPORT.LABEL',
        'ACTIONS.IMPORT.MENU'
      ])
      .pipe(
        map((data) => {
          return [
            {
              label: data['ACTIONS.NAVIGATION.BACK'],
              title: data['ACTIONS.NAVIGATION.BACK.TOOLTIP'],
              actionCallback: () => this.onClose(),
              icon: 'pi pi-arrow-left',
              show: 'always'
            },
            {
              label: data['ACTIONS.CREATE.LABEL'],
              title: data['ACTIONS.CREATE.MENU'],
              actionCallback: () => this.onCreateMenu(),
              icon: 'pi pi-plus',
              show: 'always',
              permission: 'MENU#CREATE'
            },
            {
              label: data['ACTIONS.EXPORT.LABEL'],
              title: data['ACTIONS.EXPORT.MENU'],
              actionCallback: () => this.onExportMenu(),
              icon: 'pi pi-download',
              show: 'always',
              permission: 'MENU#EXPORT',
              conditional: true,
              showCondition: this.menuItems ? this.menuItems?.length > 0 : false
            },
            {
              label: data['ACTIONS.IMPORT.LABEL'],
              title: data['ACTIONS.IMPORT.MENU'],
              actionCallback: () => this.onImportMenu(),
              icon: 'pi pi-upload',
              show: 'always',
              permission: 'MENU#IMPORT'
            }
          ]
        })
      )
  }
  public onTreeFilterChange(ev: any) {
    this.treeFilteredRows = ev.filteredValue.length
  }

  /**
   * UI ACTIONS
   */
  private onClose(): void {
    this.location.back()
  }
  public onReload(): void {
    if (this.loadingMenu) return
    this.wRoles = []
    this.wAssignments = []
    this.loadMenu(true)
  }

  public onTreeNodeLabelSwitchChange(ev: any): void {
    if (ev.value && this.treeNodeLabelSwitchValueOrg !== this.treeNodeLabelSwitchValue) {
      this.treeNodeLabelSwitchValueOrg = this.treeNodeLabelSwitchValue
      this.applyTreeNodeLabelSwitch(this.menuNodes)
      this.menuNodes = [...this.menuNodes] // refresh UI
    }
  }
  private applyTreeNodeLabelSwitch(nodes: TreeNode[]) {
    let label = ''
    for (const node of nodes) {
      label = node.data.name // reset (required e.g. if a translation not exist)
      switch (this.treeNodeLabelSwitchValue) {
        case 'ID':
          label = node.data.key
          break
        case 'NAME':
          label = node.data.name
          break
        default:
          label = this.setI18nLabel(node, label)
      }
      node.label = label // set
      if (node.children && node.children.length > 0) this.applyTreeNodeLabelSwitch(node.children)
    }
  }
  private setI18nLabel(node: TreeNode, label: string): string {
    if (this.usedLanguages.has(this.treeNodeLabelSwitchValue)) {
      if (node.data.i18n && Object.keys(node.data.i18n).length > 0)
        if (node.data.i18n[this.treeNodeLabelSwitchValue]) {
          return node.data.i18n[this.treeNodeLabelSwitchValue]
        }
    }
    return label
  }
  public isObjectEmpty(obj: object) {
    return Object.keys(obj).length === 0
  }
  public onToggleTreeTableContent(ev: any): void {
    this.displayRoles = ev.value === 'ROLES'
    if (!this.displayRoles) this.onRoleColumnFilterReset()
    this.loadRolesAndAssignments()
  }
  // change visibility of menu item by click in tree
  public onToggleDisable(ev: any, item: WorkspaceMenuItem): void {
    ev.stopPropagation()
    this.displayDetailDialog = false // prevent detail dialog activation
    this.displayDeleteDialog = false
    this.menuApi
      .updateMenuItem({
        menuItemId: item.id!,
        updateMenuItemRequest: {
          badge: item.badge,
          description: item.description,
          disabled: !item.disabled,
          external: item.external,
          target: item.target,
          i18n: item.i18n,
          key: item.key,
          modificationCount: item.modificationCount ?? 0,
          name: item.name,
          parentItemId: item.parentItemId,
          position: item.position ?? 0,
          scope: item.scope,
          url: item.url
        }
      })
      .subscribe({
        next: (data) => {
          item.disabled = data.disabled
          item.modificationCount = data.modificationCount
          item.modificationDate = data.modificationDate
          this.msgService.success({ summaryKey: 'ACTIONS.EDIT.MESSAGE.MENU.OK' })
          this.cdr.markForCheck()
        },
        error: (err) => {
          this.msgService.error({ summaryKey: 'ACTIONS.EDIT.MESSAGE.MENU.NOK' })
          console.error('updateMenuItem', err)
        }
      })
  }
  // triggered by changes of tree structure in preview dialog
  public onUpdateMenuStructure(changed: boolean): void {
    this.loadMenu(true)
  }

  // EXPORT + IMPORT
  public onExportMenu(): void {
    if (this.workspaceName) {
      this.menuApi.exportMenuByWorkspaceName({ workspaceName: this.workspaceName }).subscribe((data) => {
        const jsonBody = JSON.stringify(data, null, 2)
        saveAs(
          new Blob([jsonBody], { type: 'text/json' }),
          'onecx-menu_' + this.workspaceName + '_' + Utils.getCurrentDateTime() + '.json',
          { autoBom: false }
        )
      })
    }
  }
  public onImportMenu(): void {
    this.displayMenuImport = true
  }
  public onImportMenuHide(): void {
    this.displayMenuImport = false
  }

  // ROLES
  //   filter role name
  public onRoleNameFilterChange(val: string): void {
    this.wRolesFiltered = this.wRoles.filter((r) => r.name!.includes(val))
  }
  public onRoleColumnFilterReset(): void {
    if (this.roleColumnFilterValue.length > 0) {
      this.roleColumnFilterValue = []
      this.loadMenu(true)
    }
  }
  public onRoleColumnFilterChange(role: string): void {
    if (this.roleColumnFilterValue.includes(role))
      this.roleColumnFilterValue = this.roleColumnFilterValue.filter((r) => r !== role)
    else this.roleColumnFilterValue.push(role)
    this.loadMenu(true)
  }

  // REORDER
  public onDisplayMenuPreview(): void {
    this.displayMenuPreview = true
  }
  public onHideMenuPreview(): void {
    this.displayMenuPreview = false
  }

  // LOGO
  private getLogoUrl(workspace: Workspace): string | undefined {
    if (workspace.logoUrl) return workspace.logoUrl
    else return Utils.bffImageUrl(this.imageApi.configuration.basePath, workspace.name, RefType.Logo)
  }

  /****************************************************************************
   ****************************************************************************
   * ROW ACTIONS
   */
  public onGotoDetails($event: MouseEvent, item: WorkspaceMenuItem): void {
    $event.stopPropagation()
    if (item.id === undefined) return
    this.changeMode = this.myPermissions.includes('MENU#EDIT') ? 'EDIT' : 'VIEW'
    this.menuItem = item
    this.displayDetailDialog = true
  }
  public onCreateMenu(parent?: WorkspaceMenuItem): void {
    this.changeMode = 'CREATE'
    this.menuItem = parent
    this.displayDetailDialog = true
  }
  public onDeleteMenu($event: MouseEvent, item: WorkspaceMenuItem): void {
    $event.stopPropagation()
    this.changeMode = 'DELETE'
    this.menuItem = item
    this.displayDeleteDialog = true
  }
  // triggered by change event from menu detail dialog
  public onMenuItemChanged(changed: boolean): void {
    if (changed) {
      if (this.displayDeleteDialog) {
        this.removeTreeNode(this.menuNodes, this.menuItem?.key)
        this.menuNodes = [...this.menuNodes] // refresh UI
      }
      if (this.displayDetailDialog) {
        this.loadMenu(true)
      }
    }
    this.displayDetailDialog = false
    this.displayDeleteDialog = false
    this.menuItem = undefined
  }

  /****************************************************************************
   ****************************************************************************
   * TREE
   */
  public onTreeFilterClear(tree: TreeTable, filter: HTMLInputElement): void {
    filter.value = ''
    tree.filterGlobal('', 'contains')
  }
  public onToggleTreeViewMode(event: any): void {
    this.menuNodes.forEach((node) => {
      this.expandRecursive(node, event.value === 'EXPAND')
    })
    this.menuNodes = [...this.menuNodes]
  }
  private expandRecursive(node: TreeNode, isExpand: boolean) {
    node.expanded = isExpand
    if (node.key) this.stateService.getState().treeExpansionState.set(node.key, node.expanded)
    if (node.children) {
      node.children.forEach((childNode) => {
        this.expandRecursive(childNode, isExpand)
      })
    }
  }
  private restoreRecursive(node: TreeNode) {
    if (node.key) node.expanded = this.stateService.getState().treeExpansionState.get(node.key)
    if (node.children) {
      node.children.forEach((childNode) => {
        this.restoreRecursive(childNode)
      })
    }
  }
  private restoreTree(): void {
    this.menuNodes.forEach((node) => {
      this.restoreRecursive(node)
    })
    this.menuNodes = [...this.menuNodes]
  }
  public onHierarchyViewChange(event: TreeTableNodeExpandEvent): void {
    if (event.node.key)
      this.stateService.getState().treeExpansionState.set(event.node.key, event.node.expanded === true)
  }

  // remove a node and its sub nodes (recursively) in the tree
  private removeTreeNode(nodes: TreeNode[], key?: string): boolean {
    if (!key) return false
    let stop = false
    nodes.forEach((n, i) => {
      if (!stop) {
        if (n.key === key) {
          // remove all children
          if (n.children) for (const child of n.children) this.removeTreeNode(n.children, child.key)
          nodes.splice(i, 1)
          stop = true
        } else if (n.children)
          // try other items on same level...start with children of them
          this.removeTreeNode(n.children, key)
      }
    })
    return stop
  }
  private createTreeNode(item: MenuItemNodeData): TreeNode {
    return { data: item, label: item.name, expanded: false, key: item.key, leaf: true, children: [] }
  }

  // prepare recursively the tree nodes from menu structure
  private mapToTreeNodes(items: WorkspaceMenuItem[], parent?: MenuItemNodeData): TreeNode[] {
    const nodes: TreeNode[] = []
    items.forEach((i) => (i.position = i.position ?? 0)) // set default
    items.sort((a, b) => a.position! - b.position!)
    let pos = 1
    let prevId: string | undefined
    for (const item of items) {
      const nodeData = {
        ...item,
        first: pos === 1,
        last: pos === items.length,
        level: (parent?.level ?? 0) + 1,
        prevId: prevId,
        gotoUrl: this.prepareMenuItemUrl(item.url),
        // concat the positions
        positionPath: parent ? parent.position + '.' + item.position : item.position,
        roles: {}
      } as MenuItemNodeData
      const newNode: TreeNode = this.createTreeNode(nodeData)
      if (item.children && item.children.length > 0) {
        newNode.leaf = false
        newNode.data.badge = item.badge ?? 'folder '
        newNode.data.node = newNode
        newNode.children = this.mapToTreeNodes(item.children, nodeData)
      }
      nodes.push(newNode)
      pos++
      prevId = item.id
    }
    return nodes
  }
  private prepareMenuItemUrl(url: string | undefined): string | undefined {
    if (!(url && this.workspace?.baseUrl)) return undefined
    if (url.startsWith('http')) return url
    return Location.joinWithSlash(
      Location.joinWithSlash(getLocation().origin, getLocation().deploymentPath),
      Location.joinWithSlash(this.workspace?.baseUrl, url)
    )
  }

  private prepareTreeNodeHelper(restore: boolean): void {
    // init stores
    this.parentItems = [] // default value is empty
    this.usedLanguages = new Map()
    // fill
    this.prepareTreeNodeHelperRecursively(this.menuNodes)
    this.prepareTreeNodeLabelSwitch() // update
    this.treeNodeLabelSwitchValueOrg = '' // reset
    this.onTreeNodeLabelSwitchChange({ value: this.treeNodeLabelSwitchValue })
    // initially open the first menu item if exists
    if (!restore && this.menuNodes.length >= 1) {
      this.menuNodes[0].expanded = true
      if (this.menuNodes[0].key) this.stateService.getState().treeExpansionState.set(this.menuNodes[0].key, true)
    }
  }
  private prepareTreeNodeHelperRecursively(nodes: TreeNode[]): void {
    nodes.forEach((m) => {
      // 1. collect all parent items to build a drop down list
      this.parentItems.push({ label: m.key, value: m.data.id } as SelectItem)
      // 2. collect all languages to be used in label switcher
      if (m.data.i18n && Object.keys(m.data.i18n).length > 0) {
        for (const k in m.data.i18n) {
          let n = 1
          if (this.usedLanguages.has(k)) n = this.usedLanguages.get(k)! + 1
          this.usedLanguages.set(k, n)
        }
      }
      // children
      if (m.children && m.children.length > 0) this.prepareTreeNodeHelperRecursively(m.children)
    })
    this.parentItems.sort(Utils.dropDownSortItemsByLabel)
  }
  // prepare the node label switcher: add the used languages at the end
  private prepareTreeNodeLabelSwitch(): void {
    this.treeNodeLabelSwitchItems = [
      { label: 'Name', value: 'NAME' },
      { label: 'ID', value: 'ID' }
    ]
    const langs = Array.from(this.usedLanguages.keys())
    langs.sort(Utils.sortByLocale)
    langs.forEach((l) => this.treeNodeLabelSwitchItems.push({ label: l, value: l }))
  }

  /****************************************************************************
   ****************************************************************************
   * DATA
   */
  public loadAllData(): void {
    this.loadingWorkspace = true
    this.exceptionKey = undefined
    this.workspace = undefined

    this.workspace$ = this.workspaceApi.getWorkspaceByName({ workspaceName: this.workspaceName }).pipe(
      map((data) => {
        let ws: Workspace | undefined = undefined
        if (data.resource) {
          this.workspace = data.resource
          this.currentLogoUrl = this.getLogoUrl(data.resource)
          this.loadMenu(false)
          ws = data.resource
        }
        return ws
      }),
      catchError((err) => {
        this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.WORKSPACE'
        console.error('getWorkspaceByName', err)
        return of(undefined)
      }),
      finalize(() => (this.loadingWorkspace = false))
    )
  }

  public loadMenu(restore: boolean): void {
    if (!this.workspace) return
    this.menuItem = undefined
    this.loadingMenu = true
    this.treeFilteredRows = 0

    this.menuApi
      .getMenuStructure({
        menuStructureSearchCriteria: { workspaceId: this.workspace.id!, roles: this.roleColumnFilterValue }
      })
      .pipe(
        map((result) => result.menuItems),
        catchError((err) => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.MENUS'
          console.error('getMenuStructure', err)
          return of([] as WorkspaceMenuItem[])
        }),
        finalize(() => (this.loadingMenu = false))
      )
      .subscribe({
        next: (data) => {
          this.menuItems = data
          this.treeFilteredRows = this.menuItems.length
          if (this.menuItems.length === 0) {
            this.menuNodes = []
          } else {
            this.menuNodes = this.mapToTreeNodes(this.menuItems)
            this.prepareTreeNodeHelper(restore)
            if (this.wRoles.length > 0) this.assignNode2Role(this.wAssignments)
            else this.loadRolesAndAssignments()
            this.prepareActionButtons()
            if (restore) {
              this.restoreTree()
              this.msgService.success({ summaryKey: 'ACTIONS.SEARCH.RELOAD.OK' })
            }
          }
          this.cdr.markForCheck()
        }
      })
  }

  /****************************************************************************
   * ROLES + ASSIGNMENTS
   */
  private searchRoles(): Observable<WorkspaceRole[]> {
    return this.wRoleApi
      .searchWorkspaceRoles({ workspaceRoleSearchCriteria: { workspaceId: this.workspace?.id, pageSize: 1000 } })
      .pipe(
        map((result) => result.stream ?? []),
        catchError((err) => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.WS_ROLES'
          console.error('searchWorkspaceRoles', err)
          return of([])
        })
      )
  }
  private searchAssignments(): Observable<Assignment[]> {
    return this.assApi
      .searchAssignments({ assignmentSearchCriteria: { workspaceId: this.workspace?.id, pageSize: 3000 } })
      .pipe(
        map((result) => result.stream ?? []),
        catchError((err) => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.ROLE_ASSIGNMENTS'
          console.error('searchAssignments', err)
          return of([])
        })
      )
  }
  private sortRoleByName(a: WorkspaceRole, b: WorkspaceRole): number {
    return a.name!.toUpperCase().localeCompare(b.name!.toUpperCase())
  }

  private loadRolesAndAssignments() {
    if (!this.displayRoles || this.wRoles.length > 0) return
    this.loadingRoles = true
    this.wRoles = this.wRolesFiltered = this.wAssignments = []
    combineLatest([this.searchRoles(), this.searchAssignments()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([roles, ass]) => {
        if (roles.length > 0) {
          roles.sort(this.sortRoleByName)
          this.wRoles = roles
          this.wRolesFiltered = roles // displayed columns
          this.wAssignments = ass
          this.assignNode2Role(ass)
        }
        this.displayRoles = true
        this.loadingRoles = false
        this.cdr.markForCheck()
      })
  }
  private assignNode2Role(ass: Assignment[]) {
    // principle: assignments(role.id, menu.id) => node.roles[role.id] = ass.id
    ass.forEach((ass: Assignment) => {
      // find affected node and assign role
      const assignedNode = this.findTreeNodeById(this.menuNodes, ass.menuItemId)
      if (assignedNode) {
        assignedNode.data.roles[ass.roleId!] = ass.id
      }
    })
  }
  private findTreeNodeById(source: TreeNode[], id?: string): TreeNode | undefined {
    let treeNode: TreeNode | undefined = undefined
    for (const node of source) {
      if (node.data.id === id) treeNode = node
      else if (!treeNode && node.children && node.children.length > 0)
        treeNode = this.findTreeNodeById(node.children, id)
    }
    return treeNode
  }

  /****************************************************************************
   * GRANT ACCESS
   *   => assign a menu item to a role ... and do it also for the hierarchy upwards
   */
  public onGrantPermission(rowNode: TreeNode, rowData: MenuItemNodeData, roleId: string): void {
    if (!rowData?.roles[roleId]) {
      this.assApi
        .createAssignment({
          createAssignmentRequest: { roleId: roleId, menuItemId: rowData.id } as CreateAssignmentRequest
        })
        .subscribe({
          next: (data) => {
            this.msgService.success({ summaryKey: 'DIALOG.MENU.ASSIGNMENT.GRANT_OK' })
            rowData.roles[roleId] = data.id
            this.wAssignments.push(data) // sync assignment store!
            // grant parent too so that the menu item is accessible
            if (rowNode.parent) {
              this.onGrantPermission(rowNode.parent, rowNode.parent.data, roleId)
            }
          },
          error: (err) => {
            this.msgService.error({ summaryKey: 'DIALOG.MENU.ASSIGNMENT.GRANT_NOK' })
            console.error('createAssignmentRequest', err)
          }
        })
    } else if (rowNode.parent) this.onGrantPermission(rowNode.parent, rowNode.parent.data, roleId)
  }

  /****************************************************************************
   * REVOKE ACCESS
   */
  public onRevokePermission(rowData: MenuItemNodeData, roleId: string, assId: string): void {
    this.assApi.deleteAssignment({ id: assId }).subscribe({
      next: () => {
        this.msgService.success({ summaryKey: 'DIALOG.MENU.ASSIGNMENT.REVOKE_OK' })
        rowData.roles[roleId] = undefined
        this.wAssignments = this.wAssignments.filter((ass) => ass.id !== assId) // sync assignment store!
      },
      error: (err) => {
        this.msgService.error({ summaryKey: 'DIALOG.MENU.ASSIGNMENT.REVOKE_NOK' })
        console.error('deleteAssignment', err)
      }
    })
  }
}
