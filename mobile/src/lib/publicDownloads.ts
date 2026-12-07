import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class PublicDownloadsModule extends NativeModule {
  /** Android 10+: files can go straight into Downloads. */
  readonly isSupported: boolean;
  /** Copies a file:// URI into Downloads; resolves to the name it was saved under. */
  saveAsync(sourceUri: string, displayName: string, mimeType: string): Promise<string>;
}

/** Android only (native code in modules/public-downloads); null on iOS and in tests. */
export default requireOptionalNativeModule<PublicDownloadsModule>('PublicDownloads');
