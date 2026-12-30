function reportAt(context, target, fallbackNode, message) {
  if (target?.loc?.start && target?.loc?.end) {
    context.report({ node: target, message })
    return
  }
  if (fallbackNode?.loc?.start && fallbackNode?.loc?.end) {
    context.report({ node: fallbackNode, message })
    return
  }
  context.report({
    loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
    message
  })
}

export const angular21TemplatePlugin = {
  rules: {
    'no-deprecated-angular21': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        const attrChecks = [
          {
            attr: 'ngIf',
            msg: 'ngIf is deprecated – use built-in @if control flow instead.'
          },
          {
            attr: 'ngFor',
            msg: 'ngFor is deprecated – use built-in @for control flow instead.'
          },
          {
            attr: 'ngForOf',
            msg: 'ngForOf is deprecated – use built-in @for control flow instead.'
          },
          {
            attr: 'ngSwitch',
            msg: 'ngSwitch is deprecated – use built-in @switch control flow instead.'
          },
          {
            attr: 'ngSwitchCase',
            msg: 'ngSwitchCase is deprecated – use @case inside @switch instead.'
          },
          {
            attr: 'ngSwitchDefault',
            msg: 'ngSwitchDefault is deprecated – use @default inside @switch instead.'
          },
          {
            attr: 'ngClass',
            msg: 'Prefer native [class] or [class.name] bindings over [ngClass] for Angular 21 readiness.'
          },
          {
            attr: 'ngStyle',
            msg: 'Prefer native [style] or [style.prop] bindings over [ngStyle] for Angular 21 readiness.'
          }
        ]

        function checkNode(node) {
          const allAttrs = [...(node.attributes ?? []), ...(node.inputs ?? []), ...(node.templateAttrs ?? [])]
          const reported = new Set()

          for (const entry of allAttrs) {
            if (typeof entry.name === 'string' && entry.name.startsWith('ng-reflect-')) {
              reportAt(
                context,
                entry,
                node,
                `Attribute ${entry.name} is removed by default in Angular 21 – use data-testid or native attributes instead.`
              )
              continue
            }

            const rule = attrChecks.find((check) => check.attr === entry.name)
            if (rule && !reported.has(rule.msg)) {
              reported.add(rule.msg)
              reportAt(context, entry, node, rule.msg)
            }
          }
        }

        return {
          Element: checkNode,
          Element$1: checkNode,
          Template: checkNode
        }
      }
    },

    'no-deprecated-angular21-ts': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        function getPropertyKeyName(prop) {
          if (prop.type !== 'Property') {
            return null
          }
          if (prop.key.type === 'Identifier') {
            return prop.key.name
          }
          if (prop.key.type === 'Literal' && typeof prop.key.value === 'string') {
            return prop.key.value
          }
          return null
        }

        function checkComponentDecorator(node) {
          const expr = node.expression
          if (
            expr?.type !== 'CallExpression' ||
            expr.callee?.type !== 'Identifier' ||
            expr.callee.name !== 'Component'
          ) {
            return
          }

          const metaArg = expr.arguments?.[0]
          if (!metaArg || metaArg.type !== 'ObjectExpression') {
            return
          }

          const changeDetectionProp = metaArg.properties.find((prop) => getPropertyKeyName(prop) === 'changeDetection')

          if (!changeDetectionProp) {
            reportAt(
              context,
              expr.callee,
              node,
              'Set changeDetection: ChangeDetectionStrategy.OnPush for Angular 21 zoneless readiness.'
            )
            return
          }

          const valueText = context.sourceCode.getText(changeDetectionProp.value)
          if (!valueText.endsWith('OnPush')) {
            reportAt(
              context,
              changeDetectionProp,
              node,
              'Prefer ChangeDetectionStrategy.OnPush over Default for Angular 21 zoneless readiness.'
            )
          }
        }

        function checkNgReflectString(node, text) {
          if (typeof text === 'string' && text.includes('ng-reflect-')) {
            reportAt(
              context,
              node,
              null,
              'ng-reflect-* attributes are removed by default in Angular 21 – query by role, label, or data-testid instead.'
            )
          }
        }

        return {
          Decorator: checkComponentDecorator,
          Literal(node) {
            if (typeof node.value === 'string') {
              checkNgReflectString(node, node.value)
            }
          },
          TemplateElement(node) {
            checkNgReflectString(node, node.value?.raw)
          }
        }
      }
    }
  }
}
