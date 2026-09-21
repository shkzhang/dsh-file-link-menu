/**
 * Remote-mirror awareness for dsh-remote-ssh workspaces.
 *
 * A mirror workspace is a local directory (the Session cwd) carrying a
 * `.remote-ssh.json` marker with the connection facts and the remote root. In
 * those sessions the transcript names remote absolute paths, which the local
 * authorize/preview/open surface cannot act on directly: this module maps
 * between the two address spaces and hands the launch/save work to the
 * dsh-remote-ide-open host service when it is loaded.
 */
/** The `.remote-ssh.json` marker dsh-remote-ssh writes into every mirror. */
export interface RemoteMirror {
    readonly profileId?: string;
    readonly host: string;
    readonly port?: number;
    readonly user?: string;
    readonly keyPath?: string;
    readonly proxyJump?: string;
    readonly remotePath: string;
}
/** Launch surface dsh-remote-ide-open serves; absent when that plugin is not loaded. */
export interface RemoteIdeBridge {
    openRemoteFolder(marker: RemoteMirror, remoteFolder: string, appId?: string): {
        ok: true;
        readonly value: {
            alias: string;
            folderUri: string;
        };
    } | {
        ok: false;
        readonly error: string;
    };
    sshCatArgv(marker: RemoteMirror, remotePath: string): readonly string[];
    /** The remote root expanded to its absolute remote form (best effort). */
    remoteRootOf(marker: RemoteMirror): Promise<string>;
}
/** Read the marker of one workspace directory; undefined for a plain local one. */
export declare function readMirror(cwd: string): Promise<RemoteMirror | undefined>;
/**
 * Map one browser-reported path onto the remote address space of a mirror.
 *
 * Three shapes qualify: an absolute path under the remote root (what the
 * transcript shows — matched against the root the bridge expanded, with the
 * marker's raw root as the no-bridge fallback), an absolute path under the
 * local mirror (what the local surface resolves), and a workspace-relative
 * path. Anything else — another absolute local path, a URL — names nothing
 * remote.
 * @param mirror - the session's mirror record.
 * @param cwd - the local mirror directory (the Session workspace root).
 * @param path - path exactly as the browser sent it.
 * @param remoteRoot - the marker's remote root in absolute form when known.
 * @returns the absolute remote path, or undefined when the path is not remote.
 */
export declare function toRemotePath(mirror: RemoteMirror, cwd: string, path: string, remoteRoot?: string): string | undefined;
/** Whether one remote path is itself probably a file (drives the folder choice). */
export declare function looksLikeFile(remotePath: string): boolean;
//# sourceMappingURL=remote.d.ts.map