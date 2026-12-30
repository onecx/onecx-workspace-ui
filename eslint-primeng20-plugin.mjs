export const primeng20TemplatePlugin = {
  rules: {
    'no-deprecated-primeng': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        const removedTags = new Set([
          'p-calendar',
          'p-dropdown',
          'p-inputSwitch',
          'p-input-switch',
          'p-overlayPanel',
          'p-overlay-panel',
          'p-sidebar',
          'p-chips',
          'p-tabMenu',
          'p-tab-menu',
          'p-steps',
          'p-inlineMessage',
          'p-inline-message',
          'p-tabView',
          'p-tab-view',
          'p-accordionTab',
          'p-accordion-tab',
          'p-messages'
        ])

        const attrChecks = [
          {
            tag: (name) => name === 'button',
            attr: 'pButton',
            msg: 'Use <p-button> (and optionally [pt]="{ root: { id: \'...\' } }") instead of <button pButton>.'
          },
          {
            tag: (name) => name.startsWith('p-'),
            attr: 'styleClass',
            msg: 'styleClass is deprecated in PrimeNG 20 – use native class instead.'
          },
          {
            tag: () => true,
            attr: 'pBadge',
            msg: 'The pBadge directive is deprecated in PrimeNG 20 – use <p-overlay-badge> instead.'
          },
          {
            tag: (name) => name === 'p-autocomplete',
            attr: 'minLength',
            msg: 'minLength is deprecated in PrimeNG 20 – use minQueryLength instead.'
          },
          {
            tag: (name) => name === 'p-button',
            attr: 'badgeClass',
            msg: 'badgeClass is deprecated in PrimeNG 20 – use badgeSeverity instead.'
          },
          {
            tag: (name) => name === 'p-autocomplete',
            attr: 'field',
            msg: 'field was removed in PrimeNG 20 – use optionLabel instead.'
          },
          {
            tag: (name) => name === 'p-autocomplete',
            attr: 'itemSize',
            msg: 'itemSize was removed in PrimeNG 20 – use virtualScrollItemSize instead.'
          },
          {
            tag: (name) => name === 'p-accordion',
            attr: 'activeIndex',
            msg: 'activeIndex was removed in PrimeNG 20 – use value instead.'
          },
          {
            tag: (name) => name === 'p-paginator',
            attr: 'dropdownAppendTo',
            msg: 'dropdownAppendTo is deprecated in PrimeNG 20 – use appendTo instead.'
          },
          {
            tag: (name) => name === 'p-message',
            attr: 'text',
            msg: 'text on <p-message> is deprecated in PrimeNG 20 – place content directly between the tags instead.'
          },
          {
            tag: (name) => name === 'p-message',
            attr: 'escape',
            msg: 'escape on <p-message> is deprecated in PrimeNG 20 – use content projection instead.'
          },
          {
            tag: (name) => name === 'p-password',
            attr: 'maxLength',
            msg: 'maxLength on <p-password> is deprecated in PrimeNG 20 – use maxlength instead.'
          },
          {
            tag: (name) => name === 'p-treeselect',
            attr: 'containerStyleClass',
            msg: 'containerStyleClass is deprecated in PrimeNG 20 – use native class instead.'
          },
          {
            tag: (name) => name === 'p-treeselect',
            attr: 'containerStyle',
            msg: 'containerStyle is deprecated in PrimeNG 20 – use native style instead.'
          },
          {
            tag: (name) => name === 'p-table',
            attr: 'responsiveLayout',
            msg: 'responsiveLayout is deprecated in PrimeNG 20 – p-table uses horizontal scrolling by default.'
          },
          {
            tag: (name) => name === 'p-multiselect',
            attr: 'defaultLabel',
            msg: 'defaultLabel was removed in PrimeNG 20 – use placeholder instead.'
          },
          {
            tag: (name) => name === 'p-select' || name === 'p-multiselect',
            attr: 'itemSize',
            msg: 'itemSize was removed in PrimeNG 20 – use virtualScrollItemSize instead.'
          },
          {
            tag: (name) => name === 'p-select',
            attr: 'autoDisplayFirst',
            msg: 'autoDisplayFirst was removed in PrimeNG 20 – set the initial value directly via the model.'
          },
          {
            tag: (name) => name === 'p-panel',
            attr: 'expandIcon',
            msg: 'expandIcon was removed in PrimeNG 20 – use the headericons template instead.'
          },
          {
            tag: (name) => name === 'p-panel',
            attr: 'collapseIcon',
            msg: 'collapseIcon was removed in PrimeNG 20 – use the headericons template instead.'
          },
          {
            tag: (name) => name === 'p-accordion',
            attr: 'headerAriaLevel',
            msg: 'headerAriaLevel was removed in PrimeNG 20 – set aria-level on AccordionHeader instead.'
          },
          // PrimeNG 21
          {
            tag: (name) => name.startsWith('p-'),
            attr: 'showTransitionOptions',
            msg: 'showTransitionOptions is deprecated and ignored in PrimeNG 21 – use native CSS animations instead.'
          },
          {
            tag: (name) => name.startsWith('p-'),
            attr: 'hideTransitionOptions',
            msg: 'hideTransitionOptions is deprecated and ignored in PrimeNG 21 – use native CSS animations instead.'
          },
          {
            tag: (name) => name === 'p-tree' || name === 'p-treetable' || name === 'p-table',
            attr: 'contextMenuSelectionMode',
            msg: 'contextMenuSelectionMode="joint" is deprecated in PrimeNG 21 (removed in v22) – use "separate" instead.'
          }
        ]
        const outputChecks = [
          {
            tag: (name) => name === 'p-button',
            output: 'click',
            msg: 'Use (onClick) instead of (click) on <p-button>.'
          }
        ]

        function reportAt(target, fallbackNode, message) {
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

        function checkElement(node) {
          if (removedTags.has(node.name)) {
            reportAt(
              node,
              null,
              `Deprecated PrimeNG selector <${node.name}> (removed in v20) – use its replacement instead.`
            )
          }
          if (node.name.startsWith('p-') && /[A-Z]/.test(node.name)) {
            reportAt(
              node,
              null,
              `CamelCase selector <${node.name}> is deprecated in PrimeNG 20 – use <${node.name.toLowerCase()}> instead.`
            )
          }

          const allAttrs = [...(node.attributes ?? []), ...(node.inputs ?? [])]
          for (const entry of allAttrs) {
            if (typeof entry.name === 'string' && /^pt[A-Z]/.test(entry.name)) {
              const suggested = `p${entry.name.slice(2)}PT`
              reportAt(
                entry,
                node,
                `Directive PT attribute "${entry.name}" is deprecated in PrimeNG 21 – use "${suggested}" instead.`
              )
            }
            for (const rule of attrChecks) {
              if (rule.tag(node.name) && entry.name === rule.attr) {
                reportAt(entry, node, rule.msg)
              }
            }
          }

          for (const entry of node.outputs ?? []) {
            for (const rule of outputChecks) {
              if (rule.tag(node.name) && entry.name === rule.output) {
                reportAt(entry, node, rule.msg)
              }
            }
          }
        }

        function checkTemplate(node) {
          const parentTag = node.parent?.name
          if (parentTag === 'p-tree' || parentTag === 'p-treeselect') {
            return
          }

          const allAttrs = [...(node.attributes ?? []), ...(node.inputs ?? []), ...(node.templateAttrs ?? [])]
          const pTemplateAttr = allAttrs.find((entry) => entry.name === 'pTemplate')
          if (pTemplateAttr) {
            reportAt(pTemplateAttr, node, 'pTemplate is deprecated in PrimeNG 20 – use #name on <ng-template> instead.')
          }
        }

        return {
          Element: checkElement,
          Element$1: checkElement,
          Template: checkTemplate
        }
      }
    }
  }
}
