/**
 * `SegmentedControl` of the shared primitives module, as this repository's
 * published typings predate it.
 *
 * The component ships with dsh 0.2.2, where the official Settings rows draw
 * their fixed choices with it; the typings installed here for `tsc` are one
 * release older and do not export it. The declaration below is the prop
 * contract that release implements. A shell without the component gets the
 * page's own stand-in, so nothing here is assumed to exist at load time.
 *
 * The file is a module (it imports the package it adds to) so the declaration
 * below augments the package's own typings; written in a script file it would
 * declare a second module of that name and every export of the first would
 * vanish from the program.
 */
import '@deepseek-ai/dsh-client-ui-primitives'

declare module '@deepseek-ai/dsh-client-ui-primitives' {
  /** One choice a `SegmentedControl` offers. */
  export interface SegmentedControlOption<T extends string = string> {
    /** The value a selection reports. */
    readonly value: T
    /** Localized choice text, owned by the render site. */
    readonly label: string
    /** Renders the choice dimmed and unselectable. */
    readonly disabled?: boolean
    /** Localized hover text for the choice. */
    readonly title?: string
  }

  /** Props of `SegmentedControl`. */
  export interface SegmentedControlProps<T extends string> {
    /** Prefix of the generated tab ids; unique within the page. */
    readonly id: string
    /** The choice selected now; the control is fully controlled. */
    readonly value: T
    /** The choices, left to right. */
    readonly options: readonly SegmentedControlOption<T>[]
    /** Called with the choice the click or arrow key asks for. */
    readonly onChange: (next: T) => void
    /** Localized accessible name of the group, owned by the render site. */
    readonly label: string
    /** Whether the control refuses input. */
    readonly disabled?: boolean
    /** Extra class for layout placement. */
    readonly className?: string
  }

  /**
   * Render one choice out of a small fixed set, as a row of tabs with a
   * sliding indicator.
   * @param props - the choices, the selected one, and the change callback.
   * @returns the control element.
   */
  export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>): import('react').JSX.Element

  /**
   * DSH 0.2.2+ `Menu` props: CSS Anchor Positioning replaced `getAnchorRect`
   * with `anchorPoint` and `contextual`. Both props are optional here so one
   * call site supports both DSH 0.2.2+ (`anchorPoint`) and older shells
   * (`getAnchorRect`).
   */
  export function Menu(props: {
    open: boolean
    autoFocus?: boolean
    anchor: import('react').ReactNode
    items: readonly import('@deepseek-ai/dsh-client-ui-primitives').MenuEntry[]
    footer?: readonly import('@deepseek-ai/dsh-client-ui-primitives').MenuEntry[]
    selectedId?: string | undefined
    selectedIds?: readonly string[] | undefined
    onSelect: (id: string) => void
    onClose: () => void
    align?: 'start' | 'end'
    side?: 'bottom' | 'top' | 'right'
    portal?: boolean
    contextual?: boolean
    closeOnPointerLeave?: boolean
    dense?: boolean
    compact?: boolean
    selection?: 'check' | 'fill'
    anchorPoint?: { readonly x: number; readonly y: number } | undefined
    getAnchorRect?: () => DOMRect | null
    className?: string | undefined
  }): import('react').JSX.Element
}
