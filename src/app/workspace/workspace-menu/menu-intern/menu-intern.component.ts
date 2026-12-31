import { DatePipe } from '@angular/common'
import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { TranslateModule } from '@ngx-translate/core'

import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { TooltipModule } from 'primeng/tooltip'

import { WorkspaceMenuItem } from 'src/app/shared/generated'

@Component({
  selector: 'app-menu-intern',
  standalone: true,
  imports: [DatePipe, TranslateModule, FloatLabelModule, InputTextModule, TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu-intern.component.html'
})
export class MenuInternComponent {
  readonly menuItem = input<WorkspaceMenuItem>()
  readonly dateFormat = input('M/d/yy, hh:mm:ss a')
}
