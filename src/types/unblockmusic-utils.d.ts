declare module '@neteasecloudmusicapienhanced/unblockmusic-utils' {
  export interface UnblockMatchResult {
    code: number;
    message?: string;
    data: { url: string; source?: string } | null;
  }

  export function matchID(
    id: string,
    source?: string | null,
  ): Promise<UnblockMatchResult>;
  export function getAvailableModules(): string[];
}
