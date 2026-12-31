import { ChangeDetectionStrategy, Component, EventEmitter, inject, OnInit, Output, input } from '@angular/core'
import { HttpHeaders } from '@angular/common/http'
import { TranslateModule, TranslateService } from '@ngx-translate/core'

import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import { FileSelectEvent, FileUploadModule } from 'primeng/fileupload'
import { MessageModule } from 'primeng/message'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService } from '@onecx/angular-integration-interface'
import { MenuItemAPIService, MenuSnapshot } from 'src/app/shared/generated'

@Component({
  selector: 'app-menu-import',
  standalone: true,
  imports: [ButtonModule, DialogModule, FileUploadModule, MessageModule, TooltipModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu-import.component.html',
  styleUrls: ['./menu-import.component.scss']
})
export class MenuImportComponent implements OnInit {
  private readonly menuApi = inject(MenuItemAPIService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)

  readonly workspaceName = input.required<string>()
  readonly displayDialog = input(false)
  @Output() public hideDialog = new EventEmitter()
  @Output() public importEmitter = new EventEmitter()

  public menuImportError = false
  public httpHeaders!: HttpHeaders
  private menuItemStructure: MenuSnapshot | undefined

  public ngOnInit(): void {
    this.httpHeaders = new HttpHeaders()
    this.httpHeaders.set('Content-Type', 'application/json')
  }

  public onClose(imported: boolean = false): void {
    if (imported) this.importEmitter.emit()
    this.hideDialog.emit()
  }
  public onImportMenuClear(): void {
    this.menuItemStructure = undefined
    this.menuImportError = false
  }
  public onImportMenuSelect(event: FileSelectEvent): void {
    event.files[0].text().then((text) => {
      this.menuItemStructure = undefined
      this.menuImportError = false
      try {
        const menuItemStructure: MenuSnapshot = JSON.parse(text) as MenuSnapshot
        if (this.isMenuImportRequestDTO2(menuItemStructure)) {
          this.menuItemStructure = menuItemStructure
        } else {
          console.error('imported menu parse error', menuItemStructure)
          this.menuItemStructure = undefined
          this.menuImportError = true
        }
      } catch (err) {
        console.error('imported menu parse error', err)
        this.menuImportError = true
      }
    })
  }
  private isMenuImportRequestDTO2(obj: unknown): obj is MenuSnapshot {
    const dto = obj as MenuSnapshot
    return !!(typeof dto === 'object' && dto?.menu?.menuItems?.length)
  }

  public onImportMenuConfirmation(): void {
    this.importEmitter.emit()
    const workspaceName = this.workspaceName()
    if (workspaceName && this.menuItemStructure) {
      this.menuApi
        .importMenuByWorkspaceName({
          workspaceName: workspaceName,
          menuSnapshot: this.menuItemStructure
        })
        .subscribe({
          next: () => {
            this.msgService.success({ summaryKey: 'DIALOG.MENU.IMPORT.UPLOAD_OK' })
            this.onClose(true)
          },
          error: (err) => {
            this.msgService.error({ summaryKey: 'DIALOG.MENU.IMPORT.UPLOAD_NOK' })
            console.error('importMenuByWorkspaceName', err)
          }
        })
    }
  }
}
