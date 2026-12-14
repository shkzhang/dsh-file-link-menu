import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type IconSource } from './icons.ts';
import { NS } from './locales.ts';
import type { ChipPreferenceForm } from './settings-form.ts';
/** Business face the page is injected with. */
export interface FileLinkMenuSettingsInjected {
    /** The preference form the controls write through. */
    readonly form: ChipPreferenceForm;
    /** The glyph source for the sample chips, the same artwork the conversation draws. */
    readonly icons: IconSource;
}
/** Composed props of the settings page. */
export type FileLinkMenuSettingsPageProps = PropsLocale<typeof NS> & InjectFace<FileLinkMenuSettingsInjected>;
/**
 * The glyph at the head of this plugin's row in the Settings navigation: the
 * shell's outline link, drawn in the row's own color.
 * @param props - the box the shell sizes the glyph to.
 * @returns the icon.
 */
export declare function FileLinkMenuNavIcon({ size }: {
    readonly size: number;
    readonly active: boolean;
}): import("react").JSX.Element | null;
/**
 * Render the plugin's Settings page.
 * @param props - the preference form, the glyph source, and the locale seat.
 * @returns the rows and the sample line.
 */
export declare function FileLinkMenuSettingsPage({ form, icons, t }: FileLinkMenuSettingsPageProps): import("react").JSX.Element;
//# sourceMappingURL=SettingsPage.d.ts.map