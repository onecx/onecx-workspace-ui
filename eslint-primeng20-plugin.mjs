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
            msg: 'Bitte <p-button> (und ggf. [pt]="{ root: { id: \'...\' } }") statt <button pButton> verwenden.'
          },
          {
            tag: (name) => name.startsWith('p-'),
            attr: 'styleClass',
            msg: 'styleClass ist in PrimeNG 20 veraltet – bitte natives class verwenden.'
          },
          {
            tag: () => true,
            attr: 'pBadge',
            msg: 'Die Direktive pBadge ist in PrimeNG 20 veraltet – bitte <p-overlay-badge> verwenden.'
          },
          {
            tag: (name) => name === 'p-autocomplete',
            attr: 'minLength',
            msg: 'minLength ist in PrimeNG 20 veraltet – bitte minQueryLength verwenden.'
          },
          {
            tag: (name) => name === 'p-button',
            attr: 'badgeClass',
            msg: 'badgeClass ist in PrimeNG 20 veraltet – bitte badgeSeverity verwenden.'
          },
          {
            tag: (name) => name === 'p-autocomplete',
            attr: 'field',
            msg: 'field wurde in PrimeNG 20 entfernt – bitte optionLabel verwenden.'
          },
          {
            tag: (name) => name === 'p-autocomplete',
            attr: 'itemSize',
            msg: 'itemSize wurde in PrimeNG 20 entfernt – bitte virtualScrollItemSize verwenden.'
          },
          {
            tag: (name) => name === 'p-accordion',
            attr: 'activeIndex',
            msg: 'activeIndex wurde in PrimeNG 20 entfernt – bitte value verwenden.'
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
              `Veralteter PrimeNG-Selektor <${node.name}> (in v20 entfernt) – bitte Nachfolger nutzen.`
            )
          }

          const allAttrs = [...(node.attributes ?? []), ...(node.inputs ?? [])]
          for (const entry of allAttrs) {
            for (const rule of attrChecks) {
              if (rule.tag(node.name) && entry.name === rule.attr) {
                reportAt(entry, node, rule.msg)
              }
            }
          }
        }

        function checkTemplate(node) {
          const allAttrs = [...(node.attributes ?? []), ...(node.inputs ?? []), ...(node.templateAttrs ?? [])]
          const pTemplateAttr = allAttrs.find((entry) => entry.name === 'pTemplate')
          if (pTemplateAttr) {
            reportAt(
              pTemplateAttr,
              node,
              'pTemplate ist in PrimeNG 20 veraltet – bitte #name auf <ng-template> nutzen.'
            )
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
