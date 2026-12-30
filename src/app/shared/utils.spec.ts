import { FormGroup, FormControl } from '@angular/forms'
import { Router } from '@angular/router'
import { SelectItem } from 'primeng/api'
import { of, throwError } from 'rxjs'

import { RefType } from './generated'
import { Utils } from './utils'
import { fakeAsync, tick } from '@angular/core/testing'

describe('util functions', () => {
  describe('mapping_error_status', () => {
    it('should map known status', () => {
      const status = Utils.mapping_error_status(404)

      expect(status).toEqual(404)
    })
    it('should map unknown status', () => {
      const status = Utils.mapping_error_status(405)

      expect(status).toEqual(0)
    })
  })

  describe('dropDownSortItemsByLabel', () => {
    it('should correctly sort SelectItems by labels', () => {
      const items: SelectItem[] = [
        { label: 'a', value: 2 },
        { label: 'b', value: 1 },
        { label: undefined, value: 0 }
      ]

      expect(Utils.dropDownSortItemsByLabel(items[0], items[1])).toBeLessThan(0)
      expect(Utils.dropDownSortItemsByLabel(items[1], items[0])).toBeGreaterThan(0)
      expect(Utils.dropDownSortItemsByLabel(items[2], items[0])).toBeLessThan(0)
      expect(Utils.dropDownSortItemsByLabel(items[0], items[2])).toBeGreaterThan(0)
    })
  })

  describe('sortByLocale', () => {
    it('should return 0 when one parameter is not a string', () => {
      const result = Utils.sortByLocale(1, 'a')
      expect(result).toBe(0)
    })
    it('should return 0 when both strings are identical', () => {
      const result = Utils.sortByLocale('apple', 'apple')
      expect(result).toBe(0)
    })

    it('should correctly sort strings ignoring case', () => {
      expect(Utils.sortByLocale('apple', 'Banana')).toBeLessThan(0)
      expect(Utils.sortByLocale('Banana', 'apple')).toBeGreaterThan(0)
    })

    it('should correctly sort strings with different cases', () => {
      expect(Utils.sortByLocale('Apple', 'apple')).toBe(0)
      expect(Utils.sortByLocale('apple', 'Apple')).toBe(0)
    })

    it('should correctly sort strings with special characters', () => {
      expect(Utils.sortByLocale('café', 'Cafe')).toBeGreaterThan(0)
      expect(Utils.sortByLocale('Cafe', 'café')).toBeLessThan(0)
    })

    it('should correctly sort strings with different alphabets', () => {
      expect(Utils.sortByLocale('äpple', 'banana')).toBeLessThan(0)
      expect(Utils.sortByLocale('banana', 'äpple')).toBeGreaterThan(0)
    })

    it('should correctly sort strings with numbers', () => {
      expect(Utils.sortByLocale('apple1', 'apple2')).toBeLessThan(0)
      expect(Utils.sortByLocale('apple2', 'apple1')).toBeGreaterThan(0)
    })
  })

  describe('sortByDisplayName', () => {
    it('should return negative value when first product name comes before second alphabetically', () => {
      const itemA = { id: 'a', name: 'name', displayName: 'Admin' }
      const itemB = { id: 'b', name: 'name', displayName: 'User' }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBeLessThan(0)
    })

    it('should return positive value when first product name comes after second alphabetically', () => {
      const itemA = { id: 'a', name: 'name', displayName: 'User' }
      const itemB = { id: 'b', name: 'name', displayName: 'Admin' }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBeGreaterThan(0)
    })

    it('should return zero when product names are the same', () => {
      const itemA = { id: 'a', name: 'name', displayName: 'Admin' }
      const itemB = { id: 'b', name: 'name', displayName: 'Admin' }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBe(0)
    })

    it('should be case-insensitive', () => {
      const itemA = { id: 'a', name: 'name', displayName: 'admin' }
      const itemB = { id: 'b', name: 'name', displayName: 'Admin' }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBe(0)
    })

    it('should handle undefined names', () => {
      const itemA = { id: 'a', name: 'name', displayName: undefined }
      const itemB = { id: 'b', name: 'name', displayName: 'Admin' }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBeLessThan(0)
    })

    it('should handle empty string names', () => {
      const itemA = { id: 'a', name: 'name', displayName: '' }
      const itemB = { id: 'b', name: 'name', displayName: 'Admin' }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBeLessThan(0)
    })

    it('should handle both names being undefined', () => {
      const itemA = { id: 'a', name: 'name', displayName: undefined }
      const itemB = { id: 'b', name: 'name', displayName: undefined }
      expect(Utils.sortByDisplayName(itemA, itemB)).toBe(0)
    })
  })

  describe('limitText', () => {
    it('should truncate text that exceeds the specified limit', () => {
      const result = Utils.limitText('hello', 4)

      expect(result).toEqual('hell...')
    })

    it('should return the original text if it does not exceed the limit', () => {
      const result = Utils.limitText('hello', 6)

      expect(result).toEqual('hello')
    })

    it('should return an empty string for undefined input', () => {
      const str: any = undefined
      const result = Utils.limitText(str, 5)

      expect(result).toEqual('')
    })

    it('should handle zero length text', () => {
      const result = Utils.limitText(null, 4)
      expect(result).toEqual('')
    })
  })

  describe('copyToClipboard', () => {
    let writeTextSpy: jasmine.Spy

    beforeEach(() => {
      writeTextSpy = spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve())
    })

    it('should copy text to clipboard', () => {
      Utils.copyToClipboard('text')

      expect(writeTextSpy).toHaveBeenCalledWith('text')
    })

    it('should log an error when copying text to the clipboard fails', async () => {
      const error = new Error('clipboard write failed')
      writeTextSpy.and.returnValue(Promise.reject(error))
      const consoleErrorSpy = spyOn(console, 'error')

      Utils.copyToClipboard('text')
      await Promise.resolve()

      expect(consoleErrorSpy).toHaveBeenCalledOnceWith(error)
    })
  })

  describe('forceFormValidation', () => {
    it('should mark controls as dirty and touched', () => {
      const group = new FormGroup({
        control1: new FormControl(''),
        control2: new FormControl('')
      })

      Utils.forceFormValidation(group)

      expect(group.dirty).toBeTrue()
      expect(group.touched).toBeTrue()
    })
  })

  describe('filterObject', () => {
    it('should return an empty object when input object is empty', () => {
      const result = Utils.filterObject({}, [])
      expect(result).toEqual({})
    })

    it('should return the same object when no properties are excluded', () => {
      const input = { a: 1, b: 2, c: 3 }
      const result = Utils.filterObject(input, [])
      expect(result).toEqual(input)
    })

    it('should exclude specified properties from the object', () => {
      const input = { a: 1, b: 2, c: 3 }
      const exProps = ['b']
      const expected = { a: 1, c: 3 }
      const result = Utils.filterObject(input, exProps)
      expect(result).toEqual(expected)
    })
  })

  describe('filterObjectTree', () => {
    it('should return an empty object when input object is empty', () => {
      const result = Utils.filterObjectTree({}, [], 'children')
      expect(result).toEqual({})
    })

    it('should return the same object when no properties are excluded and there are no children', () => {
      const input = { a: 1, b: 2, c: 3 }
      const result = Utils.filterObjectTree(input, [], 'children')
      expect(result).toEqual(input)
    })

    it('should exclude specified properties from the object', () => {
      const input = { a: 1, b: 2, c: 3 }
      const exProps = ['b']
      const expected = { a: 1, c: 3 }
      const result = Utils.filterObjectTree(input, exProps, 'children')
      expect(result).toEqual(expected)
    })

    it('should exclude specified properties from nested objects', () => {
      const input = {
        a: 1,
        b: 2,
        c: 3,
        children: [
          { a: 1, b: 2 },
          { a: 2, c: 3 }
        ]
      }
      const exProps = ['b']
      const expected = { a: 1, c: 3, children: [{ a: 1 }, { a: 2, c: 3 }] }
      const result = Utils.filterObjectTree(input, exProps, 'children')
      expect(result).toEqual(expected)
    })

    it('should handle multiple levels of nesting', () => {
      const input = {
        a: 1,
        b: 2,
        c: 3,
        children: [
          { a: 1, b: 2, children: [{ a: 1, b: 2 }] },
          { a: 2, c: 3, children: [{ a: 2, c: 3 }] }
        ]
      }
      const exProps = ['b']
      const expected = {
        a: 1,
        c: 3,
        children: [
          { a: 1, children: [{ a: 1 }] },
          { a: 2, c: 3, children: [{ a: 2, c: 3 }] }
        ]
      }
      const result = Utils.filterObjectTree(input, exProps, 'children')
      expect(result).toEqual(expected)
    })
  })

  describe('prepareUrlPath', () => {
    it('should join URL and path if both are provided', () => {
      const url = 'http://example.com'
      const path = 'path'
      const result = Utils.prepareUrlPath(url, path)
      expect(result).toBe(`${url}/${path}`)
    })

    it('should return the URL if only URL is provided', () => {
      const url = 'http://example.com'
      const result = Utils.prepareUrlPath(url)
      expect(result).toBe(url)
    })

    it('should return an empty string if neither URL nor path is provided', () => {
      const result = Utils.prepareUrlPath()
      expect(result).toBeUndefined()
    })
  })

  describe('bffProductImageUrl', () => {
    it('should return an empty string if name is not provided', () => {
      const result = Utils.bffProductImageUrl('http://example.com', undefined)
      expect(result).toBe('')
    })

    it('should construct the correct product image URL if basePath and name are provided', () => {
      const result = Utils.bffProductImageUrl('http://example.com', 'productName')
      expect(result).toBe('http://example.com/images/product/productName')
    })
  })

  describe('Utils', () => {
    describe('bffImageUrl', () => {
      it('should return an empty string if name is not provided', () => {
        const result = Utils.bffImageUrl('http://example.com', undefined, 'refTypeTest' as RefType)
        expect(result).toBe('')
      })

      it('should construct the correct image URL if basePath and name are provided', () => {
        const result = Utils.bffImageUrl('http://example.com', 'imageName', 'refTypeTest' as RefType)
        expect(result).toBe('http://example.com/images/imageName/refTypeTest')
      })
    })

    describe('getCurrentDateTime', () => {
      it('should format the current date and time as YYYY-MM-DD_HHMMSS', () => {
        const result = Utils.getCurrentDateTime()

        // fixed format, evaluated against the real clock (used in export file names)
        expect(result).toMatch(/^\d{4}-\d{2}-\d{2}_\d{6}$/)

        const [date, time] = result.split('_')
        const [year, month, day] = date.split('-').map(Number)
        const now = new Date()
        expect(year).toBe(now.getFullYear())
        expect(month).toBeGreaterThanOrEqual(1)
        expect(month).toBeLessThanOrEqual(12)
        expect(day).toBeGreaterThanOrEqual(1)
        expect(day).toBeLessThanOrEqual(31)
        expect(time).toMatch(/^\d{6}$/)
      })
    })
  })

  describe('navigate', () => {
    let routerMock: jasmine.SpyObj<Router>
    let windowOpenSpy: jasmine.Spy

    beforeEach(() => {
      routerMock = jasmine.createSpyObj('Router', ['navigate', 'createUrlTree', 'serializeUrl'])
      windowOpenSpy = spyOn(window, 'open')
      routerMock.serializeUrl.and.returnValue('/route')
    })

    it('should navigate in the same window when target is not _blank', () => {
      const event = document.createEvent('Event')
      spyOn(event, 'preventDefault')

      Utils.navigate(routerMock, event, 'route')

      expect(event.preventDefault).toHaveBeenCalled()
      expect(routerMock.navigate).toHaveBeenCalledWith(['route'])
      expect(windowOpenSpy).not.toHaveBeenCalled()
    })

    it('should open the route in a new tab when target is _blank', () => {
      const event = document.createEvent('Event')
      spyOn(event, 'preventDefault')

      Utils.navigate(routerMock, event, 'route', '_blank')

      expect(event.preventDefault).toHaveBeenCalled()
      expect(routerMock.createUrlTree).toHaveBeenCalledWith(['route'])
      expect(routerMock.serializeUrl).toHaveBeenCalled()
      expect(windowOpenSpy).toHaveBeenCalledWith('/route', '_blank')
      expect(routerMock.navigate).not.toHaveBeenCalled()
    })
  })

  describe('doesEndpointExist', () => {
    let workspaceServiceSpy: any
    const productName = 'testProduct'
    const appId = 'testApp'
    const endpointName = 'testEndpoint'

    beforeEach(() => {
      workspaceServiceSpy = {
        doesUrlExistFor: jasmine.createSpy('doesUrlExistFor')
      }
      spyOn(console, 'error')
    })

    it('should return true if endpoint exists', fakeAsync(() => {
      workspaceServiceSpy.doesUrlExistFor.and.returnValue(of(true))
      let result: boolean | null = null

      Utils.doesEndpointExist(workspaceServiceSpy, productName, appId, endpointName).subscribe(
        (exists) => (result = exists)
      )
      tick()

      expect(result).toBeTrue()
    }))

    it('should return false if endpoint not exists', fakeAsync(() => {
      workspaceServiceSpy.doesUrlExistFor.and.returnValue(of(false))
      let result: boolean | null = null

      Utils.doesEndpointExist(workspaceServiceSpy, productName, appId, endpointName).subscribe(
        (exists) => (result = exists)
      )
      tick()

      expect(result).toBeFalse()
    }))

    it('should return false if endpoint not accessible', fakeAsync(() => {
      const errorResponse = { status: 403, statusText: 'No permissions' }
      workspaceServiceSpy.doesUrlExistFor.and.returnValue(throwError(() => errorResponse))
      let result: boolean | null = null

      Utils.doesEndpointExist(workspaceServiceSpy, productName, appId, endpointName).subscribe(
        (exists) => (result = exists)
      )
      tick()

      expect(result).toBeFalse()
    }))
  })

  describe('cachedEndpointUrl$', () => {
    it('should return an observable without url when endpoint does not exist', (done) => {
      const create = jasmine.createSpy('create')

      Utils.cachedEndpointUrl$(new Map(), false, 'name', create).subscribe((url) => {
        expect(url).toBeUndefined()
        expect(create).not.toHaveBeenCalled()
        done()
      })
    })

    it('should return an observable without url when name is missing', (done) => {
      const create = jasmine.createSpy('create')

      Utils.cachedEndpointUrl$(new Map(), true, undefined, create).subscribe((url) => {
        expect(url).toBeUndefined()
        expect(create).not.toHaveBeenCalled()
        done()
      })
    })

    it('should return the same observable instance when called repeatedly with the same name', () => {
      const cache = new Map()
      const create = jasmine.createSpy('create').and.callFake((n: string) => of('/' + n))

      const first = Utils.cachedEndpointUrl$(cache, true, 'a', create)
      const second = Utils.cachedEndpointUrl$(cache, true, 'a', create)

      expect(second).toBe(first)
      expect(create).toHaveBeenCalledTimes(1)
    })

    it('should create a new observable when called with another name', () => {
      const cache = new Map()
      const create = jasmine.createSpy('create').and.callFake((n: string) => of('/' + n))

      const first = Utils.cachedEndpointUrl$(cache, true, 'a', create)
      const second = Utils.cachedEndpointUrl$(cache, true, 'b', create)

      expect(second).not.toBe(first)
      expect(create).toHaveBeenCalledTimes(2)
    })
  })
})
