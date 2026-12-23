import { AbstractControl, FormArray, FormGroup } from '@angular/forms'
import { Location } from '@angular/common'
import { Router } from '@angular/router'
import { catchError, first, Observable, of, tap } from 'rxjs'
import { SelectItem } from 'primeng/api'

import { WorkspaceService } from '@onecx/angular-integration-interface'

import { RefType } from 'src/app/shared/generated'

const NO_URL$: Observable<string | undefined> = of(undefined)

// This object encupsulated function because ...
//  ...Jasmine has problems to spying direct imported functions
const Utils = {
  mapping_error_status(status: number): number {
    return [400, 401, 403, 404, 500].includes(status) ? status : 0
  },

  limitText(text: string | null | undefined, limit: number): string {
    if (text) {
      return text.length < limit ? text : text.substring(0, limit) + '...'
    } else {
      return ''
    }
  },
  copyToClipboard(text?: string): void {
    if (text) navigator.clipboard.writeText(text).catch((err) => console.error(err))
  },

  // Form
  forceFormValidation(form: AbstractControl): void {
    if (form instanceof FormGroup || form instanceof FormArray) {
      for (const inner in form.controls) {
        const control = form.get(inner)
        if (control) {
          this.forceFormValidation(control)
        }
      }
    } else {
      form.markAsDirty()
      form.markAsTouched()
      form.updateValueAndValidity()
    }
  },

  // Filtering
  filterObject(obj: any, exProps: string[]): any {
    const pickedObj: any = {}
    for (const prop in obj) {
      if (!exProps.includes(prop)) {
        pickedObj[prop] = obj[prop]
      }
    }
    return pickedObj
  },

  filterObjectTree(obj: any, exProps: string[], childProp: string): any {
    const pickedObj: any = {}
    for (const prop in obj) {
      if (!exProps.includes(prop)) {
        pickedObj[prop] = obj[prop]
      }
    }
    // if children exists
    if (childProp in obj && Array.isArray(obj[childProp])) {
      if (obj[childProp].length > 0) {
        pickedObj[childProp] = obj[childProp].map((child: any) => this.filterObjectTree(child, exProps, childProp))
      }
    }
    return pickedObj
  },

  // Sorting
  sortByLocale(a: any, b: any): number {
    if (typeof a !== 'string' || typeof b !== 'string') {
      return 0
    }
    return a.toUpperCase().localeCompare(b.toUpperCase())
  },
  sortByDisplayName(a: any, b: any): number {
    return (a.displayName ? a.displayName.toUpperCase() : '').localeCompare(
      b.displayName ? b.displayName.toUpperCase() : ''
    )
  },
  dropDownSortItemsByLabel(a: SelectItem, b: SelectItem): number {
    return (a.label ? a.label.toUpperCase() : '').localeCompare(b.label ? b.label.toUpperCase() : '')
  },

  // ...
  getCurrentDateTime(): string {
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')
    const hours = String(now.getHours()).padStart(2, '0')
    const minutes = String(now.getMinutes()).padStart(2, '0')
    const seconds = String(now.getSeconds()).padStart(2, '0')

    return `${year}-${month}-${day}_${hours}${minutes}${seconds}`
  },

  /**
   * Paths
   */
  prepareUrlPath(url?: string, path?: string): string | undefined {
    if (url && path) return Location.joinWithSlash(url, path)
    else if (url) return url
    else return undefined
  },
  bffImageUrl(basePath: string | undefined, name: string | undefined, refType: RefType): string {
    return name ? basePath + '/images/' + name + '/' + refType : ''
  },
  bffProductImageUrl(basePath: string | undefined, name: string | undefined): string {
    return name ? basePath + '/images/product/' + name : ''
  },

  /**
   * Endpoints
   */
  doesEndpointExist(
    workspaceService: WorkspaceService,
    productName: string,
    appId: string,
    endpointName: string
  ): Observable<boolean> {
    return workspaceService.doesUrlExistFor(productName, appId, endpointName).pipe(
      first(),
      tap((exists) => {
        if (!exists) {
          console.error(`Routing not possible to workspace for endpoint: ${productName} ${appId} ${endpointName}`)
        }
      }),
      catchError((err) => {
        console.error('doesUrlExistFor', err)
        return of(false)
      })
    )
  },

  // Same observable instance per name: a new instance in a template binding makes the async pipe resubscribe on every change detection
  cachedEndpointUrl$(
    cache: Map<string, Observable<string | undefined>>,
    endpointExists: boolean,
    name: string | undefined,
    create: (name: string) => Observable<string | undefined>
  ): Observable<string | undefined> {
    if (!endpointExists || !name) return NO_URL$
    let url$ = cache.get(name)
    if (!url$) {
      url$ = create(name)
      cache.set(name, url$)
    }
    return url$
  },

  /**
   * Routing
   */
  navigate(router: Router, event: Event, route: string, target?: string): void {
    event.preventDefault()
    if (target === '_blank') {
      const urlTree = router.createUrlTree([route])
      const url = router.serializeUrl(urlTree)
      window.open(url, '_blank')
    } else {
      router.navigate([route])
    }
  }
}

export { Utils }
